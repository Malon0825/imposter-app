import { isLook } from "./v2/looks";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import QRCode from "qrcode";
import {
  api,
  clearSession,
  device,
  native,
  saveSession,
  storedSession,
  webGuest,
  entryInvitation,
  persistentResume,
  saveLogFile,
  ApiError,
} from "./api";
import {
  archiveHostLog,
  diagnosticsView,
  downloadLogs,
  errorKind,
  prepareLogExport,
  recordDiagnostic,
  type HostLog,
} from "./diagnostics";
import { parseInvitation, androidAppLink } from "./invitation";
import { preferences, requestId } from "./storage";
import type {
  Credentials,
  DeviceStatus,
  Player,
  RecoveryData,
  CastRole,
  RoundOutcome,
  SessionData,
  View,
} from "./types";
import { Icon } from "./icons";
import { ROUND_RULES, RandomRulesSwitch, RuleArt, RuleIndicator } from "./round-rules";
import { RoleClue, RoleMeaning } from "./role-meaning";
import { baitDecoy, CAST, castCopy, RoleBadge, RoleIntel } from "./full-cast";
import {
  MOTION,
  useDelayedBusy,
  type ScreenMotion,
} from "./motion";
import {
  CheckStroke,
  ExpandSection,
  MotionSheet,
  ScreenTransition,
  SelectionCheck,
} from "./motion-ui";
import { play as playSound, playShared, setSound, soundOn, onSoundChange } from "./sound";
import { HandSheet } from "./cards/Hand";
import { Announcements } from "./cards/Announce";
import { centre as fxCentre, flash as fxFlash, ring as fxRing, shake as fxShake, sparks as fxSparks } from "./cards/fx";
import { StoryOfTheNight } from "./cards/Results";
import {
  CardTextSwitch,
  PowerCardsSwitch,
  type BallotCard,
  type Who,
} from "./cards/Round";
import { CardBacks, Stamp, TopicEmblem, Type } from "./theme";
import { Home, LookPicker, Finale } from "./v2/Bookends";
import { V2Game, V2_PHASES, type V2Ctx } from "./v2/Game";
type Page =
  | "web_join"
  | "recover"
  | "secret"
  | "home"
  | "create"
  | "host_setup"
  | "scan"
  | "invitation"
  | "wifi"
  | "identity"
  | "topics"
  | "help"
  | "story"
  | null;
const errorText = (error: unknown) => {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error)
    return String(error.message);
  return "Could not complete that action. Please try again.";
};
const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return (
    parts.length === 1
      ? Array.from(parts[0]).slice(0, 2).join("")
      : parts
          .map((w) => Array.from(w)[0])
          .slice(0, 2)
          .join("")
  ).toUpperCase();
};
const OUTCOME_HEADLINE: Record<RoundOutcome, string> = {
  correct: "You voted right",
  wrong: "You guessed wrong",
  escaped: "You escaped",
  caught: "You were caught",
  spotted: "You were spotted",
};
const outcomeHeadline = (o: RoundOutcome, role?: CastRole | null, bait?: boolean) =>
  role === "accomplice" && o === "caught"
    ? "Your Imposter was caught"
    : role === "accomplice" && o === "spotted"
      ? "The Detective spotted you"
      : role === "decoy" && o === "spotted"
        ? bait
          ? "The room convicted you"
          : "The Imposter spotted you"
        : OUTCOME_HEADLINE[o];
const OUTCOME_STAMP: Record<RoundOutcome, string> = {
  correct: "Correct",
  wrong: "Wrong",
  escaped: "Escaped",
  caught: "Caught",
  spotted: "Spotted",
};
const goodOutcome = (o: RoundOutcome | null | undefined) =>
  o === "correct" || o === "escaped";
function Avatar({
  player,
  large = false,
  mine = false,
}: {
  player?: Pick<Player, "name" | "id"> & { look?: string };
  large?: boolean;
  mine?: boolean;
}) {
  const tint = player
    ? [...player.name].reduce((n, c) => n + c.charCodeAt(0), 0) % 3
    : 0;
  // Everyone has a character look in 2.0: show their portrait, not initials.
  if (player?.look && isLook(player.look)) {
    return (
      <span className={`avatar avatar-look ${large ? "large" : ""}${mine ? " mine" : ""}`}>
        <img src={`/art/v2/${player.look}-portrait.webp`} alt="" decoding="async" draggable={false} />
      </span>
    );
  }
  return (
    <span
      className={`avatar ${large ? "large" : ""} ${mine ? "mine" : `tint-${tint}`}`}
    >
      {initials(player?.name || "?")}
    </span>
  );
}
function Cards({ className = "" }: { className?: string }) {
  return <CardBacks className={`cards-art ${className}`} />;
}
/** Who a waiting screen is still waiting for, by name. */
function Button({
  children,
  onClick,
  kind = "primary",
  disabled = false,
  type = "button",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: "primary" | "outline" | "text" | "danger";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.button
      type={type}
      whileTap={disabled || reduced ? undefined : { scale: 0.975 }}
      transition={MOTION.press}
      className={`button ${kind} ${className}`}
      disabled={disabled}
      onClick={
        onClick &&
        (() => {
          onClick();
          // After the tap's own work, so creating audio never delays a transition.
          window.setTimeout(() => playSound("tap"), 0);
        })
      }
    >
      {children}
    </motion.button>
  );
}
function Header({
  title,
  back,
  right,
  notice,
}: {
  title?: string;
  back?: () => void;
  right?: ReactNode;
  notice?: ReactNode;
}) {
  return (
    <>
      <header className="appbar">
        {back ? (
          <button className="icon-button" onClick={back} aria-label="Go back">
            <Icon name="back" />
          </button>
        ) : (
          <span className="bar-spacer" />
        )}
        <span title={title}>{title}</span>
        <span className="bar-right">{right}</span>
      </header>
      {notice}
    </>
  );
}
export default function App() {
  const reduced = useReducedMotion();
  const [page, setPage] = useState<Page>(webGuest ? "web_join" : "home");
  const [direction, setDirection] = useState(1);
  const [returnPage, setReturnPage] = useState<Page>("home");
  const [view, setView] = useState<View | null>(null);
  const current = useRef<View | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [busy, setBusy] = useState(false);
  const showBusy = useDelayedBusy(busy);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [disconnected, setDisconnected] = useState(false);
  const [booting, setBooting] = useState(true);
  // Three or more dropped players fold into one line; tap to list them.
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [name, setName] = useState(preferences.getItem("imposter.name") || "");
  const [partyName, setPartyName] = useState("Friday night");
  const [wifi, setWifi] = useState("");
  const [invitation, setInvitation] = useState(webGuest ? entryInvitation : "");
  const [details, setDetails] = useState<{
    name: string;
    host_name: string;
    wifi: string;
    phase?: string;
  } | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState("");
  const [showTopicSearch, setShowTopicSearch] = useState(false);
  const [editWifi, setEditWifi] = useState(false);
  const [vote, setVote] = useState("");
  const [bet, setBet] = useState(0);
  // Full Cast ballot extras: the imposter names both; the detective may name an accomplice.
  const [accomplicePick, setAccomplicePick] = useState<string | null>(null);
  const [decoyPick, setDecoyPick] = useState<string | null>(null);
  // The round whose party results this player has opened, after their own.
  const [roomSeen, setRoomSeen] = useState<number | null>(null);
  // The round whose Full Cast role screen this player has moved past.
  const [roleSeen, setRoleSeen] = useState<number | null>(null);
  const [clueEditor, setClueEditor] = useState<{
    round: number;
    turn: number;
    text: string;
    existing: boolean;
  } | null>(null);
  const [reportTargets, setReportTargets] = useState<string[]>([]);
  const [revealRequested, setRevealed] = useState(false);
  const revealRound = useRef<number | null>(null);
  const revealed = revealRequested && revealRound.current === view?.round_id;
  // Power cards: the hand sheet, the card sent with a vote, and the host's
  // OK to open the vote while a clue is still owed.
  const [handOpen, setHandOpen] = useState(false);
  const [selectedLook, setLook] = useState("");
  const [peeking, setPeeking] = useState(false);
  // A new phase is a new screen: the hand closes rather than covering it.
  useEffect(() => setHandOpen(false), [view?.phase, view?.round_id]);
  const [ballotCard, setBallotCard] = useState<BallotCard | null>(null);
  const [confirmOpenVote, setConfirmOpenVote] = useState(false);
  // Block screenshots only while a private card is face up. Browsers cannot
  // block them at all, so this is the installed app only.
  useEffect(() => {
    if (native)
      device(revealed || handOpen || peeking ? "secureScreen" : "allowScreenshots").catch(() => {});
  }, [revealed, handOpen, peeking]);
  const reviewRound = useRef<number | null>(null);
  const [qrImage, setQrImage] = useState<{ invitation: string; url: string }>();
  const [showQr, setShowQr] = useState(false);
  const hostInvitation =
    view?.host_invitation || (credentials?.is_host ? credentials.invitation : "");
  const qr = qrImage?.invitation === hostInvitation ? qrImage.url : "";
  const [showRoundSettings, setShowRoundSettings] = useState(false);
  const [skipRule, setSkipRule] = useState<boolean | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [confirm, setConfirm] = useState<{
    title: string;
    body: string;
    label: string;
    action: () => void;
  } | null>(null);
  const [background, setBackground] = useState(false);
  const pending = useRef(false);
  const scanVideo = useRef<HTMLVideoElement>(null);
  const scanCancelled = useRef(false);
  const cameraStream = useRef<MediaStream | null>(null);
  const polling = useRef(false);
  const actionAttempt = useRef<{ key: string; id: string } | null>(null);
  const externalHandled = useRef("");
  const [checkingHost, setCheckingHost] = useState(false);
  // A browser guest whose saved player couldn't reach the host (an iPhone
  // reloads the tab as it wakes, before Wi-Fi is back) keeps trying.
  const [retryResume, setRetryResume] = useState(false);
  const [sessionBlocked, setSessionBlocked] = useState("");
  const [canResume] = useState(() => !webGuest || persistentResume());
  const [recovery, setRecovery] = useState<{
    name: string;
    code: string;
  } | null>(null);
  const reconnectRequest =
    view?.is_host &&
    view.phase !== "ended" &&
    !showQr &&
    !confirm &&
    !clueEditor
      ? view.reconnect_requests?.[0]
      : undefined;
  useEffect(() => {
    if (view?.is_host && view.reconnect_requests?.length) setShowQr(false);
  }, [view?.reconnect_requests?.[0]?.id]);

  const accept = useCallback((v: View) => {
    if (current.current?.id === v.id && current.current.revision > v.revision)
      return;
    current.current = v;
    diagnosticsView(v);
    setView(v);
  }, []);
  const adopt = useCallback(
    (s: SessionData) => {
      saveSession(s);
      setSessionId(s.session_id);
      setCredentials(s.credentials);
      accept(s.view);
      setDirection(1);
      setPage(null);
      setDisconnected(false);
      setSessionBlocked("");
      setRecovery(null);
      setRevealed(false);
      setError("");
    },
    [accept],
  );
  const execute = async (fn: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      recordDiagnostic("operation_error", { kind: errorKind(e) });
      setError(errorText(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const act = async (
    kind: string,
    value: unknown = null,
    expectedRound?: number,
  ) => {
    if (!current.current) return;
    const roundId = expectedRound ?? current.current.round_id;
    const key = JSON.stringify([roundId, kind, value]);
    if (actionAttempt.current?.key !== key)
      actionAttempt.current = { key, id: requestId() };
    const v = await api<View>("action", {
      session_id: sessionId,
      action: {
        id: actionAttempt.current.id,
        round_id: roundId,
        kind,
        value,
      },
    });
    actionAttempt.current = null;
    accept(v);
  };
  const send = (kind: string, value: unknown = null) =>
    execute(() => act(kind, value));
  useEffect(() => {
    if (
      clueEditor &&
      (view?.phase !== "discussion" ||
        view.round_id !== clueEditor.round ||
        disconnected)
    ) {
      setClueEditor(null);
      if (view?.phase === "voting")
        setNotice("Voting has started. Clues are now read-only.");
    }
  }, [view?.phase, view?.round_id, disconnected, clueEditor?.round]);
  const refreshDevice = useCallback(async () => {
    try {
      const s = await device("status");
      setStatus(s);
      setWifi((old) => old || s.wifi_name || "Home Wi-Fi");
    } catch {
      /* The explicit setup action reports device errors. */
    }
  }, []);

  useEffect(() => {
    if (status?.platform === "android") {
      recordDiagnostic("wifi_status", { available: status.wifi });
    }
  }, [status?.platform, status?.wifi]);

  useEffect(() => {
    if (error) recordDiagnostic("error_shown");
  }, [error]);

  useEffect(() => {
    let mounted = true;
    refreshDevice();
    const saved = storedSession();
    if (!saved) {
      setBooting(false);
      return;
    }
    (async () => {
      try {
        let s: SessionData;
        try {
          s = {
            ...saved,
            view: await api<View>("state", { session_id: saved.session_id }),
          };
        } catch {
          if (saved.credentials.is_host)
            throw new Error(
              "Your hosted party is no longer running. Create a new party.",
            );
          s = await api<SessionData>("resume", { ...saved.credentials });
        }
        if (mounted) adopt(s);
      } catch (e) {
        if (mounted) {
          if (
            webGuest &&
            !saved.credentials.is_host &&
            e instanceof ApiError &&
            e.code === "unreachable"
          )
            setRetryResume(true);
          if (
            saved.credentials.is_host ||
            (e instanceof ApiError &&
              ["no_player", "invitation_expired", "party_closed"].includes(
                e.code,
              ))
          )
            clearSession();
          setError(errorText(e));
        }
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [adopt, refreshDevice]);

  useEffect(() => {
    if (!webGuest || booting || page !== "web_join" || sessionId || !invitation)
      return;
    let active = true,
      inFlight = false,
      found = false,
      first = true;
    // Until the host answers, keep trying: the phone may still be rejoining
    // the Wi-Fi. A saved player is reconnected as soon as the host is back.
    const check = async () => {
      if (!active || inFlight || document.hidden) return;
      inFlight = true;
      if (first) setCheckingHost(true);
      try {
        const saved = retryResume ? storedSession() : null;
        if (saved) {
          const s = await api<SessionData>("resume", { ...saved.credentials });
          if (active) {
            setRetryResume(false);
            adopt(s);
          }
          return;
        }
        if (!found) {
          const d = await api<NonNullable<typeof details>>("inspect", { invitation });
          if (active) {
            found = true;
            setDetails(d);
            setError("");
          }
        }
      } catch (e) {
        if (active) {
          if (!(e instanceof ApiError) || !["unreachable", "rate_limit"].includes(e.code))
            setRetryResume(false);
          setError(errorText(e));
        }
      } finally {
        inFlight = false;
        if (active && first) {
          first = false;
          setCheckingHost(false);
        }
      }
    };
    check();
    const timer = window.setInterval(check, 2000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [booting, page, sessionId, invitation, retryResume, adopt]);

  useEffect(() => {
    if (!webGuest || page !== "recover" || !recovery) return;
    let active = true,
      inFlight = false;
    const check = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const result = await api<RecoveryData>("recover", {
          invitation,
          player: recovery.name,
        });
        if (active && result.session) adopt(result.session);
        else if (active && result.code && result.code !== recovery.code)
          setRecovery({ name: recovery.name, code: result.code });
      } catch (e) {
        if (active) {
          if (
            e instanceof ApiError &&
            e.code !== "unreachable" &&
            e.code !== "rate_limit"
          )
            setRecovery(null);
          setError(errorText(e));
        }
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(check, 2000);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [page, recovery, invitation, adopt]);

  useEffect(() => {
    if (!native) return;
    const update = () => void refreshDevice();
    window.addEventListener("imposter-invitation", update);
    return () => window.removeEventListener("imposter-invitation", update);
  }, [refreshDevice]);

  useEffect(() => {
    const incoming = status?.invitation;
    if (!incoming) {
      externalHandled.current = "";
      return;
    }
    if (
      !native ||
      booting ||
      busy ||
      !incoming ||
      externalHandled.current === incoming
    )
      return;
    externalHandled.current = incoming;
    void device("consumeInvitation")
      .then(setStatus)
      .catch(() => {});
    try {
      const parsed = parseInvitation(incoming);
      if (current.current?.id === parsed.native.party_id) {
        if (disconnected && !current.current.is_host)
          void execute(() => readInvitation(incoming));
        return;
      }
      if (current.current) {
        setConfirm({
          title: "Join another party?",
          body: "Leave this party before opening the new invitation. Hosting players will end their current party.",
          label: "Leave and continue",
          action: () =>
            execute(async () => {
              if (current.current?.phase !== "ended")
                await act(current.current?.is_host ? "end" : "leave");
              await close();
              setConfirm(null);
              await readInvitation(incoming);
            }),
        });
      } else void execute(() => readInvitation(incoming));
    } catch (e) {
      setError(errorText(e));
    }
  }, [status?.invitation, booting, busy]);

  useEffect(() => {
    if (!sessionId || view?.phase === "ended" || sessionBlocked) return;
    let active = true;
    // The host keeps a 9s presence grace before it calls anyone offline, so the
    // player's own screen must not give up first. A phone on a busy Wi-Fi drops
    // the odd request; only a sustained outage is worth interrupting them for.
    let lastOk = Date.now();
    let lastPollFinished = lastOk;
    let reconnectReported = false;
    const refresh = async () => {
      if (polling.current) return;
      if (webGuest && document.hidden) return;
      const idle = Date.now() - lastPollFinished;
      if (webGuest && idle >= 2500) {
        recordDiagnostic("state_poll_delayed", { idle_ms: idle });
      }
      polling.current = true;
      try {
        const v = await api<View>("state", { session_id: sessionId });
        if (active) {
          accept(v);
          setDisconnected(false);
          lastOk = Date.now();
          reconnectReported = false;
        }
      } catch (e) {
        if (
          active &&
          e instanceof ApiError &&
          ["controller_replaced", "no_player"].includes(e.code)
        ) {
          setSessionBlocked(e.message);
          setDisconnected(true);
          setRevealed(false);
          return;
        }
        if (active && Date.now() - lastOk >= 5000) {
          if (!reconnectReported) {
            recordDiagnostic("reconnect_detected", { last_ok_age_ms: Date.now() - lastOk });
            reconnectReported = true;
          }
          setDisconnected(true);
          setRevealed(false);
        }
      } finally {
        lastPollFinished = Date.now();
        polling.current = false;
      }
    };
    const timer = window.setInterval(refresh, 600);
    const focus = () => {
      refreshDevice();
      refresh();
    };
    window.addEventListener("focus", focus);
    const visibility = () => {
      if (!document.hidden) focus();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [sessionId, view?.phase, accept, refreshDevice, sessionBlocked]);

  useEffect(() => {
    setRevealed(false);
    setVote("");
    setBet(0);
    setBallotCard(null);
    setConfirmOpenVote(false);
    setAccomplicePick(null);
    setDecoyPick(null);
    setReportTargets([]);
    setReportOpen(false);
    setSkipRule(null);
    setError("");
  }, [view?.round_id, view?.phase]);
  useEffect(() => {
    if (view?.round_notice) setNotice(view.round_notice);
  }, [view?.round_id, view?.round_notice]);
  useEffect(() => {
    if (
      page === "secret" &&
      (!view?.private_role ||
        disconnected ||
        view.round_id !== reviewRound.current)
    ) {
      document.documentElement.setAttribute("data-private-concealed", "");
      setRevealed(false);
      setPage(null);
    }
  }, [page, view?.round_id, !!view?.private_role, disconnected]);
  useEffect(() => {
    const hide = () => {
      document.documentElement.toggleAttribute(
        "data-motion-paused",
        document.hidden,
      );
      if (document.hidden) {
        document.documentElement.setAttribute("data-private-concealed", "");
        setRevealed(false);
        // The hand is private like the role card: it reopens only on a tap.
        setHandOpen(false);
      } else {
        refreshDevice();
      }
    };
    document.addEventListener("visibilitychange", hide);
    const conceal = () => {
      document.documentElement.setAttribute("data-private-concealed", "");
      setRevealed(false);
      setHandOpen(false);
    };
    window.addEventListener("pagehide", conceal);
    hide();
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", conceal);
      document.documentElement.removeAttribute("data-motion-paused");
    };
  }, [refreshDevice]);
  useEffect(() => {
    if (!hostInvitation) return;
    let alive = true;
    QRCode.toDataURL(hostInvitation, {
      width: 700,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#141916", light: "#F4F1E8" },
    }).then((url) => {
      if (alive) setQrImage({ invitation: hostInvitation, url });
    });
    return () => {
      alive = false;
    };
  }, [hostInvitation]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 2500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    const handler = () => {
      if (busy) return;
      if (confirm) {
        setConfirm(null);
        return;
      }
      if (showQr) {
        setShowQr(false);
        return;
      }
      if (skipRule !== null || reportOpen) {
        setSkipRule(null);
        setReportOpen(false);
        return;
      }
      if (showRoundSettings) {
        setShowRoundSettings(false);
        return;
      }
      if (clueEditor) {
        setClueEditor(null);
        return;
      }
      const panel = document.querySelector<HTMLButtonElement>('.v2-overlay .v2-panel-head button');
      if (panel) { panel.click(); return; }
      if (scanning) {
        void stopScan();
        return;
      }
      if (page === "help") {
        nav(returnPage, -1);
        return;
      }
      if (page && page !== "home") {
        const parent: Partial<Record<NonNullable<Page>, Page>> = {
          create: "home",
          host_setup: "create",
          scan: view ? null : "home",
          invitation: "scan",
          wifi: "scan",
          identity: "wifi",
          topics: null,
          secret: null,
        };
        nav(parent[page] ?? (view ? null : "home"));
        return;
      }
      if (view) {
        if (view.phase === "ended") void execute(close);
        else askLeave();
        return;
      }
      if (native) void device("minimize");
    };
    window.addEventListener("popstate", handler);
    window.addEventListener("imposter-back", handler);
    return () => {
      window.removeEventListener("popstate", handler);
      window.removeEventListener("imposter-back", handler);
    };
  });
  useEffect(
    () => () => {
      cameraStream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => {
    if (
      !confirm &&
      !showQr &&
      !reconnectRequest &&
      !clueEditor &&
      !showRoundSettings && skipRule === null && !reportOpen
    )
      return;
    document.documentElement.setAttribute("data-private-concealed", "");
    setRevealed(false);
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(
      () =>
        document
          .querySelector<HTMLElement>(
            clueEditor
              ? ".clue-editor input"
              : showRoundSettings
                ? ".round-settings [role=switch]"
                : ".bottom-sheet button",
          )
          ?.focus(),
      60,
    );
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pending.current) return;
        setConfirm(null);
        setShowQr(false);
        setClueEditor(null);
        setSkipRule(null);
        setReportOpen(false);
        setShowRoundSettings(false);
        if (reconnectRequest) send("reject_reconnect", reconnectRequest.id);
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = [
        ...document.querySelectorAll<HTMLElement>(
          ".bottom-sheet button:not(:disabled), .bottom-sheet input:not(:disabled), .bottom-sheet a[href], .bottom-sheet summary",
        ),
      ].filter((node) => node.getClientRects().length > 0);
      const first = nodes[0],
        last = nodes.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keys);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", keys);
      document.body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [
    confirm,
    showQr,
    reconnectRequest?.id,
    skipRule !== null,
    reportOpen,
    clueEditor?.turn,
    showRoundSettings,
  ]);

  const nav = (p: Page, explicitDirection?: number) => {
    const depth: Record<string, number> = {
      home: 0,
      web_join: 0,
      recover: 1,
      secret: 1,
      create: 1,
      host_setup: 2,
      scan: 1,
      invitation: 2,
      wifi: 3,
      identity: 4,
      topics: 1,
      help: 10,
    };
    setDirection(
      explicitDirection ??
        ((depth[p ?? "home"] ?? 0) < (depth[page ?? "home"] ?? 0) ? -1 : 1),
    );
    if (revealed) {
      document.documentElement.setAttribute("data-private-concealed", "");
      setRevealed(false);
    }
    setError("");
    setPage(webGuest && p === "home" ? "web_join" : p);
    setShowQr(false);
    setShowRoundSettings(false);
  };
  const requestReconnect = async (player: string) => {
    const result = await api<RecoveryData>("recover", { invitation, player });
    if (result.session) adopt(result.session);
    else if (result.code) setRecovery({ name: player, code: result.code });
  };
  const help = () => {
    setReturnPage(page);
    nav("help");
  };
  const person = (id: string | null | undefined) =>
    view?.players.find((p) => p.id === id);
  const playerName = (id: string | null | undefined) =>
    person(id)?.name || "Player";
  const me = person(view?.my_id);
  const who: Who = {
    name: playerName,
    avatar: (id) => <Avatar player={person(id)} mine={id === view?.my_id} />,
  };
  const activePlayers = view?.players.filter((p) => !p.left) || [];
  // Shared sound beats: each plays once per round on every phone, from the
  // same moment the host already times for the screens.
  const sounded = useRef(new Set<string>());
  useEffect(() => {
    if (!view) return;
    const once = (key: string, fn: () => void) => {
      if (sounded.current.has(key)) return;
      sounded.current.add(key);
      fn();
    };
    const round = view.round_id;
    const beat = view.reveal;
    const elapsed = beat ? beat.total_ms - beat.remaining_ms : 0;
    const voters = view.players.filter((p) => !p.left).length;
    if (view.phase === "rule_reveal" && beat?.stage === "shuffle")
      once(`riffle-${round}`, () => playShared("riffle", elapsed));
    if (view.phase === "result_reveal" && beat?.stage === "suspense")
      once(`suspense-${round}`, () => playShared("suspense", elapsed));
    if (view.phase === "result_reveal" && beat?.stage === "verdict" && view.verdict) {
      const { escaped, my_outcome } = view.verdict;
      once(`verdict-${round}`, () => {
        if (elapsed > 300) return;
        playSound(escaped ? "escape" : "gavel");
        // Your own result lands a beat after the room's verdict sound.
        if (my_outcome)
          window.setTimeout(() => playSound(goodOutcome(my_outcome) ? "win" : "lose"), 700);
      });
    }
    if (view.phase === "voting" && view.my_vote && view.vote_count >= voters - 2 && view.vote_count < voters)
      once(`heartbeat-${round}`, () => playSound("heartbeat"));
    if (view.phase === "punishment" && view.punishment && !view.punishment.choice)
      once(`drumroll-${round}-${view.punishment.turn}`, () => playSound("drumroll"));
    if (view.phase === "session_complete")
      once(`celebrate-${view.score_session.number}`, () => playSound("celebrate"));
  }, [view]);
  // Game feel on the round's big beats: the role card flips with a flash and
  // a burst; your own result lands with sparks or a heavy thud.
  useEffect(() => {
    if (!revealed || view?.phase !== "roles") return;
    const t = window.setTimeout(() => {
      const card = document.querySelector(".role-flip");
      const [x, y] = fxCentre(card);
      const imposter = !!view?.private_role?.imposter;
      fxFlash("#fff", 0.35, 240);
      fxRing(x, y, imposter ? "#d98672" : "#f4f1e8", 420, 700);
      fxSparks(x, y, { n: 22, c1: "#f4f1e8", c2: imposter ? "#d98672" : "#d6f56b", spread: 220, dur: 1000 });
      fxShake(undefined, 4, 300);
    }, 230);
    return () => window.clearTimeout(t);
  }, [revealed]); // eslint-disable-line react-hooks/exhaustive-deps
  const resultBeat = view?.phase === "result_reveal" && view.verdict?.my_outcome ? `${view.round_id}-${view.verdict.my_outcome}` : null;
  useEffect(() => {
    if (!resultBeat || !view?.verdict?.my_outcome) return;
    const good = goodOutcome(view.verdict.my_outcome);
    const t = window.setTimeout(() => {
      const [x, y] = fxCentre(document.querySelector(".outcome-art"));
      if (good) {
        fxSparks(x, y, { n: 36, c1: "#f4f1e8", c2: "#d6f56b", spread: 260, dur: 1200 });
        fxRing(x, y, "#d6f56b", 420, 700);
        fxShake(undefined, 5, 320);
      } else {
        fxRing(x, y, "#d98672", 360, 650);
        fxShake(undefined, 8, 380);
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [resultBeat]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sound, setSoundState] = useState(soundOn);
  useEffect(() => {
    const off = onSoundChange(setSoundState);
    return () => {
      off();
    };
  }, []);
  const disconnectedPlayers = activePlayers.filter((p) => !p.connected);
  const connectionPaused =
    !!view?.paused && !!view.pause_reason?.includes("disconnected");
  const showPauseScreen = !!view?.paused && !connectionPaused;
  const reviewingCard =
    page === "secret" &&
    !!view?.private_role &&
    view.round_id === reviewRound.current &&
    !disconnected;
  const captureHostLog = async () => {
    if (sessionId && current.current?.is_host) {
      try {
        archiveHostLog(await api<HostLog | null>("diagnostics", { session_id: sessionId }));
      } catch {
        // Export the local history if the host session is no longer available.
      }
    }
  };

  const exportLogs = () => execute(async () => {
    if (current.current?.is_host) await captureHostLog();
    const { filename, contents } = prepareLogExport();
    const saved = native ? await saveLogFile(filename, contents) : null;
    if (saved === null) downloadLogs(filename, contents);
    else if (saved) setNotice("Logs saved");
  });

  const exportLogsButton = () => (
    <Button kind="text" disabled={busy} onClick={exportLogs}>
      Export logs
    </Button>
  );

  const close = async () => {
    if (current.current?.is_host) await captureHostLog();
    if (sessionId) await api("close", { session_id: sessionId });
    clearSession();
    setSessionId("");
    setCredentials(null);
    current.current = null;
    diagnosticsView(null);
    setView(null);
    setDetails(null);
    setDisconnected(false);
    setSessionBlocked("");
    nav("home", -1);
  };
  const askLeave = () => {
    if (!view) return;
    if (revealed) {
      document.documentElement.setAttribute("data-private-concealed", "");
      setRevealed(false);
    }
    setConfirm({
      title: view.is_host ? "End this party?" : "Leave the party?",
      body: view.is_host
        ? "Everyone will see the final standings. An unfinished round earns no points."
        : "Your place will be marked as left. An unfinished round will pause.",
      label: view.is_host ? "End party" : "Leave party",
      action: () =>
        execute(async () => {
          await act(view.is_host ? "end" : "leave");
          if (!view.is_host) await close();
          setConfirm(null);
        }),
    });
  };
  const askAbandon = () => {
    setRevealed(false);
    setShowRoundSettings(false);
    setSkipRule(!!view?.random_rules);
  };
  const confirmRemovePlayer = (player: Player) =>
    setConfirm({
      title: `Remove ${player.name}?`,
      body:
        view?.phase === "lobby"
          ? "They can scan the invitation to join again before a round starts."
          : "They will leave this round. With fewer than three players, everyone returns to the lobby.",
      label: "Remove player",
      action: () =>
        execute(async () => {
          await act("remove", player.id);
          setConfirm(null);
        }),
    });
  const create = async (useBackground: boolean) => {
    if (useBackground) {
      const s = await device("startHosting");
      if (!s.background_supported)
        throw new Error(
          "Background hosting is unavailable on this device. Keep the app open instead.",
        );
    }
    try {
      const s = await api<SessionData>("create", {
        name: partyName.trim(),
        player: name.trim(),
        wifi: wifi.trim() || "Home Wi-Fi",
      });
      preferences.setItem("imposter.name", name.trim());
      adopt(s);
    } catch (e) {
      if (useBackground) await device("stopHosting").catch(() => {});
      throw e;
    }
  };
  const readInvitation = async (text: string) => {
    const parsed = parseInvitation(text);
    if (current.current && current.current.id !== parsed.native.party_id)
      throw Error("Scan an updated invitation for your current party.");
    const saved = native ? storedSession() : null;
    if (saved && !saved.credentials.is_host) {
      let previous: ReturnType<typeof parseInvitation> | undefined;
      try {
        previous = parseInvitation(saved.credentials.invitation);
      } catch {
        // An invalid saved invitation cannot identify the returning player.
      }
      if (previous?.native.party_id === parsed.native.party_id) {
        if (previous.native.certificate !== parsed.native.certificate)
          throw Error("This invitation does not match your saved party.");
        const session = await api<SessionData>("resume", {
          ...saved.credentials,
          invitation: parsed.text,
        });
        adopt(session);
        await api("close", { session_id: saved.session_id }).catch(() => {});
        return;
      }
    }
    setInvitation(parsed.text);
    setDetails(null);
    nav("wifi");
  };
  const stopScan = async () => {
    scanCancelled.current = true;
    cameraStream.current?.getTracks().forEach((t) => t.stop());
    cameraStream.current = null;
    if (native) {
      const { cancel } = await import("@tauri-apps/plugin-barcode-scanner");
      await cancel().catch(() => {});
    }
    setScanning(false);
    document.body.classList.remove("camera-active");
  };
  const scan = async () => {
    scanCancelled.current = false;
    setError("");
    setScanning(true);
    try {
      if (native) {
        const { scan, Format, checkPermissions, requestPermissions } =
          await import("@tauri-apps/plugin-barcode-scanner");
        let p = await checkPermissions();
        if (p !== "granted") p = await requestPermissions();
        if (p !== "granted")
          throw new Error(
            "Camera access is off. Enable it in app settings or paste an invitation.",
          );
        document.body.classList.add("camera-active");
        const result = await scan({ windowed: true, formats: [Format.QRCode] });
        await readInvitation(result.content);
      } else {
        const detectorClass = (
          window as unknown as {
            BarcodeDetector?: new (options: { formats: string[] }) => {
              detect: (
                video: HTMLVideoElement,
              ) => Promise<{ rawValue: string }[]>;
            };
          }
        ).BarcodeDetector;
        if (!detectorClass)
          throw new Error(
            "QR scanning is unavailable in this browser. Paste the host invitation instead.",
          );
        cameraStream.current = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (scanVideo.current) {
          scanVideo.current.srcObject = cameraStream.current;
          await scanVideo.current.play();
        }
        const detector = new detectorClass({ formats: ["qr_code"] });
        while (cameraStream.current) {
          if (scanVideo.current) {
            const codes = await detector.detect(scanVideo.current);
            if (codes[0]) {
              await readInvitation(codes[0].rawValue);
              break;
            }
          }
          await new Promise((r) => setTimeout(r, 200));
        }
      }
    } catch (e) {
      if (!scanCancelled.current) setError(errorText(e));
    } finally {
      await stopScan();
    }
  };

  const editClue = (turn: number) => {
    if (!view || view.phase !== "discussion") return;
    const entry = view.clues?.find(
      (c) => c.player_id === view.my_id && c.turn === turn,
    );
    setClueEditor({
      round: view.round_id,
      turn,
      text: entry?.text || "",
      existing: !!entry,
    });
  };
  const clueHistory = (playerId: string, editable = false) => (
    <span className="clue-history">
      {(view?.performed || [])
        .filter((entry) => entry.player_id === playerId)
        .sort((a, b) => a.turn - b.turn)
        .map(({ turn }) =>
          editable ? (
            <button
              key={turn}
              className="clue-entry clue-edit"
              aria-label={`Unmark performed clue for turn ${turn}`}
              disabled={busy || view?.paused}
              onClick={() => send("performed", { turn, performed: false })}
            >
              Turn {turn}: Performed
            </button>
          ) : (
            <span key={turn} className="clue-entry">
              Turn {turn}: Performed
            </span>
          ),
        )}
      {(view?.clues || [])
        .filter((c) => c.player_id === playerId)
        .sort((a, b) => a.turn - b.turn)
        .map((c) =>
          editable ? (
            <button
              key={c.turn}
              className="clue-entry clue-edit"
              aria-label={`Edit my clue for turn ${c.turn}`}
              disabled={busy || view?.paused}
              onClick={() => editClue(c.turn)}
            >
              Turn {c.turn}: {c.text}
              <Icon name="edit" size={15} />
            </button>
          ) : (
            <span key={c.turn} className="clue-entry">
              Turn {c.turn}: {c.text}
            </span>
          ),
        )}
    </span>
  );
  function playersList(showClues = false) {
    // Discussion lists players in the round's speaking order, first speaker on top.
    const order = showClues ? view?.speaking_order ?? null : null;
    const players = order
      ? [...activePlayers].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      : activePlayers;
    return (
      <div className={`players-list ${order ? "speaking" : ""}`}>
        {players.map((p, i) => (
          <motion.div
            className="player-row"
            key={p.id}
            layout={!reduced}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: i * 0.035 }}
          >
            {order && <span className={`speak-order ${i === 0 ? "first" : ""}`}>{i + 1}</span>}
            <Avatar player={p} mine={p.id === view?.host_id} />
            <div className="player-details">
              <strong>
                {p.name}
                {showClues && p.id === view?.my_id ? " · You" : ""}
                {order && i === 0 && <span className="starts-tag">Starts</span>}
                {!p.connected && (
                  <span className="player-connection-label">Disconnected</span>
                )}
              </strong>
              {!showClues && (
                <span>
                  {p.id === view?.my_id &&
                  p.id !== view?.host_id &&
                  !p.ready ? (
                    "You"
                  ) : (
                    <>
                      {p.id === view?.my_id ? "You · " : ""}
                      {p.id === view?.host_id
                        ? "Host"
                        : !p.connected
                          ? "Waiting to reconnect"
                          : p.ready
                            ? "Ready"
                            : "Not ready yet"}
                    </>
                  )}
                </span>
              )}
              {showClues && clueHistory(p.id, p.id === view?.my_id && view.phase === "discussion")}
              {showClues &&
                view?.phase === "discussion" &&
                (view.round_rule === "act_it" ||
                  view.round_rule === "sound_only") &&
                p.id === view.my_id &&
                !view.performed?.some(
                  (c) => c.player_id === p.id && c.turn === view.clue_turn,
                ) && (
                  <button
                    className="inline-link add-clue"
                    disabled={busy || view.paused}
                    onClick={() =>
                      send("performed", {
                        turn: view.clue_turn,
                        performed: true,
                      })
                    }
                  >
                    Mark my turn performed
                  </button>
                )}
              {showClues && view?.phase === "discussion" &&
                view?.round_rule !== "act_it" && view?.round_rule !== "sound_only" &&
                p.id === view?.my_id &&
                !view.clues?.some(
                  (c) => c.player_id === p.id && c.turn === view.clue_turn,
                ) && (
                  <button
                    className="inline-link add-clue"
                    disabled={busy || view.paused}
                    onClick={() => editClue(view.clue_turn || 1)}
                  >
                    Add clue for turn {view.clue_turn || 1}
                  </button>
                )}
            </div>
            {p.id === view?.host_id ? (
              <Icon name="crown" className="lime" />
            ) : !p.connected ? (
              <span className="connection-dot offline" />
            ) : view?.phase === "lobby" && p.ready ? (
              <span className="ready-mark" aria-label="Ready">
                <Stamp tone="lime" slam>Ready</Stamp>
              </span>
            ) : null}
            {view?.is_host && p.id !== view.my_id && view.phase === "lobby" && (
              <button
                className="player-manage"
                aria-label={`Manage ${p.name}`}
                onClick={() => confirmRemovePlayer(p)}
              >
                <span className="sr-only">Manage {p.name}</span>
              </button>
            )}
          </motion.div>
        ))}
      </div>
    );
  }
  const footer = (children: ReactNode) => (
    <div className="actions">{children}</div>
  );
  const openRoundSettings = () => {
    setError("");
    setRevealed(false);
    setShowRoundSettings(true);
  };
  const kickoffToggle = <RandomRulesSwitch checked={!!view?.random_rules} disabled={busy} toggle={() => send("random_rules", !view?.random_rules)} />;
  const canSkipRound = !!view?.is_host && ["rule_reveal", "topic_voting", "topic_chosen", "roles", "discussion", "voting"].includes(view.phase);
  const nonverbal =
    view?.round_rule === "act_it" || view?.round_rule === "sound_only";
  const deckMessage =
    view?.deck_status?.reason === "recent"
      ? "The remaining words are too similar to recent clues."
      : view?.deck_status?.reason === "hints"
        ? "The remaining words need more possible answers for their imposter hints."
        : view?.deck_status?.reason === "incompatible"
          ? "Enable a topic with enough words for this rule."
          : "The enabled topics have used all their fresh words.";
  const invitationButton = view?.is_host ? (
    <button
      className="icon-button"
      aria-label="Show invitation QR code"
      onClick={() => setShowQr(true)}
    >
      <Icon name="qr" />
    </button>
  ) : undefined;
  const connectionStatus =
    !disconnected &&
    view?.phase !== "ended" &&
    disconnectedPlayers.length > 0 ? (
      <aside
        className="player-connection-notice"
        aria-label="Player connection status"
      >
        {disconnectedPlayers.length > 2 && (
          <button
            type="button"
            className="connection-summary"
            aria-expanded={connectionOpen}
            onClick={() => setConnectionOpen((open) => !open)}
          >
            <span role="status">
              <strong>{disconnectedPlayers[0].name}</strong> and {disconnectedPlayers.length - 1} more disconnected
            </span>
            <span className="connection-toggle">{connectionOpen ? "Hide" : "Show"}</span>
          </button>
        )}
        {(disconnectedPlayers.length <= 2 || connectionOpen) && (
          <ul role="status" aria-atomic="true">
            {disconnectedPlayers.map((p) => (
              <li key={p.id}>
                <strong>{p.name}</strong>
                <span>Disconnected</span>
              </li>
            ))}
          </ul>
        )}
        {connectionPaused && (
          <div className="connection-wait">
            <span>Waiting to continue.</span>
            {view?.is_host && (
              <button
                className="inline-link"
                disabled={busy}
                onClick={askAbandon}
              >
                Skip round
              </button>
            )}
          </div>
        )}
      </aside>
    ) : null;
  const reconnect = () => (
    <>
      <div className="center-stage reconnecting-content">
        <img className="reconnect-art" alt="" src="/art/v2/kit-ring.webp"/>
        <h1>Hold that thought.</h1>
        <p>
          Reconnecting to{" "}
          {view?.is_host
            ? "your party"
            : `${playerName(view?.host_id)}’s party`}
          .
        </p>
        <p className="muted">
          {sessionBlocked ||
            "Your place and score stay with the host while this party is running."}
        </p>
        <div className="setting-row">
          <Icon name="wifi" />
          <div>
            <strong>{view?.wifi}</strong>
            <span>
              Checking connection
              <span className="spinner small-spinner" />
            </span>
          </div>
        </div>
      </div>
      {footer(
        <>
          <Button
            kind="outline"
            disabled={busy || !!sessionBlocked}
            onClick={() =>
              execute(async () => {
                const v = await api<View>("state", { session_id: sessionId });
                accept(v);
                setDisconnected(false);
              })
            }
          >
            Check connection
          </Button>
          {webGuest && sessionBlocked && credentials && (
            <Button
              disabled={busy}
              onClick={() =>
                execute(async () =>
                  adopt(await api<SessionData>("resume", { ...credentials })),
                )
              }
            >
              Reconnect this tab
            </Button>
          )}
          {native && !view?.is_host && (
            <Button disabled={busy} onClick={() => nav("scan")}>
              Scan updated invitation
            </Button>
          )}
          {webGuest && !sessionBlocked && (
            <p className="muted center compact">
              If the host’s address changed, scan their new QR and choose
              Reconnect my player.
            </p>
          )}
          {exportLogsButton()}
          <Button
            kind="text"
            onClick={() =>
              setConfirm({
                title: "Leave this connection?",
                body: "Your saved place on this phone will be cleared. The host may need to abandon the interrupted round.",
                label: "Return home",
                action: () => execute(close),
              })
            }
          >
            Leave party
          </Button>
        </>,
      )}
    </>
  );

  function screen(): ReactNode {
    if (booting)
      return (
        <div className="center-stage boot">
          <Cards />
          <span className="spinner" />
          <p className="muted">Finding your party…</p>
        </div>
      );
    if (webGuest && page === "web_join") {
      let parsed: ReturnType<typeof parseInvitation> | null = null;
      try {
        parsed = parseInvitation(invitation);
      } catch {
        /* Explain missing/invalid links below. */
      }
      const saved = storedSession();
      const android = /Android/i.test(navigator.userAgent);
      const joinable =
        details &&
        details.phase !== "ended" &&
        (!details.phase || details.phase === "lobby");
      return (
        <>
          <Header
            title="IMPOSTER"
            right={
              <button
                className="icon-button"
                onClick={help}
                aria-label="How to play"
              >
                <Icon name="info" />
              </button>
            }
          />
          <div className="web-join-heading">
            <Cards />
            <h1>{details?.name || parsed?.native.party_name || "One room. One secret."}</h1>
            <p className="muted">
              {details
                ? `Hosted by ${details.host_name}`
                : parsed
                  ? "Your party link"
                  : "Your host has the invitation."}
            </p>
          </div>
          <div className="setting-row">
            <Icon name="wifi" />
            <div>
              <strong>
                {details?.wifi ||
                  parsed?.native.wifi ||
                  "Join the host’s Wi-Fi"}
              </strong>
              <span>
                {details
                  ? "Connected locally · No internet needed"
                  : parsed
                    ? "Finding the host… Stay on this Wi-Fi and keep this page open."
                    : "Connect to the shared Wi-Fi, then scan the host’s QR."}
              </span>
            </div>
          </div>
          <p className="muted compact web-join-note">
            {details?.phase === "ended"
              ? "This party has ended. Ask the host for a new invitation."
              : details?.phase && details.phase !== "lobby"
                ? "A round is in progress. Returning players can reconnect below. New players join in the lobby."
                : "Closed your browser? Reconnect below to keep your place and score."}
          </p>
          {!canResume && (
            <p className="compact terra">
              Site storage is unavailable. If you close this tab, scan the QR
              again and ask the host to approve your reconnect.
            </p>
          )}
          <p className="muted compact web-privacy">
            Local browser play uses an unencrypted connection. Use Wi-Fi you
            trust.
          </p>
          {footer(
            <>
              {saved && (
                <Button
                  disabled={busy || checkingHost}
                  onClick={() =>
                    execute(async () =>
                      adopt(
                        await api<SessionData>("resume", {
                          ...saved.credentials,
                        }),
                      ),
                    )
                  }
                >
                  Reconnect my player
                </Button>
              )}
              {parsed && details?.phase !== "ended" && (
                <Button
                  kind="text"
                  disabled={busy || checkingHost}
                  onClick={() => nav("recover")}
                >
                  {saved ? "Recover with host approval" : "Reconnect my player"}
                </Button>
              )}
              {android && parsed?.browser && !saved && (
                <a className="button outline" href={androidAppLink(invitation)}>
                  Open in Imposter
                </a>
              )}
              {joinable && !saved ? (
                <Button
                  disabled={busy || checkingHost}
                  onClick={() => nav("identity")}
                >
                  Continue in browser
                </Button>
              ) : (
                parsed &&
                !saved && (
                  <Button
                    kind="outline"
                    disabled={busy || checkingHost}
                    onClick={() =>
                      execute(async () => {
                        setDetails(
                          await api<NonNullable<typeof details>>("inspect", {
                            invitation,
                          }),
                        );
                      })
                    }
                  >
                    {checkingHost ? "Finding the host…" : "Check connection"}
                  </Button>
                )
              )}
            </>,
          )}
        </>
      );
    }
    if (webGuest && page === "recover")
      return (
        <>
          <Header title="Reconnect" back={() => nav("web_join")} />
          <div className="center-stage">
            <img className="reconnect-art" alt="" src="/art/v2/moustache-seat.webp"/>
            <h1>
              {recovery ? "Check with your host." : "Your place is waiting."}
            </h1>
            {recovery ? (
              <div role="status">
                <p>Ask the host to approve {recovery.name} with this code:</p>
                <strong className="recovery-code">{recovery.code}</strong>
                <p className="muted">
                  Keep this page open. Your role, vote and score return after
                  approval.
                </p>
              </div>
            ) : (
              <>
                <p className="muted">
                  Use the name you joined with. The host will confirm it’s you
                  before restoring your player.
                </p>
                <label className="recovery-name">
                  Your name
                  <input
                    autoComplete="nickname"
                    maxLength={28}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
          {footer(
            recovery ? (
              <p className="muted center">Waiting for host approval…</p>
            ) : (
              <Button
                disabled={busy || !name.trim()}
                onClick={() => execute(() => requestReconnect(name.trim()))}
              >
                Request reconnect
              </Button>
            ),
          )}
        </>
      );
    if (page === "story" && view?.cards?.story)
      return (
        <>
          <Header title="Story of the night" back={() => nav(null, -1)} />
          <StoryOfTheNight view={view} who={who}/>
          {typeof navigator.share === "function" && (
            <Button onClick={()=>void execute(async()=>{
              try {
                await navigator.share({ title:"Story of the night", text:document.querySelector<HTMLElement>(".pc-story")?.innerText });
              } catch(error) {
                if (!(error instanceof DOMException && error.name==="AbortError")) throw error;
              }
            })}>Share</Button>
          )}
          {footer(<Button kind="outline" onClick={() => nav(null, -1)}>Back to the standings</Button>)}
        </>
      );
    if (page === "help")
      return (
        <>
          <Header title="Field guide" back={() => nav(returnPage, -1)} />
          <img className="guide-art" alt="" src="/art/v2/card-back-sm.webp"/>
          <h1>How to play</h1>
          <div className="field-guide">
            {(
              [
                [
                  "The game",
                  "One imposter has a hint, not the word. Clue, argue, vote.",
                  [
                    "Join the same Wi-Fi and be in the same room.",
                    "Pick a look at the table. It has nothing to do with your role.",
                    "Check your private role. The Imposter gets a hint. The Decoy may see a different word.",
                    "Hold the seal to peek. Let go to hide your role. Open the clue board to read earlier turns.",
                    "Give clues. Classic uses spoken clues. Act It uses silent movements without spelling or mouthing words. Sound Only uses sounds you make yourself, with no words, lyrics, gestures, or recordings. Talk normally when you discuss suspicions.",
                    "When you're done talking and reading your cards, tap Ready to vote. The host can open voting only once everyone is ready.",
                    "Vote in secret. Everyone votes at the same time.",
                  ],
                ],
                [
                  "The cast",
                  "Everyone has a role, dealt by history. Each scores its own way.",
                  [
                    "Three players: Imposter, Decoy, Gambler. The Judge joins at four, the Accomplice and Detective at five, and every player after that is another Gambler.",
                    "Over a session everyone takes their turn at each role.",
                  ],
                ],
                [
                  "Scoring",
                  "Back your read with your own points. First to the target wins.",
                  [
                    "Civilians can optionally bet up to 3 of their own points. Correct: gain the bet plus +1. Wrong: lose the bet. Your balance stays at 0 or above.",
                    "The host chooses 10–30 points. Highest final score wins when someone reaches the target; tied leaders share the win. A new session resets everyone to 0.",
                    "After each round, report rule-breaking or skip. A majority deducts up to 1 point after the following round, with a minimum balance of 0. Reports clear when a session ends.",
                  ],
                ],
                [
                  "Power cards",
                  "Draw before roles. One card per round. Golden cards change everything.",
                  [
                    "With 6 or more players and power cards on, everyone may draw or skip before roles, with no timer: when you're done you go on to your role. A draw costs 2 points; Underdogs draw free. One draw per round, with no limit per session.",
                    "Everyone sees who drew. When you play a card, everyone sees your name and its tier, never which card.",
                    "Play one active card per round, in its window: when you see your role, during the discussion, or on your ballot. Passive cards go off on their own if you played no active.",
                    "When two cards clash, Golden beats Rare and Rare beats Common. Same tier: the first one played wins.",
                  ],
                ],
                [
                  "Underdogs & Bounty",
                  "Fall behind and draws are free. When the leader slips, the Bounty pays.",
                  [
                    "From round 3, anyone a third of the target or more behind the leader is an Underdog: free draws, bets up to 3 whatever your points, and +1 on a winning bet. Lose a bet you couldn’t cover and you go to Drink or Dare.",
                    "When a leader loses a round, every non-leader who didn't lose gets the Bounty: +1, growing by 1 each round the leader survives, up to +3.",
                  ],
                ],
                [
                  "Drink or Dare",
                  "Lose the round, face the sentence.",
                  [
                    "Everyone who lost the round chooses Drink or Dare. Non-alcoholic is welcome.",
                    "Then check the standings and keep playing to find a new word.",
                  ],
                ],
              ] as [string, string, string[]][]
            ).map(([title, summary, detail], i) => (
              <details className="guide-entry" key={title}>
                <summary>
                  <Type className="guide-no">{String(i + 1).padStart(2, "0")}</Type>
                  <span>
                    <strong>{title}</strong>
                    <small>{summary}</small>
                  </span>
                  <Icon name="chevron" size={20} />
                </summary>
                <ul>
                  {detail.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
          <CardTextSwitch />
          <div className="round-settings-toggle guide-sound">
            <strong>Sound on this phone</strong>
            <button
              type="button"
              className="rule-switch"
              role="switch"
              aria-label="Sound"
              aria-checked={sound}
              onClick={() => setSound(!sound)}
            />
          </div>
          {footer(
            <>
              {exportLogsButton()}
              <Button kind="outline" onClick={() => nav(returnPage, -1)}>Close</Button>
            </>,
          )}
        </>
      );
    if (page === "home" || (!view && !page))
      return <Home host={() => nav("create")} join={() => nav("scan")} help={help} />;
    if (page === "create")
      return (
        <>
          <Header back={() => nav("home")} />
          <div className="v2-steps"><b>1 Party</b> · 2 Connect</div>
          <h1>Make it your party</h1>
          <p className="muted">You’ll host from this phone.</p>
          <img className="v2-host" src="/art/v2/moustache-seat.webp" alt=""/>
          <form
            className="fill-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || !partyName.trim()) return;
              nav("host_setup");
            }}
          >
            <div className="case-form">
            <Stamp>New case</Stamp>
            <Type>Case intake · Host</Type>
            <label>
              <Type>Your name</Type>
              <input
                autoComplete="nickname"
                required
                maxLength={28}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex"
              />
            </label>
            <label>
              <Type>Party name</Type>
              <input
                required
                maxLength={28}
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="setting-row inline-setting"
              aria-expanded={editWifi}
              onClick={() => setEditWifi((v) => !v)}
            >
              <Icon name="wifi" />
              <div>
                <Type>Network</Type>
                <strong>
                  {status?.wifi
                    ? wifi || "Wi-Fi connected"
                    : "Connect to Wi-Fi"}
                </strong>
                <span className={status?.wifi ? "lime" : "terra"}>
                  {status?.wifi ? "Connected" : "Connection needed"}
                </span>
              </div>
              <Icon name="chevron" size={19} />
            </button>
            <ExpandSection open={editWifi}>
              <label className="wifi-label">
                Wi-Fi name shown to guests
                <input
                  maxLength={28}
                  required
                  value={wifi}
                  onChange={(e) => setWifi(e.target.value)}
                  placeholder="Home Wi-Fi"
                />
                <small>This label helps your friends find the router.</small>
                {native && (
                  <button
                    type="button"
                    className="inline-link"
                    onClick={() =>
                      execute(async () => {
                        await device("wifiSettings");
                      })
                    }
                  >
                    Open Wi-Fi settings
                  </button>
                )}
              </label>
            </ExpandSection>
            </div>
            {footer(
              <Button
                type="submit"
                disabled={
                  !name.trim() ||
                  !partyName.trim() ||
                  !wifi.trim() ||
                  !status?.wifi
                }
              >
                Continue
              </Button>,
            )}
          </form>
        </>
      );
    if (page === "host_setup")
      return (
        <>
          <Header back={() => nav("create")} />
          <div className="v2-steps">1 Party · <b>2 Connect</b></div>
          <h1>
            Keep the party
            <br />
            connected
          </h1>
          <img className="setup-art" alt="" src="/art/v2/moustache-seat.webp"/>
          <p className="setup-copy">
            Allow background usage so your party stays connected.
          </p>
          <div className="setting-row">
            <Icon name="settings" size={29} />
            <div>
              <strong>Battery usage</strong>
              <span className={status?.battery_unrestricted ? "lime" : "terra"}>
                {status?.battery_unrestricted ? "Unrestricted" : "Setup needed"}
              </span>
            </div>
          </div>
          {background && (
            <p className="muted">
              Keep the hosting notification active during your party.
            </p>
          )}
          {footer(
            <>
              {native && status?.platform === "android" ? (
                <>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      execute(async () => {
                        if (!status.battery_unrestricted && !background) {
                          await device("batterySettings");
                          setBackground(true);
                        } else {
                          await create(true);
                        }
                      })
                    }
                  >
                    {status.battery_unrestricted || background
                      ? "Host in background"
                      : "Open battery settings"}
                  </Button>
                  <Button
                    kind="text"
                    disabled={busy}
                    onClick={() => execute(() => create(false))}
                  >
                    Keep app open instead
                  </Button>
                </>
              ) : (
                <>
                  <p className="muted compact">
                    Keep this app open while hosting on this device.
                  </p>
                  <Button
                    disabled={busy}
                    onClick={() => execute(() => create(false))}
                  >
                    Create party
                  </Button>
                </>
              )}
            </>,
          )}
        </>
      );
    if (page === "scan")
      return (
        <>
          <Header
            back={() => {
              stopScan();
              nav(view ? null : "home", -1);
            }}
          />
          <h1>Find your party</h1>
          <p className="muted">Scan the QR on your host’s phone.</p>
          <div className={`scan-area ${scanning ? "scanning" : ""}`}>
            <video ref={scanVideo} playsInline muted />
            <div className="scan-frame">
              <i />
              <i />
              <i />
              <i />
            </div>
            {!scanning && (
              <div className="scan-idle">
                <Icon name="qr" size={90} />
                <Type>Point at the host’s invitation</Type>
              </div>
            )}
          </div>
          {footer(
            <>
              <Button
                disabled={busy}
                onClick={() => (scanning ? stopScan() : scan())}
              >
                <Icon name={scanning ? "x" : "camera"} />
                {scanning ? "Cancel scan" : "Scan invitation"}
              </Button>
              <Button
                kind="text"
                onClick={() => {
                  stopScan();
                  nav("invitation");
                }}
              >
                Enter invitation instead
              </Button>
            </>,
          )}
        </>
      );
    if (page === "invitation")
      return (
        <>
          <Header back={() => nav("scan")} />
          <div className="v2-steps">1 Scan · <b>2 Wi-Fi</b> · 3 You</div>
          <h1>Your invitation</h1>
          <p className="muted">
            Ask the host to copy their invitation and share it with you.
          </p>
          <form
            className="fill-form"
            onSubmit={(e) => {
              e.preventDefault();
              execute(async () => readInvitation(invitation));
            }}
          >
            <label>
              Party invitation
              <textarea
                value={invitation}
                onChange={(e) => setInvitation(e.target.value)}
                maxLength={10000}
                placeholder="Paste the host’s party link or invitation"
                required
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            {footer(
              <Button type="submit" disabled={busy || !invitation.trim()}>
                Continue
              </Button>,
            )}
          </form>
        </>
      );
    if (page === "wifi") {
      let label = "the host’s Wi-Fi";
      try {
        label = parseInvitation(invitation).native.wifi;
      } catch {
        /* Backend validates before admission. */
      }
      return (
        <>
          <Header back={() => nav("scan")} />
          <div className="v2-steps">1 Scan · <b>2 Wi-Fi</b> · 3 You</div>
          <h1>
            Same room.
            <br />
            Same Wi-Fi.
          </h1>
          <p className="muted">Connect to the host’s router before joining.</p>
          <img className="setup-art" alt="" src="/art/v2/kit-seal.webp"/>
          <div className="setting-row">
            <Icon name="wifi" size={30} />
            <div>
              <strong>{label}</strong>
              <span className={details ? "lime" : "terra"}>
                {details ? "Host reachable" : "Connection needed"}
              </span>
            </div>
          </div>
          <p className="muted compact">
            Internet isn’t required. Everyone needs the same local Wi-Fi.
          </p>
          {footer(
            <>
              {native && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    execute(async () => {
                      await device("wifiSettings");
                    })
                  }
                >
                  Open Wi-Fi settings
                </Button>
              )}
              <Button
                kind={details ? "primary" : native ? "outline" : "primary"}
                disabled={busy}
                onClick={() =>
                  execute(async () => {
                    if (details) {
                      nav("identity");
                      return;
                    }
                    const d = await api<{
                      name: string;
                      host_name: string;
                      wifi: string;
                    }>("inspect", { invitation });
                    setDetails(d);
                    setNotice("Host reachable on this connection.");
                  })
                }
              >
                {details
                  ? "Join party"
                  : busy
                    ? "Checking…"
                    : "Check connection"}
              </Button>
            </>,
          )}
        </>
      );
    }
    if (page === "identity")
      return (
        <>
          <Header back={() => nav(webGuest ? "web_join" : "wifi")} />
          {!webGuest && <div className="v2-steps">1 Scan · 2 Wi-Fi · <b>3 You</b></div>}
          <div className="reach-status">
            <span className="success-disc">
              <Icon name="check" />
            </span>
            <div>
              <strong>Host reachable</strong>
              <p className="muted">
                {details?.name} · Host: {details?.host_name}
              </p>
            </div>
          </div>
          <h1>Pick your look</h1>
            <LookPicker selected={selectedLook} choose={setLook}/>
          <form
            className="fill-form"
            onSubmit={(e) => {
              e.preventDefault();
              execute(async () => {
                const player = name.trim();
                try {
                  const s = await api<SessionData>("join", { invitation, player });
                  preferences.setItem("imposter.name", player);
                  // Joining succeeded. A race for a look must never trigger a second join.
                  if (selectedLook && s.view.phase === "lobby" && !s.view.players.some(p => !p.left && p.look === selectedLook)) {
                    try {
                      s.view = await api<View>("action", {
                        session_id: s.session_id,
                        action: {id: requestId(), round_id: s.view.round_id, kind: "look", value: selectedLook},
                      });
                    } catch {
                      setNotice("You have a seat. Pick a free look at the table.");
                    }
                  }
                  adopt(s);
                } catch (error) {
                  if (
                    !webGuest ||
                    !(error instanceof ApiError) ||
                    error.code !== "reconnect_required"
                  )
                    throw error;
                  nav("recover");
                  await requestReconnect(player);
                }
              });
            }}
          >
            <label className="booking-name">
              <Type>Your name</Type>
              <input
                required
                maxLength={28}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Sam"
                autoComplete="nickname"
              />
            </label>
            {footer(
              <Button type="submit" disabled={busy || !name.trim()}>
                Join party
              </Button>,
            )}
          </form>
        </>
      );
    if (page === "topics" && view)
      return (
        <>
          <Header
            back={() => nav(null)}
            right={
              <button
                className="icon-button"
                aria-label={
                  showTopicSearch ? "Close topic search" : "Search topics"
                }
                onClick={() => {
                  setShowTopicSearch((v) => !v);
                  setTopicSearch("");
                }}
              >
                <Icon name={showTopicSearch ? "x" : "search"} size={21} />
              </button>
            }
          />
          <h1>Available topics</h1>
          <p className="muted">
            Choose which topics everyone can vote for. Opt-in packs are clearly
            marked.
          </p>
          <ExpandSection open={showTopicSearch}>
            <input
              className="search-input"
              aria-label="Search topics"
              placeholder="Find a topic…"
              value={topicSearch}
              onChange={(e) => setTopicSearch(e.target.value)}
            />
          </ExpandSection>
          <div className="topic-scroll">
            <div className="topic-grid">
              {view.catalog
                .slice()
                .sort((a, b) => {
                  const featured = [
                    "everyday",
                    "food",
                    "animals",
                    "memory",
                    "health",
                    "dating",
                  ];
                  const order = (id: string) => {
                    const i = featured.indexOf(id);
                    return i === -1 ? 6 : i;
                  };
                  return order(a.id) - order(b.id);
                })
                .filter((t) =>
                  t.name.toLowerCase().includes(topicSearch.toLowerCase()),
                )
                .map((t) => (
                  <motion.button
                    whileTap={reduced ? undefined : { scale: 0.975 }}
                    transition={MOTION.press}
                    className={`topic-tile ${selectedTopics.includes(t.id) ? "selected" : ""}`}
                    key={t.id}
                    onClick={() =>
                      setSelectedTopics((old) =>
                        old.includes(t.id)
                          ? old.filter((id) => id !== t.id)
                          : [...old, t.id],
                      )
                    }
                    aria-pressed={selectedTopics.includes(t.id)}
                  >
                    {t.opt_in && <small className="opt-in">Opt-in</small>}
                    {selectedTopics.includes(t.id) && (
                      <span className="topic-check">
                        <SelectionCheck>
                          <CheckStroke size={16} />
                        </SelectionCheck>
                      </span>
                    )}
                    <TopicEmblem id={t.id} />
                    <strong>{t.name}</strong>
                  </motion.button>
                ))}
            </div>
          </div>
          <div className="sticky-actions">
            <p className="muted center">
              {selectedTopics.length} topic
              {selectedTopics.length === 1 ? "" : "s"} selected
            </p>
            <Button
              disabled={busy || !selectedTopics.length}
              onClick={() =>
                execute(async () => {
                  await act("topics", selectedTopics);
                  nav(null);
                })
              }
            >
              Save topics
            </Button>
          </div>
        </>
      );
    if (!view) return null;
    if (disconnected) return reconnect();
    if (!reviewingCard && V2_PHASES.has(view.phase)) {
      const ctx: V2Ctx = {
        view,
        players: activePlayers,
        me,
        busy,
        send,
        name: playerName,
        who,
        roomSeen: roomSeen === view.round_id,
        seeRoom: () => setRoomSeen(view.round_id),
        report: () => { setReportTargets([]); setReportOpen(true); },
        invite: () => setShowQr(true),
        paused: showPauseScreen,
        skipRound: askAbandon,
        closeSecret: () => setRevealed(false),
        recheck: () => { reviewRound.current = view.round_id; setRevealed(false); nav("secret"); },
        openHelp: help,
        askLeave,
        openHand: () => setHandOpen(true),
        editClue,
        board: playersList(true),
        kickoff: kickoffToggle,
        hostSettings: view.is_host ? (
          <div className="v2-settings">
            {view.phase === "lobby" && (
            <Button
              kind="outline"
              onClick={() => {
                setSelectedTopics(view.topics);
                nav("topics");
              }}
            >
              {view.deck_status?.reason ? "Enable more topics" : "Topics"}
            </Button>
            )}
            {view.phase === "lobby" && kickoffToggle}
            {view.phase === "lobby" && <PowerCardsSwitch view={view} send={send} busy={busy} />}
            {view.deck_status?.reason && <p className="muted center" role="status">{deckMessage}</p>}
            <Button kind="outline" onClick={openRoundSettings}>
              {canSkipRound ? "Round controls" : "Rules and word deck"}
            </Button>
            {qr && (
              <Button kind="outline" onClick={() => setShowQr(true)}>
                Show invitation
              </Button>
            )}
          </div>
        ) : null,
        connection: connectionStatus,
        confirmOpenVote,
        setConfirmOpenVote,
        ballot: {
          vote,
          setVote,
          bet,
          setBet: (stake) => {
            playSound("chip");
            setBet(stake);
          },
          accomplice: accomplicePick,
          setAccomplice: setAccomplicePick,
          decoy: decoyPick,
          setDecoy: setDecoyPick,
          card: ballotCard,
          setCard: setBallotCard,
          lock: (value) =>
            execute(async () => {
              await act("vote", value, view.round_id);
              playSound("seal");
            }),
        },
        outcome: (o, role) => ({
          headline: outcomeHeadline(o, role, baitDecoy(activePlayers.length)),
          stamp: OUTCOME_STAMP[o],
          good: goodOutcome(o),
        }),
        onPeek: setPeeking,
        removePlayer: confirmRemovePlayer,
        drawPending:
          !!view.cards?.active &&
          view.phase === "roles" &&
          !!view.cards.draw &&
          view.cards.mine.hand.some((h) => h.new) &&
          !view.cards.draw.ready.includes(view.my_id),
        role: {
          revealed,
          seen: roleSeen === view.round_id,
          reveal: () => {
            if (document.hidden) return;
            document.documentElement.removeAttribute("data-private-concealed");
            playSound("reveal");
            revealRound.current = view.round_id;
            setRevealed(true);
          },
          seeWord: () => setRoleSeen(view.round_id),
          hide: () =>
            void execute(async () => {
              setRevealed(false);
              if (!current.current?.paused) await act("role_ready");
            }),
        },
      };
      return <V2Game ctx={ctx} />;
    }
    if (reviewingCard)
      return (
        <>
          <Header
            notice={connectionStatus}
            back={() => nav(null, -1)}
            title={`Round ${view.round_id}${revealed ? ` · ${me?.name}` : ""}`}
            right={invitationButton}
          />
          {nonverbal && view.round_rule && (
            <RuleIndicator rule={view.round_rule} />
          )}
          <div className={`role-heading ${revealed ? "revealed" : ""}`}>
            {revealed && view.private_role?.role ? (
              <RoleBadge role={view.private_role.role} />
            ) : revealed && view.private_role?.imposter && (
              <span className="role-badge">IMPOSTER</span>
            )}
            <h1 className={`role-title ${revealed && view.private_role?.role ? "cast-title" : ""}`}>
              {revealed
                ? view.private_role?.role
                  ? CAST[view.private_role.role].title
                  : view.private_role?.imposter
                    ? "You are the imposter"
                    : "You are a civilian"
                : "For your eyes only."}
            </h1>
          </div>
          <motion.div
            className={`role-flip ${view.private_role?.imposter ? "is-imposter" : ""}`}
            // After the role screen the card still flips in, rather than appearing turned.
            initial={view.private_role?.role ? { rotateY: 0 } : false}
            animate={{ rotateY: revealed ? 180 : 0 }}
            transition={{
              duration: reduced ? 0 : MOTION.roleReveal,
              ease: MOTION.easeOut,
            }}
          >
            <div className="role-front">
              <CardBacks count={1} />
              <Stamp className="role-front-stamp">Top secret</Stamp>
            </div>
            <div className="role-back" aria-hidden={!revealed}>
              {revealed && view.private_role && (
                <Stamp className="role-back-stamp">
                  {view.private_role.imposter ? "Forged" : "Eyes only"}
                </Stamp>
              )}
              {revealed && view.private_role && (
                !view.private_role.imposter && view.private_role.definition ? (
                  <RoleMeaning
                    key={view.round_id}
                    word={view.private_role.clue}
                    definition={view.private_role.definition}
                    label={view.private_role.role === "decoy" && !baitDecoy(activePlayers.length) ? "Your decoy word" : undefined}
                  />
                ) : (
                  <RoleClue
                    clue={view.private_role.clue}
                    imposter={view.private_role.imposter}
                  />
                )
              )}
            </div>
          </motion.div>
          {revealed && view.private_role?.role && (
            <RoleIntel
              role={view.private_role.role}
              name={playerName}
              players={activePlayers.length}
              imposterId={view.private_role.imposter_id ?? undefined}
              clearedId={view.private_role.cleared_id ?? undefined}
            />
          )}
          <p className="muted center role-reminder">
            {revealed && view.private_role?.role
              ? castCopy(view.private_role.role, activePlayers.length).reminder
              : revealed
              ? view.private_role?.imposter
                ? "Blend in. Keep them guessing."
                : "Give a clue. Don’t say the word."
              : "Keep your screen private."}
          </p>
          {footer(
            <Button
              disabled={busy}
              onClick={() => {
                if (!revealed) {
                  if (!document.hidden) {
                    document.documentElement.removeAttribute(
                      "data-private-concealed",
                    );
                    revealRound.current = view.round_id;
                    setRevealed(true);
                  }
                } else nav(null, -1);
              }}
            >
              {revealed ? "Hide & return" : "Reveal my role"}
            </Button>,
          )}
        </>
      );
    if (view.phase === "session_complete" || view.phase === "ended")
      return <Finale view={view} story={() => nav("story")} busy={busy} logs={exportLogsButton()}
        restart={() => send("new_session")} leave={view.phase === "ended" ? () => void execute(close) : askLeave}/>;
    return null;
  }
  // A drawer still on their card keeps the draw screen's identity when the
  // round moves on to roles, so their card doesn't replay its landing.
  const stillDrawing =
    view?.phase === "roles" &&
    !!view.cards?.active &&
    !!view.cards.draw &&
    view.cards.mine.hand.some((h) => h.new) &&
    !view.cards.draw.ready.includes(view.my_id);
  const screenKey = stillDrawing
    ? "draw--"
    : booting
    ? "boot"
    : page ||
      (!view
        ? "home"
        : disconnected
          ? "reconnect"
          : showPauseScreen
            ? "paused"
            : `${view.phase}-${view.phase === "punishment" ? `${view.punishment?.turn}-${view.punishment?.choice}` : ""}-${view.phase === "reporting" ? view.reporting?.my_reports !== null : view.phase === "voting" ? !!view.my_vote : ""}`);
  const motionKind: ScreenMotion = page
    ? "page"
    : view?.phase === "punishment"
      ? "turn"
          : "phase";
  return (
    <div className={`app-shell illustrated-shell ${scanning ? "is-scanning" : ""}`}>
      {/* The boot screen sits outside the transition. Leaving it through an
          exit animation made the first real screen wait for a painted frame,
          so a tab reloaded in the background (e.g. after the host restarted)
          stayed on "Finding your party…" though the party had loaded. */}
      {booting && !stillDrawing ? (
        <main className="screen screen-home">{screen()}</main>
      ) : (
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <ScreenTransition
          key={screenKey}
          className={`screen screen-${reviewingCard ? "roles" : disconnected && !page ? "reconnecting" : page || view?.phase || "home"}`}
          direction={direction}
          kind={motionKind}
        >
          {screen()}
        </ScreenTransition>
      </AnimatePresence>
      )}
      {view?.cards?.active && !page && <Announcements view={view} who={who} />}
      <AnimatePresence>
        {error && (
          <motion.div
            className="error-banner"
            role="alert"
            initial={{ y: -16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Icon name="info" />
            <span>{error}</span>
            <button
              className="icon-button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              <Icon name="x" size={19} />
            </button>
          </motion.div>
        )}
        {notice && (
          <motion.div
            className="toast"
            role="status"
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Icon name="check" size={20} />
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
      {showBusy && (
        <div className="busy-indicator" role="status" aria-label="Working">
          <span className="spinner" />
        </div>
      )}
      <AnimatePresence>
        {handOpen && view?.cards && (
          <HandSheet key="hand" view={view} send={send} busy={busy} who={who} onClose={() => setHandOpen(false)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showRoundSettings && view?.is_host && view.phase !== "ended" && (
          <MotionSheet
            key="round-settings"
            labelledBy="round-settings-title"
            className="round-settings"
            busy={busy}
            onDismiss={() => setShowRoundSettings(false)}
          >
            <button
              className="sheet-close icon-button"
              aria-label="Close session settings"
              disabled={busy}
              onClick={() => setShowRoundSettings(false)}
            >
              <Icon name="x" />
            </button>
            <h2 id="round-settings-title">{canSkipRound ? "Round settings" : "Session settings"}</h2>
            {canSkipRound && (
              <div className="round-menu-actions">
                {view.phase === "discussion" && !view.paused && (
                  <Button kind="text" disabled={busy} onClick={() => execute(async () => { await act("pause"); setShowRoundSettings(false); })}>Pause round</Button>
                )}
                <Button kind="outline" className="skip-round-menu" disabled={busy} onClick={askAbandon}>Skip round</Button>
                <p className="muted compact">Start a fresh round. Everyone keeps their points.</p>
              </div>
            )}
            <div className="round-settings-toggle">
              <strong>Random round rules</strong>
              <span className="muted" aria-hidden="true">
                {view.random_rules ? "On" : "Off"}
              </span>
              <button
                className="rule-switch"
                role="switch"
                aria-label="Random round rules"
                aria-checked={!!view.random_rules}
                disabled={busy}
                onClick={() => send("random_rules", !view.random_rules)}
              />
            </div>
            <p className="muted">
              {view.random_rules
                ? "A surprise rule before every topic vote."
                : "Upcoming rounds use Classic."}
            </p>
            <PowerCardsSwitch view={view} send={send} busy={busy} />
            {view.round_rule && view.rule_change_pending ? (
              <>
                <div className="round-settings-current">
                  <b>CURRENT ROUND</b>
                  <RuleArt rule={view.round_rule} />
                  <h3>{ROUND_RULES[view.round_rule].name}</h3>
                  <p>This round keeps its rule.</p>
                </div>
                <div className="round-settings-line">
                  <b>Round {view.round_id}</b>
                  <b>{ROUND_RULES[view.round_rule].name}</b>
                </div>
                <div className="round-settings-line">
                  <b>Next round</b>
                  <b className="lime">
                    {view.random_rules ? "Random rule" : "Classic"}
                  </b>
                </div>
                <p className="muted" role="status">
                  Random rules are {view.random_rules ? "on" : "off"} from next
                  round.
                </p>
                <p className="muted">Players, scores, and connections stay.</p>
              </>
            ) : (
              <>
                <h3 className="round-settings-draw-title">
                  {view.random_rules ? "In the draw" : "Available round rules"}
                </h3>
                <ul className="round-settings-rules">
                  {(Object.keys(ROUND_RULES) as Array<keyof typeof ROUND_RULES>).map(
                    (rule) => (
                      <li key={rule}>
                        <RuleArt rule={rule} />
                        <span>
                          <strong>{ROUND_RULES[rule].name}</strong>
                          <small>
                            {rule === "act_it"
                              ? "Silent actions. No sounds."
                              : rule === "sound_only"
                                ? "Make sounds. No words."
                                : ROUND_RULES[rule].short}
                          </small>
                        </span>
                      </li>
                    ),
                  )}
                </ul>
                <p className="muted">Topics match the drawn rule.</p>
                <p className="muted">Changes apply to the next rule draw.</p>
              </>
            )}
            {view.deck_status && (
              <details
                className="round-settings-deck"
                open={view.deck_status.reason ? true : undefined}
              >
                <summary>
                  <strong>Word deck</strong>
                  <span className="muted">
                    {view.deck_status.played} played
                  </span>
                </summary>
                {view.deck_status.reason && (
                  <p className="muted">{deckMessage}</p>
                )}
                <p className="muted">
                  Played words stay out across parties hosted on this device.
                </p>
                <Button
                  kind="outline"
                  disabled={busy || view.deck_status.played === 0}
                  onClick={() => {
                    setShowRoundSettings(false);
                    setConfirm({
                      title: "Start fresh word deck?",
                      body: "Older played words can return. Your players and scores carry over.",
                      label: "Start fresh word deck",
                      action: () =>
                        execute(async () => {
                          await act("fresh_word_deck");
                          setConfirm(null);
                        }),
                    });
                  }}
                >
                  Start fresh word deck
                </Button>
              </details>
            )}
            {error && (
              <p role="alert" className="terra">
                {error}
              </p>
            )}
            <Button disabled={busy} onClick={() => setShowRoundSettings(false)}>
              Done
            </Button>
            {view.random_rules && !view.rule_change_pending && (
              <p className="muted center compact">Your session keeps going.</p>
            )}
          </MotionSheet>
        )}
        {skipRule !== null && canSkipRound && view && (
          <MotionSheet key="skip-round" className="v2-walnut" labelledBy="skip-round-title" busy={busy} onDismiss={() => setSkipRule(null)}>
            <button className="sheet-close icon-button" aria-label="Cancel skip" disabled={busy} onClick={() => setSkipRule(null)}><Icon name="x" /></button>
            <h2 id="skip-round-title">Skip this round?</h2>
            <p className="muted">Everyone keeps their points.</p>
            <RandomRulesSwitch checked={skipRule} disabled={busy} toggle={() => setSkipRule(!skipRule)} />
            {!skipRule && <p className="muted compact">The replacement reveals Classic.</p>}
            {error && <p className="terra" role="alert">{error}</p>}
            <Button disabled={busy} onClick={() => execute(async () => {
              await act("skip_round", skipRule, view.round_id);
              setSkipRule(null);
            })}>Skip and start</Button>
            <Button kind="text" disabled={busy} onClick={() => setSkipRule(null)}>Cancel</Button>
          </MotionSheet>
        )}
        {reportOpen && view?.phase === "results" && view.reporting && (
          <MotionSheet key="report-round" className="complaint-sheet v2-report" labelledBy="report-round-title" busy={busy} onDismiss={() => setReportOpen(false)}>
            <button className="sheet-close icon-button" aria-label="Close report" disabled={busy} onClick={() => setReportOpen(false)}><Icon name="x" /></button>
            <h2 id="report-round-title">Report a rule violation</h2>
            <p className="muted">Select one or more players.</p>
            <p className="report-sheet-note">More than half the table must report the same player for them to lose a point after the next completed round.</p>
            <div className="report-sheet-list" role="group" aria-label="Players to report">
              {view.reporting.player_ids.filter((id) => id !== view.my_id).map((id) => {
                const checked = reportTargets.includes(id);
                return <button key={id} type="button" className="report-sheet-row" role="checkbox" aria-checked={checked} disabled={busy} onClick={() => setReportTargets((current) => checked ? current.filter((id2) => id2 !== id) : [...current, id])}>
                  <span className={`report-sheet-check ${checked ? "checked" : ""}`}>{checked && <Icon name="check" size={16} />}</span>
                  <img className="v2-portrait" alt={playerName(id)} src={"/art/v2/" + person(id)?.look + "-portrait.webp"}/>
                  <strong>{playerName(id)}</strong>
                  {checked && <Stamp slam className="reported-stamp">Reported</Stamp>}
                </button>;
              })}
            </div>
            {error && <p className="terra" role="alert">{error}</p>}
            <Button disabled={busy || !reportTargets.length} onClick={() => execute(async () => {
              await act("report", reportTargets, view.round_id);
              setReportOpen(false);
            })}>Submit report</Button>
          </MotionSheet>
        )}
        {clueEditor && (
          <MotionSheet
            key="clue-editor"
            labelledBy="clue-editor-title"
            className="clue-editor"
            busy={busy}
            onDismiss={() => {
              if (!busy) setClueEditor(null);
            }}
          >
            <button
              className="sheet-close icon-button"
              aria-label="Close clue editor"
              disabled={busy}
              onClick={() => setClueEditor(null)}
            >
              <Icon name="x" />
            </button>
            <h2 id="clue-editor-title">Your clue · Turn {clueEditor.turn}</h2>
            <p className="muted">A word or short phrase you said aloud.</p>
            {(view?.clues || [])
              .filter(
                (c) => c.player_id === view?.my_id && c.turn < clueEditor.turn,
              )
              .map((c) => (
                <p key={c.turn} className="compact">
                  Turn {c.turn}: {c.text}
                </p>
              ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void execute(async () => {
                  await act(
                    "clue",
                    { turn: clueEditor.turn, text: clueEditor.text },
                    clueEditor.round,
                  );
                  setClueEditor(null);
                });
              }}
            >
              <label className="sr-only" htmlFor="clue-text">
                Your clue
              </label>
              <input
                id="clue-text"
                autoComplete="off"
                maxLength={120}
                value={clueEditor.text}
                onChange={(e) =>
                  setClueEditor({ ...clueEditor, text: e.target.value })
                }
                placeholder="A word or short phrase"
                disabled={busy}
              />
              <p className="muted compact">
                {[...clueEditor.text.trim()].length > 60
                  ? "Keep your clue to 60 characters."
                  : "Visible to everyone this round."}
              </p>
              <Button
                type="submit"
                disabled={
                  busy ||
                  !!view?.paused ||
                  !clueEditor.text.trim() ||
                  [...clueEditor.text.trim()].length > 60
                }
              >
                Save clue
              </Button>
            </form>
            {clueEditor.existing && (
              <Button
                kind="text"
                disabled={busy || !!view?.paused}
                onClick={() =>
                  execute(async () => {
                    await act(
                      "clue",
                      { turn: clueEditor.turn, text: "" },
                      clueEditor.round,
                    );
                    setClueEditor(null);
                  })
                }
              >
                Remove this clue
              </Button>
            )}
          </MotionSheet>
        )}
        {reconnectRequest && (
          <MotionSheet
            key="recovery-approval"
            labelledBy="recovery-title"
            busy={busy}
            onDismiss={() => {
              if (!busy) send("reject_reconnect", reconnectRequest.id);
            }}
          >
            <h2 id="recovery-title">Reconnect {reconnectRequest.name}?</h2>
            <p className="muted">
              Confirm this player is with you and their screen shows this code
              before approving. Approving signs out their old browser tab.
            </p>
            <strong className="recovery-code">{reconnectRequest.code}</strong>
            <Button
              disabled={busy}
              onClick={() => send("approve_reconnect", reconnectRequest.id)}
            >
              Approve reconnect
            </Button>
            <Button
              kind="text"
              disabled={busy}
              onClick={() => send("reject_reconnect", reconnectRequest.id)}
            >
              Decline reconnect
            </Button>
          </MotionSheet>
        )}
        {showQr && (
          <MotionSheet
            key="invitation"
            labelledBy="invitation-title"
            className="qr-sheet"
            busy={busy}
            onDismiss={() => setShowQr(false)}
          >
            <button
              className="sheet-close icon-button"
              onClick={() => setShowQr(false)}
              aria-label="Close invitation"
            >
              <Icon name="x" />
            </button>
            <h2 id="invitation-title">Bring everyone together</h2>
            <p className="muted">Connect to {view?.wifi} first, then scan.</p>
            {qr && (
              <img
                src={qr}
                alt="Scan with your phone’s Camera for browser play, or inside Imposter for app play"
              />
            )}
            <p className="compact muted qr-guidance">
              Use your phone’s Camera to play in your default browser. Have
              Imposter? Use Join party → Scan invitation in the app. Returning?
              Scan again to restore your player. If your saved place is missing,
              choose Reconnect my player.
            </p>
            <input
              className="invitation-link"
              aria-label="Party link"
              readOnly
              value={hostInvitation}
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button
              kind="outline"
              onClick={() =>
                execute(async () => {
                  let copied = false;
                  try {
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(hostInvitation);
                      copied = true;
                    }
                  } catch {
                    /* A selected text field remains available if clipboard access is denied. */
                  }
                  if (!copied) {
                    const field =
                      document.querySelector<HTMLInputElement>(
                        ".invitation-link",
                      );
                    field?.focus();
                    field?.select();
                    copied = document.execCommand("copy");
                  }
                  setNotice(
                    copied
                      ? "Invitation copied"
                      : "Press and hold the selected link to copy it.",
                  );
                })
              }
            >
              <Icon name="copy" size={20} />
              Copy invitation
            </Button>
          </MotionSheet>
        )}
        {confirm && (
          <MotionSheet
            key="confirmation"
            labelledBy="confirm-title"
            busy={busy}
            onDismiss={() => setConfirm(null)}
          >
            <h2 id="confirm-title">{confirm.title}</h2>
            <p className="muted">{confirm.body}</p>
            <Button kind="danger" disabled={busy} onClick={confirm.action}>
              {confirm.label}
            </Button>
            <Button
              kind="text"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              Keep playing
            </Button>
          </MotionSheet>
        )}
      </AnimatePresence>
    </div>
  );
}
