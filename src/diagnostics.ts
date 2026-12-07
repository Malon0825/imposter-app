import { preferences } from "./storage";
import type { View } from "./types";
import { version } from "../package.json";

type Fields = Record<string, string | number | boolean | null | undefined>;
type Context = { party_id?: string; player_id?: string; phase?: string; round?: number };
type Entry = Context & {
  at: string;
  event: string;
  fields: Fields;
  count?: number;
  last_at?: string;
};
export type HostLog = {
  party_id: string;
  events: { at_ms: number; event: string; data: Fields }[];
};

const key = "imposter.diagnostics.v1";
const hostKey = key + ".host";
const limit = 400;
function read<T>(storageKey: string): T[] {
  try {
    const saved = JSON.parse(preferences.getItem(storageKey) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

const events = read<Entry>(key).slice(-limit);
let context: Context = {};
let previousFailure = "";
let previousStateError = false;
let mode = "browser";

// Only caller-selected metadata goes in the log. Error text, URLs, headers,
// request bodies and game views can each contain private data.
export function recordDiagnostic(event: string, fields: Fields = {}, failureKey = "") {
  const at = new Date().toISOString();
  const last = events.at(-1);
  if (failureKey && failureKey === previousFailure && last) {
    last.count = (last.count ?? 1) + 1;
    last.last_at = at;
    last.fields = fields;
  } else {
    events.push({ at, event, ...context, fields });
    if (events.length > limit) events.shift();
  }
  previousFailure = failureKey;
  preferences.setItem(key, JSON.stringify(events));
}

export function diagnosticsView(view: View | null) {
  if (!view) {
    if (context.party_id) recordDiagnostic("session_detached");
    context = {};
    previousStateError = false;
    return;
  }
  const previous = context;
  context = {
    party_id: view.id,
    player_id: view.my_id,
    phase: view.phase,
    round: view.round_id,
  };
  if (previous.party_id !== view.id || previous.player_id !== view.my_id) {
    recordDiagnostic("session_attached", { host: view.is_host });
  }
  if (previous.phase !== view.phase || previous.round !== view.round_id) {
    recordDiagnostic("game_phase", { host: view.is_host });
  }
}

export function recordStatePoll(elapsedMs: number, failed: boolean) {
  if (failed) {
    previousStateError = true;
  } else if (previousStateError || elapsedMs >= 2000) {
    recordDiagnostic(previousStateError ? "state_poll_recovered" : "state_poll_slow", {
      elapsed_ms: elapsedMs,
    });
    previousStateError = false;
  }
}

export function errorKind(error: unknown): string {
  if (typeof error === "string") {
    if (error.startsWith("Can't reach the host.")) return "native_unreachable";
    if (error.startsWith("Connect to the")) return "wifi_unavailable";
    if (error.startsWith("This session ended.")) return "session_missing";
    return "native_error";
  }
  const name = error instanceof Error ? error.name : "";
  return ["TypeError", "SyntaxError", "ReferenceError", "RangeError", "AbortError",
    "NotAllowedError", "NotFoundError", "NotSupportedError", "SecurityError"].includes(name)
    ? name
    : "error";
}

export function startDiagnostics(client: string) {
  mode = client;
  const ua = navigator.userAgent;
  const ios = /(?:iPhone|iPad|iPod).*?OS ([\d_]+)/.exec(ua)?.[1];
  const android = /Android ([\d.]+)/.exec(ua)?.[1];
  const runtime = /(?:CriOS|Chrome|FxiOS|Firefox|EdgiOS|Edg|Version)\/[\d.]+/.exec(ua)?.[0];
  recordDiagnostic("page_open", {
    client, ios: ios?.replaceAll("_", "."), android, runtime,
    online: navigator.onLine, visibility: document.visibilityState,
  });
  window.addEventListener("storage", (event) => {
    if (event.key === key) {
      events.splice(0, events.length, ...read<Entry>(key).slice(-limit));
      previousFailure = "";
    }
  });
  document.addEventListener("visibilitychange", () =>
    recordDiagnostic("visibility_changed", { visibility: document.visibilityState }),
  );
  for (const event of ["online", "offline", "pageshow", "pagehide"] as const) {
    window.addEventListener(event, (e) =>
      recordDiagnostic(event, {
        online: navigator.onLine,
        persisted: e instanceof PageTransitionEvent ? e.persisted : undefined,
      }),
    );
  }
  window.addEventListener("error", (event: Event) => {
    if (event instanceof ErrorEvent) {
      recordDiagnostic("script_error", {
        kind: errorKind(event.error), line: event.lineno, column: event.colno,
      });
    } else {
      recordDiagnostic("resource_error", {
        element: event.target instanceof Element ? event.target.tagName : undefined,
      });
    }
  }, true);
  window.addEventListener("unhandledrejection", (event) =>
    recordDiagnostic("unhandled_rejection", { kind: errorKind(event.reason) }),
  );
}

export function archiveHostLog(log: HostLog | null) {
  if (!log) return;
  const logs = read<HostLog>(hostKey).filter((saved) => saved?.party_id !== log.party_id);
  preferences.setItem(hostKey, JSON.stringify([...logs.slice(-2), log]));
}

export function prepareLogExport() {
  recordDiagnostic("logs_exported");
  const at = new Date().toISOString();
  return {
    filename: `imposter-logs-${at.slice(0, 19).replaceAll(":", "-")}.json`,
    contents: JSON.stringify({
      format: 1,
      app_version: version,
      exported_at: at,
      client: mode,
      client_events: events,
      host_sessions: read<HostLog>(hostKey).map(({ party_id, events }) => ({
        party_id,
        events: events.map(({ at_ms, ...entry }) => ({
          at: new Date(at_ms).toISOString(),
          ...entry,
        })),
      })),
    }, null, 2),
  };
}

export function downloadLogs(filename: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari may start handling the download after the click has returned.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
