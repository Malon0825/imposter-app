// Dev-only mockup of the 2.0 look (mockup-3d.html). Fake data, no server.
// The room is react-three-fiber; headings, buttons and stamps stay flat DOM
// in the noir case-file style so text is always sharp and easy to tap.
import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { AnimatePresence, motion } from "motion/react";
import "@fontsource-variable/dm-sans";
import "@fontsource/anton/400.css";
import "@fontsource/special-elite/400.css";
import cards from "../../crates/party-core/content/cards.json";
import { Stage, type Assets, type Screen } from "./scene";
import {
  cardFaceTexture,
  feltTexture,
  floorTexture,
  loadImage,
  placardTexture,
  cutoutTexture,
  roleFaceTexture,
  type Seat,
} from "./textures";
import "./mockup.css";

const SEATS: Seat[] = [
  { name: "Mia", points: 9, tone: "#b4c8ad" },
  { name: "Ben", points: 6, tone: "#d98672" },
  { name: "Astra", points: 12, tone: "#d6f56b" },
  { name: "Rafa", points: 7, tone: "#e9c46a" },
  { name: "Jo", points: 4, tone: "#8fb3c9" },
];
// Each player's picked character (design/v2-3d-v1/art). You picked Monocle.
const CAST = ["brooch", "moustache", "cravat", "beret", "glasses"] as const;
const YOU_ID = "monocle";
const ART = "/design/v2-3d-v1/art";
const portrait = (id: string) => `${ART}/${id}-portrait.png`;
const CAUGHT = 3; // Rafa
const SPEAKER = 2;
// What each player said in this clue turn (shown on their name tag).
const NOTES = ["After dark", "Quiet wings", "Speaking…", undefined, undefined];
const HAND = ["jackpot", "x-ray", "heavy-vote"] as const;

type CardData = { id: string; name: string; tier: "common" | "rare" | "golden"; text: { en: string } };
const byId = (id: string) => (cards.cards as CardData[]).find((c) => c.id === id)!;

const SCREENS: { id: Screen; label: string }[] = [
  { id: "lobby", label: "Lobby" },
  { id: "role", label: "Role" },
  { id: "talk", label: "Talk" },
  { id: "vote", label: "Vote" },
  { id: "verdict", label: "Verdict" },
  { id: "cards", label: "Cards" },
];

async function loadAssets(): Promise<Assets> {
  await document.fonts.load("64px Anton");
  await document.fonts.load("26px 'Special Elite'");
  await document.fonts.load("700 64px 'DM Sans Variable'");
  await document.fonts.ready;
  const [back, env, imp, gam, ...arts] = await Promise.all([
    loadImage("/art/cards/card-back.webp"),
    loadImage("/art/app/a7-envelope.webp"),
    loadImage("/art/full-cast/imposter.webp"),
    loadImage("/art/full-cast/gambler.webp"),
    ...HAND.map((id) => loadImage(`/art/cards/${id}.webp`)),
  ]);
  const tex = (img: HTMLImageElement) => {
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return {
    felt: feltTexture(),
    floor: floorTexture(),
    back: tex(back),
    envelope: tex(env),
    role: roleFaceTexture(gam, "Gambler", "Your word: Lighthouse"),
    verdict: roleFaceTexture(imp, "Imposter", "Rafa had the hint: Coast"),
    placards: SEATS.map((s, i) => placardTexture(s, i + 1)),
    cast: await Promise.all(CAST.map((id) => cutoutTexture(`${ART}/${id}-seat.png`))),
    hand: HAND.map((id, i) => {
      const c = byId(id);
      return cardFaceTexture(arts[i], c.name, c.text.en, c.tier);
    }),
  };
}

function Stamp({ children, tone = "red", big = false }: { children: React.ReactNode; tone?: "red" | "lime"; big?: boolean }) {
  return (
    <motion.span
      className={`m-stamp ${tone} ${big ? "big" : ""}`}
      initial={{ scale: 3, opacity: 0, rotate: -30 }}
      animate={{ scale: 1, opacity: 0.94, rotate: -7 }}
      transition={{ delay: 0.7, duration: 0.24, ease: [0.55, 0, 1, 0.45] }}
    >
      {children}
    </motion.span>
  );
}

/** A chunky game button: lip, highlight, press-down. */
function Btn({ children, ghost, disabled, onClick }: { children: React.ReactNode; ghost?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <motion.button
      className={`m-btn ${ghost ? "ghost" : ""}`}
      disabled={disabled}
      onClick={onClick}
      whileTap={{ y: 3, scale: 0.985 }}
      transition={{ type: "spring", stiffness: 600, damping: 30 }}
    >
      {children}
    </motion.button>
  );
}

function Overlay({
  screen,
  go,
  roleOpen,
  vote,
  bet,
  setBet,
  setVote,
  card,
}: {
  screen: Screen;
  go: (s: Screen) => void;
  roleOpen: boolean;
  vote: number | null;
  bet: number;
  setBet: (n: number) => void;
  setVote: (i: number) => void;
  card: number | null;
}) {
  const picked = card === null ? null : byId(HAND[card]);
  const top = (label: string, title: React.ReactNode) => (
    <header className="m-head">
      <span className="m-kicker">{label}</span>
      {title && <h1>{title}</h1>}
    </header>
  );
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={screen}
        className="m-ui"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="m-me">
          <img src={portrait(YOU_ID)} alt="" />
          <b>8</b>
        </div>

        {screen === "lobby" && (
          <>
            <header className="m-head hero">
              <h1 className="m-word">IMPOSTER</h1>
              <p className="m-tagline">Someone is bluffing.</p>
            </header>
            <footer className="m-foot">
              <span className="m-kicker">Party K7Q2 · 6 at the table · first to 20</span>
              <Btn onClick={() => go("role")}>Start round</Btn>
              <Btn ghost>How to play</Btn>
            </footer>
          </>
        )}

        {screen === "role" && (
          <>
            {top("Round 3", roleOpen ? "You're a Gambler." : "For your eyes only.")}
            <footer className="m-foot">
              {roleOpen ? (
                <>
                  <p className="m-line">You know the word. Prove it without giving it away.</p>
                  <Btn onClick={() => go("talk")}>I'm ready</Btn>
                </>
              ) : (
                <>
                  <p className="m-line">Tap your card. Keep your screen private.</p>
                  <Btn ghost>Hide screen</Btn>
                </>
              )}
            </footer>
          </>
        )}

        {screen === "talk" && (
          <>
            {top("Round 3 · Turn 1 · 2:14", "Who sounds suspicious?")}
            <footer className="m-foot">
              <Btn ghost onClick={() => go("role")}>
                Check my card
              </Btn>
              <Btn onClick={() => go("vote")}>Ready to vote</Btn>
            </footer>
          </>
        )}

        {screen === "vote" && (
          <>
            {top("Round 3 · Vote", "Who's the Imposter?")}
            <footer className="m-foot">
              <div className="m-faces">
                {SEATS.map((p, i) => (
                  <motion.button key={i} className={vote === i ? "on" : ""} onClick={() => setVote(i)} whileTap={{ scale: 0.94 }}>
                    <img src={portrait(CAST[i])} alt="" />
                    <span>{p.name}</span>
                  </motion.button>
                ))}
              </div>
              <div className="m-bets" aria-label="Bet">
                <span>Bet</span>
                {[1, 2, 3].map((n) => (
                  <button key={n} className={bet === n ? "on" : ""} onClick={() => setBet(n)}>
                    {n}
                  </button>
                ))}
              </div>
              <Btn disabled={vote === null} onClick={() => go("verdict")}>
                Lock vote
              </Btn>
            </footer>
          </>
        )}

        {screen === "verdict" && (
          <>
            {top("Round 3 · Results", "")}
            <footer className="m-foot">
              <motion.div
                className="m-clip"
                initial={{ y: 60, rotate: 4, opacity: 0 }}
                animate={{ y: 0, rotate: -1.5, opacity: 1 }}
                transition={{ delay: 0.25, type: "spring", stiffness: 260, damping: 22 }}
              >
                <h2>Rafa caught</h2>
                <span className="m-role">Imposter</span>
                <Stamp big>Guilty</Stamp>
                <p>
                  Word: <b>Lighthouse</b> · Hint: <b>Coast</b>
                </p>
              </motion.div>
              <p className="m-line">
                You were right. <b className="lime">Your bet of {bet} pays.</b>
              </p>
              <Btn onClick={() => go("cards")}>Continue</Btn>
            </footer>
          </>
        )}

        {screen === "cards" && (
          <>
            {top("Round 3", picked ? picked.name : "Your cards")}
            <footer className="m-foot">
              {picked ? (
                <>
                  <span className={`m-tier ${picked.tier}`}>{picked.tier}</span>
                  <p className="m-line">{picked.text.en}</p>
                  <Btn>Play card</Btn>
                </>
              ) : (
                <>
                  <p className="m-line">Tap a card to read it.</p>
                  <Btn ghost onClick={() => go("lobby")}>
                    Back to the table
                  </Btn>
                </>
              )}
            </footer>
          </>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

function Mockup() {
  const q = new URLSearchParams(location.search);
  const first = (q.get("s") as Screen) || "lobby";
  const [a, setA] = useState<Assets | null>(null);
  const [screen, setScreen] = useState<Screen>(first);
  const [roleOpen, setRoleOpen] = useState(q.has("open"));
  const [vote, setVote] = useState<number | null>(first === "vote" ? 3 : null);
  const [bet, setBet] = useState(2);
  const [card, setCard] = useState<number | null>(first === "cards" ? 0 : null);
  useEffect(() => {
    loadAssets().then(setA);
  }, []);
  const go = (s: Screen) => {
    if (s === "role") setRoleOpen(false);
    if (s === "cards") setCard(null);
    setScreen(s);
    const u = new URL(location.href);
    u.searchParams.set("s", s);
    u.searchParams.delete("open");
    history.replaceState(null, "", u);
  };
  return (
    <div className="m-root">
      {a ? (
        <Canvas shadows flat dpr={[1, 2]} camera={{ position: [0, 2, 4], fov: 46 }} gl={{ antialias: false }}>
          <Stage
            a={a}
            screen={screen}
            seats={SEATS}
            notes={NOTES}
            roleOpen={roleOpen}
            onRoleOpen={() => setRoleOpen(true)}
            vote={vote}
            onVote={setVote}
            card={card}
            onCard={(i) => setCard(card === i ? null : i)}
            speaker={SPEAKER}
            caught={CAUGHT}
          />
        </Canvas>
      ) : (
        <div className="m-loading m-type">Opening the case file…</div>
      )}
      <Overlay screen={screen} go={go} roleOpen={roleOpen} vote={vote} bet={bet} setBet={setBet} setVote={setVote} card={card} />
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
