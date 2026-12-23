// The 2.0 HUD kit (design/v2-3d-v1/BUILD-SPEC.md §3). Every piece draws
// with CSS alone and picks up its art from public/art/v2 once it has shipped.
import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
// Latin only: the full files also carry Hebrew, which Vite inlines as data:
// fonts that the host's font-src refuses.
import "@fontsource/fredoka/latin-600.css";
import "@fontsource/fredoka/latin-700.css";
import "@fontsource/fredoka/latin-ext-600.css";
import "@fontsource/fredoka/latin-ext-700.css";
import "./v2.css";
import "./results.css";
import { MOTION, usePageVisible } from "../motion";
import { artUrl, useManifest } from "./art";

/** The 2.0 root: colour tokens, fonts, and loops paused while hidden. */
export function V2Root({ children, className = "" }: { children: ReactNode; className?: string }) {
  const visible = usePageVisible();
  return (
    <div className={`v2 ${className}`} data-hidden={visible ? undefined : ""}>
      {children}
    </div>
  );
}

/** A shipped piece of art, or the fallback until it ships. */
export function Art({
  name,
  alt = "",
  fallback = null,
  className,
  style,
}: {
  name: string;
  alt?: string;
  fallback?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const manifest = useManifest();
  const url = artUrl(name, manifest);
  if (!url) return <>{fallback}</>;
  const size = manifest?.files[`${name}.webp`];
  return (
    <img
      src={url}
      alt={alt}
      width={size?.w}
      height={size?.h}
      decoding="async"
      draggable={false}
      className={className}
      style={style}
    />
  );
}

const ICONS = {
  trophy: "M7 4h10v3a5 5 0 0 1-10 0V4Zm-3 1h3v2a3 3 0 0 1-3-3Zm16 0h-3v2a3 3 0 0 0 3-3ZM10 14h4v3h3v3H7v-3h3v-3Z",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm.1 14.3a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4ZM13 13v.6h-2v-1.2c0-1 .7-1.6 1.4-2.1.6-.4 1-.7 1-1.3 0-.7-.6-1.2-1.4-1.2-.9 0-1.5.5-1.6 1.3H8.4C8.6 7.3 10 6 12.1 6 14.2 6 15.6 7.2 15.6 9c0 1.3-.9 2-1.6 2.5-.6.4-1 .7-1 1.5Z",
  gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.4 5-.1-3 2-1.6-2-3.4-2.4.9a8 8 0 0 0-2.6-1.5L14.9 2h-3.9l-.4 2.6A8 8 0 0 0 8 6.1l-2.4-.9-2 3.4 2 1.6a8 8 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a8 8 0 0 0 2.6 1.5l.4 2.6h3.9l.4-2.6a8 8 0 0 0 2.6-1.5l2.4.9 2-3.4-1.9-1.7Z",
  pause: "M7 5h3.5v14H7V5Zm6.5 0H17v14h-3.5V5Z",
  eye: "M12 6C6.5 6 3 12 3 12s3.5 6 9 6 9-6 9-6-3.5-6-9-6Zm0 9.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Zm0-5.2a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Z",
  close: "M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z",
} as const;
export type IconName = keyof typeof ICONS;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function RingButton({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" className="v2-ring" aria-label={label} title={label} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}

/** One top bar everywhere: place on the left; Standings, Help, host tools, the seal. */
export function TopBar({
  label,
  onStandings,
  onHelp,
  onGear,
  onPause,
  seal,
}: {
  label: ReactNode;
  onStandings?: () => void;
  onHelp: () => void;
  onGear?: () => void;
  onPause?: () => void;
  seal?: ReactNode;
}) {
  return (
    <header className="v2-topbar">
      <div className="v2-topbar-label">{label}</div>
      {onStandings && <RingButton icon="trophy" label="Standings" onClick={onStandings} />}
      <RingButton icon="help" label="How to play" onClick={onHelp} />
      {onGear && <RingButton icon="gear" label="Settings" onClick={onGear} />}
      {onPause && <RingButton icon="pause" label="Pause" onClick={onPause} />}
      {seal}
    </header>
  );
}

/** Hold to peek at your role, let go to hide it. Space or Enter works the same. */
export function RoleSeal({ onPeek, teach = false }: { onPeek: (peeking: boolean) => void; teach?: boolean }) {
  const held = useRef(false);
  // The latest callback, so a re-render while held never cancels the peek.
  const callback = useRef(onPeek);
  callback.current = onPeek;
  const set = (on: boolean) => {
    if (held.current === on || (on && document.hidden)) return;
    if (on) document.documentElement.removeAttribute("data-private-concealed");
    held.current = on;
    callback.current(on);
  };
  useEffect(() => {
    const hide = () => set(false);
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  useEffect(
    () => () => {
      // Unmounting while held (a phase change) hides the role.
      if (held.current) callback.current(false);
    },
    [],
  );
  return (
    <button
      type="button"
      className={`v2-seal${teach ? " teach" : ""}`}
      aria-label="Hold to see your role"
      onPointerDown={(e) => {
        set(true);
        try {
          // Keeps the peek while the finger slides off the seal.
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* No capture for this pointer: letting go still hides it. */
        }
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          set(true);
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") set(false);
      }}
      onBlur={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Art name="kit-seal" fallback={<Icon name="eye" />} />
    </button>
  );
}

export function Headline({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="v2-headline">
      <h1>{children}</h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}

export function GameButton({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" }) {
  return <button type="button" {...props} className={`v2-button ${variant} ${className}`} />;
}

/** At most two buttons, stacked in the thumb zone above the tray. */
export function Actions({ children, tray = false }: { children: ReactNode; tray?: boolean }) {
  return <div className={`v2-actions${tray ? " with-tray" : ""}`}>{children}</div>;
}

export function NameTag({
  name,
  sub,
  ring,
  order,
}: {
  name: string;
  sub?: ReactNode;
  ring?: "lime" | "red" | "grey";
  order?: number;
}) {
  return (
    <span className={`v2-tag${ring ? ` ring-${ring}` : ""}`}>
      {order !== undefined && <span className="v2-order">{order}</span>}
      <span>
        <b>{name}</b>
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}

export function Plaque({ children }: { children: ReactNode }) {
  return <span className="v2-plaque">{children}</span>;
}

export function KraftSlip({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <span className="v2-slip" style={style}>
      {children}
    </span>
  );
}

export function Clipping({ children }: { children: ReactNode }) {
  return <div className="v2-clipping">{children}</div>;
}

export function Stamp({ children, tone = "red" }: { children: ReactNode; tone?: "red" | "brass" }) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      className={`v2-stamp ${tone}`}
      initial={reduced ? false : { scale: 1.35, opacity: 0, rotate: -8 }}
      animate={{ scale: 1, opacity: 0.88, rotate: [-8, -6, -8] }}
      transition={{ duration: MOTION.stampSlam, ease: MOTION.easeOut }}
    >
      {children}
    </motion.span>
  );
}

/** Bet chips 0–3; chips above your cap are disabled. */
export function BetChips({
  value,
  max,
  onChange,
  disabled = false,
}: {
  value: number;
  max: number;
  onChange: (stake: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="v2-chips" role="radiogroup" aria-label="Bet">
      {[0, 1, 2, 3].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-pressed={value === n}
          className="v2-chip"
          disabled={disabled || n > max}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

/** Your cards: a strip at the bottom edge that slides up to 60% of the screen. */
export function CardsTray({
  open,
  onOpenChange,
  peek,
  count,
  nudge = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peek?: ReactNode;
  /** Cards held, shown on the tab. */
  count?: number;
  /** A card can be played now: the tab glows and says so. */
  nudge?: boolean;
  children: ReactNode;
}) {
  const start = useRef<number | null>(null);
  return (
    <section
      className={`v2-tray${open ? " open" : ""}`}
      aria-label="Your cards"
      onPointerDown={(e) => {
        start.current = e.clientY;
      }}
      onPointerUp={(e) => {
        if (start.current === null) return;
        const moved = e.clientY - start.current;
        start.current = null;
        if (moved < -40) onOpenChange(true);
        if (moved > 40) onOpenChange(false);
      }}
    >
      <button type="button" className={`v2-tray-tab${nudge ? " nudge" : ""}`} aria-expanded={open} onClick={() => onOpenChange(!open)}
        aria-label={nudge ? "Your cards. You can play a card now" : undefined}>
        {nudge && <span className="v2-tray-dot" aria-hidden="true" />}
        {nudge ? "Play a card" : "Your cards"}{count ? <span className="v2-tray-count">{count}</span> : null}
      </button>
      <div className="v2-tray-peek" aria-hidden={open}>
        {peek}
      </div>
      <div className="v2-tray-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>(".v2-overlay");
    const controls = () => Array.from(dialog?.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),summary,a[href]") ?? []);
    controls()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const list = controls();
      const first = list[0], last = list[list.length - 1];
      if (document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [open]);
}

function Backdrop({ onClose }: { onClose: () => void }) {
  // A pre-blurred room behind every drawer: never a live blur.
  return (
    <motion.div
      className="v2-overlay-back"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <Art name="room-back-blur" />
    </motion.div>
  );
}

function PanelHead({ title, onClose }: { title: ReactNode; onClose: () => void }) {
  return (
    <div className="v2-panel-head">
      <h2>{title}</h2>
      <RingButton icon="close" label="Close" onClick={onClose} />
    </div>
  );
}

/** Standings and Settings come in from the right, Players from the left. */
export function Drawer({
  open,
  side = "right",
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  side?: "left" | "right";
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const reduced = useReducedMotion();
  useEscape(open, onClose);
  const away = side === "right" ? "100%" : "-100%";
  return (
    <AnimatePresence>
      {open && (
        <div className="v2-overlay" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
          <Backdrop onClose={onClose} />
          <div className="v2-drawer-lane"><motion.aside
            className={`v2-drawer ${side}`}
            initial={reduced ? false : { x: away }}
            animate={{ x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: away }}
            transition={reduced ? { duration: 0 } : MOTION.sheet}
          >
            <PanelHead title={title} onClose={onClose} />
            <div className="v2-panel-body">{children}</div>
            {footer}
          </motion.aside></div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Help, Reports and Invite come up from the bottom. */
export function Sheet({
  open,
  title,
  onClose,
  children,
  paper = false,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  paper?: boolean;
}) {
  const reduced = useReducedMotion();
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <div className="v2-overlay" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
          <Backdrop onClose={onClose} />
          <motion.section
            className={`v2-sheet${paper ? " v2-paper" : ""}`}
            initial={reduced ? false : { y: "100%" }}
            animate={{ y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "100%" }}
            transition={reduced ? { duration: 0 } : MOTION.sheet}
            drag={reduced ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 85 || info.velocity.y > 600) onClose();
            }}
          >
            <div className="v2-handle" />
            <PanelHead title={title} onClose={onClose} />
            <div className="v2-panel-body">{children}</div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}

/** A big moment over the Table: rule reveal, your role, the verdict, the winner. */
export function Takeover({ show, children, label }: { show: boolean; children: ReactNode; label: string }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="v2-takeover"
          role="dialog"
          aria-label={label}
          initial={reduced ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1, transition: { duration: MOTION.takeoverIn, ease: MOTION.easeOut } }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: MOTION.takeoverOut, ease: MOTION.easeIn } }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
