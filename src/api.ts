import { invoke, isTauri } from "@tauri-apps/api/core";
import type {
  Credentials,
  DeviceStatus,
  RecoveryData,
  SessionData,
} from "./types";
import { isShortInvitation, parseInvitation } from "./invitation";
import { requestId, storage } from "./storage";
import { errorKind, recordDiagnostic, recordStatePoll } from "./diagnostics";

export const native = isTauri();
export const webGuest =
  !native &&
  (location.pathname === "/join" ||
    location.pathname === "/play" ||
    !import.meta.env.DEV);
const key = webGuest ? "imposter.web.session.v1" : "imposter.session.v1";
const sessionStore = storage(
  native || webGuest ? "localStorage" : "sessionStorage",
);
const pendingJoinKey = "imposter.web.join.v1";
const pendingRecoveryKey = "imposter.web.recovery.v1";
export const persistentResume = () => sessionStore.available();
export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public failure?: "timeout" | "network" | "invalid_response",
  ) {
    super(message);
  }
}
let active: Credentials | null = null;
let claimed = false;
let controller = "";
let resumeRequest: Promise<SessionData> | null = null;
let joinAttempt: { invitation: string; player: string; id: string } | null =
  null;
const recoveryNameKey = (name: string) =>
  name
    .normalize("NFC")
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/[‘’]/gu, "'")
    .toLowerCase();
/** A browser guest who scanned the QR arrives on the short link: swap it for
 * the full one before the app starts, so everything after works the same. */
export async function openShortLink(): Promise<void> {
  if (!webGuest || !isShortInvitation(location.href)) return;
  const [bytes] = location.hash.slice(1).split(".");
  const hex = Array.from(atob(bytes.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0).toString(16).padStart(2, "0"),
  ).join("");
  const admission = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  for (let attempt = 0; ; attempt++) {
    try {
      const { invitation } = await post<{ invitation: string }>(
        "/guest/invite",
        { admission },
        browserHeaders(),
      );
      history.replaceState(null, "", invitation);
      return;
    } catch (error) {
      // The page itself just came from the host, so only a blip is retried.
      const blip = error instanceof ApiError && ["unreachable", "rate_limit"].includes(error.code);
      if (!blip || attempt >= 4) throw error;
      await new Promise((done) => setTimeout(done, 800));
    }
  }
}
export function entryInvitation(): string {
  if (location.hash.startsWith("#invite=")) return location.href;
  return storedSession()?.credentials.invitation || "";
}
async function post<T>(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  let receivedResponse = false;
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: abort.signal,
      cache: "no-store",
      credentials: "omit",
    });
    receivedResponse = true;
    const value = await response.json();
    if (!response.ok)
      throw new ApiError(
        value.error || "The host rejected this request.",
        value.code || "rejected",
        response.status,
      );
    return value as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "Can’t reach the host. Keep this open; if it continues, check the host’s Wi-Fi and that their app is running.",
      "unreachable",
      0,
      abort.signal.aborted ? "timeout" : receivedResponse ? "invalid_response" : "network",
    );
  } finally {
    clearTimeout(timer);
  }
}
function browserInvite(text: string) {
  const parsed = parseInvitation(text);
  if (
    !parsed.browser ||
    new URL(parsed.browser.endpoint).origin !== location.origin
  )
    throw Error("Open this invitation on the host’s local party page.");
  return parsed;
}
function browserHeaders(
  credentials?: Credentials,
  withController = false,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Imposter-Client": "web-v1",
    "X-Imposter-Gameplay": "table-2.0",
  };
  if (credentials) {
    headers.Authorization = `Bearer ${credentials.token}`;
    headers["X-Imposter-Party"] = browserInvite(
      credentials.invitation,
    ).native.party_id;
    if (withController) headers["X-Imposter-Controller"] = controller;
  }
  return headers;
}
function controllerId() {
  return (controller ||= requestId());
}
async function resumeBrowser(credentials: Credentials): Promise<SessionData> {
  if (resumeRequest) return resumeRequest;
  const parsed = browserInvite(credentials.invitation);
  resumeRequest = post<SessionData>(
    "/guest/resume",
    {
      party_id: parsed.native.party_id,
      player_id: credentials.player_id,
      controller: controllerId(),
    },
    browserHeaders(credentials),
  );
  try {
    const session = await resumeRequest;
    active = session.credentials;
    claimed = true;
    saveSession(session);
    return session;
  } finally {
    resumeRequest = null;
  }
}
async function browserApi<T>(
  method: string,
  body: Record<string, unknown>,
): Promise<T> {
  if (method === "inspect") {
    const parsed = browserInvite(String(body.invitation));
    return post<T>(
      "/guest/bootstrap",
      {
        party_id: parsed.native.party_id,
        admission: parsed.browser!.admission,
      },
      browserHeaders(),
    );
  }
  if (method === "join") {
    const text = String(body.invitation),
      player = String(body.player);
    const parsed = browserInvite(text);
    if (!joinAttempt) {
      try {
        const saved = JSON.parse(
          sessionStore.getItem(pendingJoinKey) || "null",
        );
        if (
          saved &&
          typeof saved.invitation === "string" &&
          typeof saved.player === "string" &&
          typeof saved.id === "string" &&
          /^[a-f0-9-]{36}$/i.test(saved.id)
        )
          joinAttempt = saved;
      } catch {
        /* Blocked/corrupt storage still allows a fresh join. */
      }
    }
    if (
      !joinAttempt ||
      joinAttempt.invitation !== text ||
      joinAttempt.player !== player
    )
      joinAttempt = { invitation: text, player, id: requestId() };
    sessionStore.setItem(pendingJoinKey, JSON.stringify(joinAttempt));
    const session = await post<SessionData>(
      "/guest/join",
      {
        party_id: parsed.native.party_id,
        admission: parsed.browser!.admission,
        name: player,
        request_id: joinAttempt.id,
        controller: controllerId(),
      },
      browserHeaders(),
    );
    active = session.credentials;
    claimed = true;
    saveSession(session);
    sessionStore.removeItem(pendingJoinKey);
    joinAttempt = null;
    return session as T;
  }
  if (method === "resume")
    return (await resumeBrowser(body as unknown as Credentials)) as T;
  if (method === "recover") {
    const invitation = String(body.invitation),
      player = String(body.player).trim();
    const parsed = browserInvite(invitation);
    let attempt: { party: string; player: string; id: string } | null = null;
    try {
      const saved = JSON.parse(
        sessionStore.getItem(pendingRecoveryKey) || "null",
      );
      if (
        saved?.party === parsed.native.party_id &&
        typeof saved.player === "string" &&
        recoveryNameKey(saved.player) === recoveryNameKey(player) &&
        typeof saved.id === "string" &&
        /^[a-f0-9-]{36}$/i.test(saved.id)
      )
        attempt = saved;
    } catch {
      /* A missing recovery proof starts a fresh, host-reviewed request. */
    }
    attempt ||= { party: parsed.native.party_id, player, id: requestId() };
    sessionStore.setItem(pendingRecoveryKey, JSON.stringify(attempt));
    try {
      const result = await post<RecoveryData>(
        "/guest/recover",
        {
          party_id: parsed.native.party_id,
          admission: parsed.browser!.admission,
          name: player,
          request_id: attempt.id,
          controller: controllerId(),
        },
        browserHeaders(),
      );
      if (result.session) {
        claimed = true;
        saveSession(result.session);
        sessionStore.removeItem(pendingRecoveryKey);
      }
      return result as T;
    } catch (error) {
      if (error instanceof ApiError && error.code === "recovery_rejected")
        sessionStore.removeItem(pendingRecoveryKey);
      throw error;
    }
  }
  if (method === "close") {
    active = null;
    claimed = false;
    joinAttempt = null;
    return {} as T;
  }
  if (method !== "state" && method !== "action")
    throw Error("Only the installed Android host can do that.");
  const credentials = active || storedSession()?.credentials;
  if (!credentials)
    throw new ApiError(
      "Your saved place is missing. Join from the host’s QR.",
      "no_player",
      401,
    );
  if (!claimed) {
    const session = await resumeBrowser(credentials);
    if (method === "state") return session.view as T;
  }
  return post<T>(
    `/guest/${method}`,
    method === "action" ? body.action : {},
    browserHeaders(credentials, true),
  );
}
async function request<T>(
  method: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  if (native) {
    const args = Object.fromEntries(
      Object.entries(body).map(([k, v]) => [
        k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()),
        v,
      ]),
    );
    return invoke<T>(`game_${method}`, args);
  }
  if (webGuest) return browserApi<T>(method, body);
  return post<T>(`/api/${method}`, body, { "X-Imposter-Dev": "1" });
}
export async function api<T>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const start = performance.now();
  const action = (body.action as { kind?: string } | undefined)?.kind;
  const operation = action && /^[a-z_]{1,40}$/.test(action) ? action : undefined;
  try {
    const result = await request<T>(method, body);
    const elapsed = Math.round(performance.now() - start);
    if (method === "state") recordStatePoll(elapsed, false);
    else if (["create", "join", "resume", "recover", "close", "action"].includes(method)) {
      recordDiagnostic("request_completed", { method, action: operation, elapsed_ms: elapsed });
    }
    return result;
  } catch (error) {
    const code = error instanceof ApiError && /^[a-z_]{1,40}$/.test(error.code)
      ? error.code
      : errorKind(error);
    const elapsed = Math.round(performance.now() - start);
    recordDiagnostic("request_failed", {
      method, action: operation, code, elapsed_ms: elapsed,
      http_status: error instanceof ApiError ? error.status : undefined,
      failure: error instanceof ApiError ? error.failure : undefined,
      online: navigator.onLine, visibility: document.visibilityState,
    }, `${method}:${operation}:${code}:${error instanceof ApiError ? error.failure : ""}`);
    if (method === "state") recordStatePoll(elapsed, true);
    throw error;
  }
}

export async function saveLogFile(filename: string, contents: string): Promise<boolean | null> {
  return native ? invoke("save_log_file", { filename, contents }) : null;
}

export async function device(operation: string): Promise<DeviceStatus> {
  if (native) {
    try {
      return await invoke("native_action", { operation });
    } catch (error) {
      const kind = errorKind(error);
      recordDiagnostic("device_request_failed", { operation, kind }, `device:${operation}:${kind}`);
      throw error;
    }
  }
  if (operation !== "status")
    throw Error("Use your phone’s settings to change Wi-Fi.");
  return {
    platform: webGuest ? "web" : "browser",
    wifi: true,
    wifi_name: "Shared Wi-Fi",
    ip: "",
    battery_unrestricted: false,
    background_supported: false,
  };
}
export function saveSession(session: SessionData) {
  sessionStore.setItem(
    key,
    JSON.stringify({
      session_id: session.session_id,
      credentials: session.credentials,
    }),
  );
  if (webGuest) {
    active = session.credentials;
    // Keep the invitation in the address: a reload, or a browser that lost
    // its saved player (in-app browsers, private tabs), can still reach the
    // party instead of landing on a page that only says "scan the QR".
    try {
      const link = new URL(session.credentials.invitation);
      if (link.origin === location.origin && link.hash.startsWith("#invite="))
        history.replaceState(null, "", link.pathname + link.hash);
    } catch {
      /* Leave the address as it is. */
    }
  }
}
export function storedSession(): Omit<SessionData, "view"> | null {
  try {
    const saved = JSON.parse(sessionStore.getItem(key) || "null");
    if (
      !saved ||
      typeof saved.session_id !== "string" ||
      typeof saved.credentials?.invitation !== "string" ||
      typeof saved.credentials.token !== "string" ||
      typeof saved.credentials.player_id !== "string" ||
      typeof saved.credentials.is_host !== "boolean"
    )
      return null;
    if (
      webGuest &&
      location.hash.startsWith("#invite=") &&
      saved &&
      parseInvitation(location.href).native.party_id !==
        parseInvitation(saved.credentials.invitation).native.party_id
    )
      return null;
    return saved;
  } catch {
    return null;
  }
}
export function clearSession() {
  sessionStore.removeItem(key);
  sessionStore.removeItem(pendingJoinKey);
  sessionStore.removeItem(pendingRecoveryKey);
  active = null;
  claimed = false;
}
export function previewPage() {
  return import.meta.env.DEV
    ? new URLSearchParams(location.search).get("screen")
    : null;
}
