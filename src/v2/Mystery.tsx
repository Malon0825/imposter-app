// The first screen: a short case that plays itself. The lamp comes on, three
// suspects give a clue each, and one of them never knew the word. You can tap
// a face to accuse. It teaches the game before anyone reads a rule.
// Only opacity and transform move, and it stops while the app is hidden.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { play } from "../sound";
import { Art, Stamp } from "./hud";
import { Table, type TablePlayer } from "./Table";
import { preloadLooks } from "./art";
import type { Look } from "./looks";
import { seatLayout } from "./seats";

interface Case {
  word: string;
  cast: [Look, Look, Look];
  clues: [string, string, string];
  /** Whose clue gives them away. */
  imposter: 0 | 1 | 2;
}

const CASES: Case[] = [
  { word: "Pizza", cast: ["beret", "monocle", "brooch"], clues: ["Extra cheese!", "It comes in slices.", "Um… I drink it?"], imposter: 2 },
  { word: "Beach", cast: ["newsboy", "pearls", "bowtie"], clues: ["Take a warm coat?", "Sand everywhere.", "Watch the waves."], imposter: 0 },
  { word: "Guitar", cast: ["carnation", "leather", "fan"], clues: ["It has six strings.", "You… blow into it?", "Nice by a campfire."], imposter: 1 },
  { word: "Cat", cast: ["glasses", "cravat", "moustache"], clues: ["It ignores you.", "It has whiskers.", "It barks a lot?"], imposter: 2 },
];

type Beat = "dark" | "word" | "clue0" | "clue1" | "clue2" | "accuse" | "verdict";
const NEXT: Record<Beat, [Beat, number]> = {
  dark: ["word", 1500],
  word: ["clue0", 2000],
  clue0: ["clue1", 1700],
  clue1: ["clue2", 1700],
  clue2: ["accuse", 1900],
  accuse: ["verdict", 9000],
  verdict: ["dark", 4600],
};

function useCase() {
  const [at, setAt] = useState(() => Math.floor(Math.random() * CASES.length));
  const [beat, setBeat] = useState<Beat>("dark");
  const [picked, setPicked] = useState<number | null>(null);
  const [awake, setAwake] = useState(() => !document.hidden);
  useEffect(() => {
    const look = () => setAwake(!document.hidden);
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  const now = CASES[at];
  useEffect(() => {
    if (!awake) return;
    const [next, ms] = NEXT[beat];
    let live = true;
    let timer = 0;
    const turn = () => {
      if (!live) return;
      if (next === "dark") {
        setPicked(null);
        setAt((n) => (n + 1) % CASES.length);
      }
      setBeat(next);
    };
    timer = window.setTimeout(() => {
      if (beat !== "dark") return turn();
      // The lamp waits for all three faces, so nobody pops in under the light.
      const faces = now.cast.map((look) => {
        const img = new Image();
        img.src = `/art/v2/${look}-seat.webp`;
        return img.decode().catch(() => {});
      });
      const enough = new Promise((done) => { timer = window.setTimeout(done, 4000); });
      void Promise.race([Promise.all(faces), enough]).then(turn);
    }, ms);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [beat, awake, now]);
  useEffect(() => {
    preloadLooks(now.cast, ["seat", "talk", "caught", "cheer"]);
    preloadLooks(CASES[(at + 1) % CASES.length].cast, ["seat"]);
  }, [now, at]);
  const accuse = (i: number) => {
    play("tap");
    setPicked(i);
    setBeat("verdict");
  };
  return { now, beat, picked, accuse };
}

export function Mystery({ children }: { children: (line: ReactNode) => ReactNode }) {
  const { now, beat, picked, accuse } = useCase();
  const speaking = beat.startsWith("clue") ? Number(beat[4]) : -1;
  const heard = beat === "accuse" || beat === "verdict" ? 2 : speaking;
  const verdict = beat === "verdict";
  const lit = verdict ? now.imposter : speaking;
  const seats = useMemo(() => seatLayout(3), []);
  const players: TablePlayer[] = now.cast.map((look, i) => ({
    id: String(i),
    name: `Suspect ${i + 1}`,
    look,
    pose: verdict ? (i === now.imposter ? "caught" : "cheer") : i === speaking ? "talk" : "seat",
    tag:
      i <= heard ? (
        <span className={`op-says${verdict && i === now.imposter ? " guilty" : ""}`}>{now.clues[i]}</span>
      ) : undefined,
    onTap: beat === "accuse" ? () => accuse(i) : undefined,
    selected: picked === i,
  }));
  const line = {
    dark: "Someone at this table is lying.",
    word: "Everyone gets the word. Except one.",
    clue0: "Listen closely.",
    clue1: "Listen closely.",
    clue2: "Listen closely.",
    accuse: "Who never got the word? Tap a face.",
    verdict: picked === null ? "The Imposter never knew the word." : picked === now.imposter ? "You caught the Imposter!" : "Fooled you! The Imposter got away.",
  }[beat];
  return (
    <Table
      players={players}
      stage={
        <div className={`op-felt${verdict ? " closed" : ""}`} aria-hidden="true">
          <div key={now.word} className={`op-word${beat === "dark" ? "" : " up"}`}>
            <span className="op-back"><Art name="card-back-sm" /></span>
            <span className="op-face"><small>Secret word</small><b>{now.word}</b></span>
          </div>
          {verdict && <Stamp>{picked === null || picked === now.imposter ? "Caught" : "Escaped"}</Stamp>}
        </div>
      }
    >
      <div className={`op-dark ${beat}`} aria-hidden="true">
        <i style={{ "--at": lit < 0 ? 50 : seats[lit].x } as CSSProperties} />
      </div>
      <div className="op-dust" aria-hidden="true"><Art name="fx-dust" /></div>
      {children(<p key={line} className={`op-line${beat === "accuse" ? " ask" : ""}`}>{line}</p>)}
    </Table>
  );
}

/** The browser guest's first screen: suspects step out of the dark. */
export function Suspects() {
  const cast = useMemo(() => CASES[Math.floor(Math.random() * CASES.length)].cast, []);
  return (
    <div className="op-lineup" aria-hidden="true">
      {cast.map((look) => <img key={look} src={`/art/v2/${look}-seat.webp`} alt="" decoding="async" draggable={false} />)}
    </div>
  );
}
