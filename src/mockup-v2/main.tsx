// Dev-only mockup of the 2.0 look (mockup-v2.html): the noir case-file app
// with 3D-rendered characters and cheap depth (layers, tilt, breathing,
// glow). Plain DOM + CSS + motion; no WebGL. Fake data, no server.
import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import "@fontsource-variable/dm-sans";
import "@fontsource/anton/400.css";
import "@fontsource/special-elite/400.css";
import "./style.css";

type Screen = "home" | "pick" | "lobby" | "role" | "talk" | "vote" | "verdict" | "standings";
const SCREENS: { id: Screen; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "pick", label: "Pick" },
  { id: "lobby", label: "Lobby" },
  { id: "role", label: "Role" },
  { id: "talk", label: "Talk" },
  { id: "vote", label: "Vote" },
  { id: "verdict", label: "Verdict" },
  { id: "standings", label: "Standings" },
];

const ART = "/design/v2-3d-v1/art";
const seatImg = (id: string) => `${ART}/${id}-seat.png`;
const face = (id: string) => `${ART}/${id}-portrait.png`;

type P = { name: string; look: string; pts: number; ready?: boolean; clue?: string; you?: boolean };
// Seat order around the table, clockwise from the top. You sit at the bottom.
const TABLE: P[] = [
  { name: "Astra", look: "cravat", pts: 12, ready: true, clue: "Quiet wings" },
  { name: "Rafa", look: "beret", pts: 7, ready: true },
  { name: "Jo", look: "glasses", pts: 4, ready: false },
  { name: "You", look: "monocle", pts: 8, ready: true, you: true },
  { name: "Mia", look: "brooch", pts: 9, ready: true, clue: "After dark" },
  { name: "Ben", look: "moustache", pts: 6, ready: true, clue: "Fog horn" },
];
const LOOKS = ["monocle", "beret", "brooch", "moustache", "glasses", "cravat"];
const SPEAKER = 1; // Rafa is giving a clue
const CAUGHT = 1; // ...and was the Imposter

// ---------------------------------------------------------------- depth helpers

/** Tilt-to-parallax: pointer on desktop, the gyro on phones. -1..1 springs. */
function useTilt() {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 60, damping: 18 });
  const sy = useSpring(y, { stiffness: 60, damping: 18 });
  useEffect(() => {
    const move = (e: PointerEvent) => {
      x.set((e.clientX / innerWidth) * 2 - 1);
      y.set((e.clientY / innerHeight) * 2 - 1);
    };
    const gyro = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      x.set(Math.max(-1, Math.min(1, e.gamma / 25)));
      y.set(Math.max(-1, Math.min(1, (e.beta - 45) / 25)));
    };
    addEventListener("pointermove", move);
    addEventListener("deviceorientation", gyro);
    return () => {
      removeEventListener("pointermove", move);
      removeEventListener("deviceorientation", gyro);
    };
  }, [x, y]);
  return { x: sx, y: sy };
}

/** A layer that drifts with the tilt; deeper layers move less. */
function Layer({ depth, className, children }: { depth: number; className?: string; children?: React.ReactNode }) {
  const t = useTilt();
  const tx = useTransform(t.x, (v) => v * depth * 14);
  const ty = useTransform(t.y, (v) => v * depth * 9);
  return (
    <motion.div className={className} style={{ x: tx, y: ty }}>
      {children}
    </motion.div>
  );
}

/** A card you can tilt with your finger; a light sheen follows it. */
function TiltCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 180, damping: 16 });
  const sry = useSpring(ry, { stiffness: 180, damping: 16 });
  const shine = useTransform(sry, (v) => `${50 + v * 3}%`);
  return (
    <motion.div
      ref={ref}
      className={`m-tilt ${className}`}
      style={{ rotateX: srx, rotateY: sry, ["--shine" as string]: shine }}
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        ry.set(((e.clientX - r.left) / r.width - 0.5) * 22);
        rx.set(-((e.clientY - r.top) / r.height - 0.5) * 18);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
    >
      {children}
      <span className="m-sheen" />
    </motion.div>
  );
}

function Btn({ children, kind = "go", onClick, disabled }: { children: React.ReactNode; kind?: "go" | "ghost" | "gold"; onClick?: () => void; disabled?: boolean }) {
  return (
    <motion.button className={`m-btn ${kind}`} onClick={onClick} disabled={disabled} whileTap={{ y: 4, scale: 0.985 }} transition={{ type: "spring", stiffness: 700, damping: 30 }}>
      {children}
    </motion.button>
  );
}

function Stamp({ children, delay = 0.6 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.span
      className="m-stamp"
      initial={{ scale: 3, opacity: 0, rotate: -30 }}
      animate={{ scale: 1, opacity: 0.95, rotate: -8 }}
      transition={{ delay, duration: 0.24, ease: [0.55, 0, 1, 0.45] }}
    >
      {children}
    </motion.span>
  );
}

function Head({ kicker, title }: { kicker: string; title: React.ReactNode }) {
  return (
    <header className="m-head">
      <span className="m-kicker">{kicker}</span>
      <h1>{title}</h1>
    </header>
  );
}

/** A player's portrait in a brass ring, with a name plate. */
function Seat({ p, state, onClick, size = 76, delay = 0 }: { p: P; state?: "speak" | "pick" | "dim" | "ready" | "wait" | "caught"; onClick?: () => void; size?: number; delay?: number }) {
  return (
    <motion.button
      className={`m-seat ${state ?? ""} ${p.you ? "you" : ""}`}
      style={{ width: size }}
      onClick={onClick}
      initial={{ scale: 0.6, opacity: 0, y: 10 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ delay, type: "spring", stiffness: 380, damping: 22 }}
      whileTap={onClick ? { scale: 0.93 } : undefined}
    >
      <span className="m-ring" style={{ width: size, height: size }}>
        <img src={face(p.look)} alt="" />
        {state === "speak" && <svg className="m-timer" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" /></svg>}
        {(state === "ready" || state === "pick") && <span className="m-check">✓</span>}
      </span>
      <span className="m-plate">
        <b>{p.name}</b>
        <span>{p.pts} pts</span>
      </span>
    </motion.button>
  );
}

// Seat positions around the oval, in % of the table box.
const SPOTS = [
  { x: 50, y: 4 },
  { x: 91, y: 27 },
  { x: 91, y: 66 },
  { x: 50, y: 92 },
  { x: 9, y: 66 },
  { x: 9, y: 27 },
];

/** The oval card table with everyone's portrait around it. */
function Table({
  state,
  center,
  onSeat,
  bubbles,
}: {
  state: (p: P, i: number) => React.ComponentProps<typeof Seat>["state"];
  center?: React.ReactNode;
  onSeat?: (i: number) => void;
  bubbles?: boolean;
}) {
  return (
    <div className="m-table-wrap">
      <Layer depth={0.4} className="m-table">
        <div className="m-felt">
          <div className="m-felt-line" />
          {center}
        </div>
      </Layer>
      {TABLE.map((p, i) => (
        <div key={p.name} className="m-spot" style={{ left: `${SPOTS[i].x}%`, top: `${SPOTS[i].y}%` }}>
          <Seat p={p} state={state(p, i)} onClick={onSeat && !p.you ? () => onSeat(i) : undefined} size={p.you ? 64 : 70} delay={i * 0.05} />
          {bubbles && p.clue && (
            <motion.span
              className={`m-bubble ${SPOTS[i].x > 50 ? "l" : SPOTS[i].x < 50 ? "r" : "b"}`}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.4 + i * 0.08, type: "spring", stiffness: 420, damping: 20 }}
            >
              “{p.clue}”
            </motion.span>
          )}
        </div>
      ))}
    </div>
  );
}

function Coins({ n = 5 }: { n?: number }) {
  return (
    <span className="m-coins">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ bottom: i * 4 }} />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------- screens

function Home({ go }: { go: (s: Screen) => void }) {
  return (
    <>
      <div className="m-home">
        <Layer depth={0.3} className="m-hero-bg">
          <img src="/art/app/a1-welcome.webp" alt="" />
        </Layer>
        <h1 className="m-word">IMPOSTER</h1>
        <p className="m-tag">Someone at this table is bluffing.</p>
        <div className="m-banner">
          <div className="m-banner-copy">
            <span className="m-type">Tonight's case</span>
            <b>Spot the Imposter.</b>
            <span>Give a clue. Read the room. Bet on your hunch.</span>
          </div>
          <Layer depth={1.2} className="m-banner-char">
            <img className="m-breathe" src={seatImg("beret")} alt="" />
          </Layer>
        </div>
      </div>
      <footer className="m-foot">
        <Btn onClick={() => go("pick")}>Host a party</Btn>
        <Btn kind="ghost" onClick={() => go("pick")}>
          Join a party
        </Btn>
        <button className="m-link">How to play</button>
      </footer>
    </>
  );
}

function Pick({ go }: { go: (s: Screen) => void }) {
  const [look, setLook] = useState("monocle");
  const taken: Record<string, string> = { beret: "Rafa", brooch: "Mia", glasses: "Jo" };
  return (
    <>
      <Head kicker="Party K7Q2" title="Pick your look" />
      <div className="m-stage">
        <div className="m-spot-light" />
        <div className="m-pedestal" />
        <AnimatePresence mode="popLayout">
          <motion.img
            key={look}
            className="m-hero-char m-breathe"
            src={seatImg(look)}
            alt=""
            initial={{ opacity: 0, y: 30, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 1.03 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
          />
        </AnimatePresence>
      </div>
      <footer className="m-foot">
        <div className="m-looks">
          {LOOKS.map((l) => (
            <motion.button key={l} className={`m-look ${look === l ? "on" : ""} ${taken[l] ? "taken" : ""}`} onClick={() => !taken[l] && setLook(l)} whileTap={{ scale: 0.92 }}>
              <img src={face(l)} alt="" />
              {taken[l] && <span>{taken[l]}</span>}
            </motion.button>
          ))}
        </div>
        <label className="m-name">
          <span className="m-type">Your name</span>
          <input defaultValue="Mark" />
        </label>
        <Btn onClick={() => go("lobby")}>Take a seat</Btn>
      </footer>
    </>
  );
}

function Lobby({ go }: { go: (s: Screen) => void }) {
  return (
    <>
      <Head kicker="Party K7Q2 · 6 at the table" title="5 of 6 ready" />
      <Table
        state={(p) => (p.ready ? "ready" : "wait")}
        center={
          <div className="m-center">
            <span className="m-type">First to</span>
            <b className="m-big">20</b>
            <span className="m-type">points</span>
          </div>
        }
      />
      <footer className="m-foot">
        <div className="m-pills">
          <span>Power cards on</span>
          <span>Random rules off</span>
        </div>
        <Btn onClick={() => go("role")}>Start round</Btn>
      </footer>
    </>
  );
}

function Role({ go }: { go: (s: Screen) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Head kicker="Round 3 · Your card" title={open ? "You're a Gambler." : "For your eyes only."} />
      <div className="m-card-stage" onClick={() => setOpen(true)}>
        <div className="m-spot-light" />
        <TiltCard className="m-rolecard">
          <motion.div className="m-flip" animate={{ rotateY: open ? 180 : 0 }} transition={{ type: "spring", stiffness: 140, damping: 18 }}>
            <div className="m-face back">
              <img src="/art/cards/card-back.webp" alt="" />
              <Stamp delay={0.4}>Top secret</Stamp>
            </div>
            <div className="m-face front">
              <img className="m-role-art" src="/art/full-cast/gambler.webp" alt="" />
              <div className="m-word-panel">
                <span className="m-type">Eyes only · your word</span>
                <b>Lighthouse</b>
              </div>
            </div>
          </motion.div>
        </TiltCard>
      </div>
      <footer className="m-foot">
        <p className="m-line">{open ? "You know the word. Prove it without giving it away." : "Tap the card. Keep your screen private."}</p>
        {open ? <Btn onClick={() => go("talk")}>I'm ready</Btn> : <Btn kind="ghost" onClick={() => setOpen(true)}>Reveal my card</Btn>}
      </footer>
    </>
  );
}

function Talk({ go }: { go: (s: Screen) => void }) {
  return (
    <>
      <Head kicker="Round 3 · Clue turn 1" title="Who sounds suspicious?" />
      <Table
        bubbles
        state={(p, i) => (i === SPEAKER ? "speak" : undefined)}
        center={
          <div className="m-center">
            <span className="m-type">Rafa's clue</span>
            <b className="m-mid">0:24</b>
            <Coins n={6} />
          </div>
        }
      />
      <footer className="m-foot">
        <div className="m-row">
          <Btn kind="ghost">My card</Btn>
          <Btn onClick={() => go("vote")}>Ready to vote</Btn>
        </div>
      </footer>
    </>
  );
}

function Vote({ go }: { go: (s: Screen) => void }) {
  const [pick, setPick] = useState<number | null>(1);
  const [bet, setBet] = useState(2);
  return (
    <>
      <Head kicker="Round 3 · Secret ballot" title="Who's the Imposter?" />
      <Table
        state={(p, i) => (pick === null ? undefined : i === pick ? "pick" : p.you ? undefined : "dim")}
        onSeat={setPick}
        center={
          <div className="m-center">
            <img className="m-envelope" src="/art/app/a7-envelope.webp" alt="" />
            <span className="m-type">{pick === null ? "Tap a face" : `Sealed for ${TABLE[pick].name}`}</span>
          </div>
        }
      />
      <footer className="m-foot">
        <div className="m-chips" aria-label="Bet">
          <span className="m-type">Bet</span>
          {[1, 2, 3].map((n) => (
            <motion.button key={n} className={`m-chip ${bet === n ? "on" : ""}`} onClick={() => setBet(n)} whileTap={{ scale: 0.9 }} animate={{ y: bet === n ? -6 : 0 }}>
              {n}
            </motion.button>
          ))}
        </div>
        <Btn disabled={pick === null} onClick={() => go("verdict")}>
          Lock vote
        </Btn>
      </footer>
    </>
  );
}

function Verdict({ go }: { go: (s: Screen) => void }) {
  const p = TABLE[CAUGHT];
  return (
    <>
      <Head kicker="Round 3 · Results" title="" />
      <div className="m-verdict">
        <div className="m-glow terra" />
        <Layer depth={0.5} className="m-frame">
          <div className="m-frame-inner" />
        </Layer>
        <Layer depth={1.3} className="m-verdict-char">
          <motion.img
            className="m-breathe"
            src={seatImg(p.look)}
            alt=""
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 160, damping: 20, delay: 0.1 }}
          />
        </Layer>
      </div>
      <footer className="m-foot">
        <motion.div className="m-clip" initial={{ y: 80, rotate: 5, opacity: 0 }} animate={{ y: 0, rotate: -1.5, opacity: 1 }} transition={{ delay: 0.35, type: "spring", stiffness: 240, damping: 22 }}>
          <h2>{p.name} caught</h2>
          <span className="m-role">Imposter</span>
          <Stamp delay={0.9}>Guilty</Stamp>
          <p>
            Word: <b>Lighthouse</b> · Hint: <b>Coast</b>
          </p>
        </motion.div>
        <p className="m-line">
          You were right. <b className="lime">Your bet of 2 pays.</b>
        </p>
        <Btn onClick={() => go("standings")}>Continue</Btn>
      </footer>
    </>
  );
}

function Standings({ go }: { go: (s: Screen) => void }) {
  const order = [...TABLE].sort((a, b) => b.pts - a.pts);
  const podium = [order[1], order[0], order[2]];
  return (
    <>
      <Head kicker="After round 3 · first to 20" title="Standings" />
      <div className="m-podium">
        <div className="m-glow gold" />
        {podium.map((p, k) => {
          const place = [2, 1, 3][k];
          return (
            <motion.div key={p.name} className={`m-step p${place}`} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 + k * 0.08, type: "spring", stiffness: 260, damping: 22 }}>
              <img className="m-breathe" src={seatImg(p.look)} alt="" />
              <div className="m-block">
                {place === 1 && <span className="m-crown">♛</span>}
                <b>{place}</b>
                <span>{p.name}</span>
                <em>{p.pts}</em>
              </div>
            </motion.div>
          );
        })}
      </div>
      <footer className="m-foot">
        <ol className="m-rest" start={4}>
          {order.slice(3).map((p) => (
            <li key={p.name} className={p.you ? "you" : ""}>
              <img src={face(p.look)} alt="" />
              <b>{p.name}</b>
              <em>{p.pts}</em>
            </li>
          ))}
        </ol>
        <Btn onClick={() => go("role")}>Next round</Btn>
      </footer>
    </>
  );
}

// ---------------------------------------------------------------- shell

function Mockup() {
  const [screen, setScreen] = useState<Screen>((new URLSearchParams(location.search).get("s") as Screen) || "home");
  const go = (s: Screen) => {
    setScreen(s);
    const u = new URL(location.href);
    u.searchParams.set("s", s);
    history.replaceState(null, "", u);
  };
  const View = { home: Home, pick: Pick, lobby: Lobby, role: Role, talk: Talk, vote: Vote, verdict: Verdict, standings: Standings }[screen];
  return (
    <div className={`m-root s-${screen}`}>
      <div className="m-bg" />
      <div className="m-dust" />
      {screen !== "home" && screen !== "pick" && (
        <div className="m-hud">
          <img src={face("monocle")} alt="" />
          <b>8</b>
          <span>pts</span>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.main key={screen} className="m-screen" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
          <View go={go} />
        </motion.main>
      </AnimatePresence>
      <nav className="m-dev" aria-label="Mockup screens">
        {SCREENS.map((s) => (
          <button key={s.id} className={s.id === screen ? "on" : ""} onClick={() => go(s.id)}>
            {s.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(<Mockup />);
