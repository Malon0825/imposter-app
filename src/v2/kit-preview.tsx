// Dev only (v2-kit.html): the 2.0 HUD kit on the Table, to check the look,
// seats for 3–12 players and the art as it ships. ?n=6&stage=vote picks a
// starting state; the gear opens the controls.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import "@fontsource-variable/dm-sans";
import "@fontsource/anton/400.css";
import "@fontsource/special-elite/400.css";
import {
  Actions,
  BetChips,
  CardsTray,
  Clipping,
  Drawer,
  GameButton,
  Headline,
  KraftSlip,
  NameTag,
  Plaque,
  RoleSeal,
  Sheet,
  Stamp,
  Takeover,
  TopBar,
  V2Root,
} from "./hud";
import { Table, type TablePlayer } from "./Table";
import { LOOKS } from "./looks";

const NAMES = ["Ana", "Jo", "Rico", "Mae", "Theo", "Sam", "Pia", "Dan", "Kit", "Lou", "Max"];
const LOOK_FOR: Record<string, string> = { Ana: "beret", Jo: "brooch", Rico: "moustache", Mae: "cravat", Theo: "monocle" };
type StageMode = "lobby" | "talk" | "vote";
const params = new URLSearchParams(location.search);

function Preview() {
  const [players, setPlayers] = useState(() => Math.min(12, Math.max(3, Number(params.get("n") ?? 6))));
  const [mode, setMode] = useState<StageMode>((params.get("stage") as StageMode) ?? "talk");
  const [gear, setGear] = useState(false);
  const [standings, setStandings] = useState(false);
  const [help, setHelp] = useState(false);
  const [verdict, setVerdict] = useState(false);
  const [tray, setTray] = useState(false);
  const [peek, setPeek] = useState(false);
  const [suspect, setSuspect] = useState<string | null>("Theo");
  const [bet, setBet] = useState(2);
  // Lin (glasses) is you; the others sit around the table.
  const spare = LOOKS.filter((l) => l !== "glasses" && !Object.values(LOOK_FOR).includes(l));
  const others: TablePlayer[] = NAMES.slice(0, players - 1).map((name, i) => ({
    id: name,
    name,
    look: LOOK_FOR[name] ?? spare[i - 5],
    pose: mode === "talk" && name === "Jo" ? "talk" : "seat",
    onTap: mode === "vote" ? () => setSuspect(name) : undefined,
    tag: (
      <NameTag
        name={name}
        order={mode === "talk" ? i + 1 : undefined}
        sub={mode === "lobby" ? (i < 3 ? "Ready" : "Not ready") : undefined}
        ring={
          mode === "lobby" ? (i < 3 ? "lime" : undefined) : mode === "talk" ? (name === "Jo" ? "lime" : undefined) : suspect === name ? "red" : undefined
        }
      />
    ),
  }));
  const stage =
    mode === "lobby" ? (
      <Plaque>First to 20 points</Plaque>
    ) : mode === "talk" ? (
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center" }}>
        <KraftSlip>Ana: Nocturnal</KraftSlip>
        <KraftSlip style={{ transform: "rotate(2deg)" }}>Rico: Wise</KraftSlip>
      </div>
    ) : (
      <div style={{ display: "grid", gap: 8, justifyItems: "center" }}>
        <BetChips value={bet} max={3} onChange={setBet} />
        <small style={{ font: "500 13px var(--font-body)" }}>Bet up to 3</small>
      </div>
    );
  const headline = mode === "lobby" ? "Waiting for everyone" : mode === "talk" ? "Who sounds suspicious?" : "Who's the Imposter?";
  return (
    <V2Root>
      <Table players={others} stage={stage} dim={peek}>
        <div className="v2-hud">
          <TopBar
            label={mode === "lobby" ? `Friday at Rico's · ${players} of 12` : "Round 3 · Animals · Turn 1"}
            onStandings={() => setStandings(true)}
            onHelp={() => setHelp(true)}
            onGear={() => setGear(true)}
            seal={mode === "lobby" ? undefined : <RoleSeal onPeek={setPeek} teach />}
          />
          <Headline sub={mode === "vote" ? "4 of 6 voted" : undefined}>{headline}</Headline>
          {peek && (
            <div style={{ display: "grid", placeItems: "center", marginTop: 24 }}>
              <Clipping>
                <h2>Gambler</h2>
                <p style={{ margin: "6px 0 0", font: "600 16px var(--font-body)" }}>Civilian side · Your word: Owl</p>
              </Clipping>
            </div>
          )}
          <Actions tray>
            {mode === "lobby" ? (
              <GameButton>I'm ready</GameButton>
            ) : mode === "vote" ? (
              <GameButton disabled={!suspect}>Lock my vote</GameButton>
            ) : (
              <>
                <GameButton onClick={() => setVerdict(true)}>Open vote</GameButton>
                <GameButton variant="secondary">Add a clue turn</GameButton>
              </>
            )}
          </Actions>
        </div>
        <CardsTray
          open={tray}
          onOpenChange={setTray}
          peek={[0, 1].map((i) => (
            <span key={i} style={{ width: 46, height: 66, borderRadius: 6, background: "#1d3b26", boxShadow: "inset 0 0 0 2px #c99a4a" }} />
          ))}
        >
          <p style={{ font: "500 15px var(--font-body)", textAlign: "center", marginTop: 24 }}>Power cards appear here (art batch A6).</p>
        </CardsTray>
      </Table>
      <Drawer open={standings} title="Standings" onClose={() => setStandings(false)}>
        <ol style={{ font: "600 17px/2 var(--font-body)", paddingLeft: 22 }}>
          <li>Jo · 16</li>
          <li>Lin · 14</li>
          <li>Rico · 11</li>
        </ol>
      </Drawer>
      <Drawer open={gear} side="left" title="Kit preview" onClose={() => setGear(false)}>
        <p style={{ font: "600 15px var(--font-body)" }}>Players at the table</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {Array.from({ length: 10 }, (_, i) => i + 3).map((n) => (
            <button key={n} type="button" className="v2-ring" aria-pressed={n === players} style={n === players ? { color: "#1d1712", background: "#d4f25a" } : undefined} onClick={() => setPlayers(n)}>
              {n}
            </button>
          ))}
        </div>
        <p style={{ font: "600 15px var(--font-body)", marginTop: 20 }}>Stage</p>
        <div style={{ display: "grid", gap: 8 }}>
          {(["lobby", "talk", "vote"] as const).map((m) => (
            <GameButton key={m} variant={m === mode ? "primary" : "secondary"} onClick={() => setMode(m)}>
              {m}
            </GameButton>
          ))}
          <GameButton variant="secondary" onClick={() => { setGear(false); setVerdict(true); }}>
            Verdict takeover
          </GameButton>
        </div>
      </Drawer>
      <Sheet open={help} paper title="How to play" onClose={() => setHelp(false)}>
        <ol style={{ font: "500 16px/1.5 var(--font-body)", paddingLeft: 22 }}>
          <li>Check your private role.</li>
          <li>Give clues, talk it out.</li>
          <li>Vote in secret, back your read with a bet.</li>
        </ol>
      </Sheet>
      <Takeover show={verdict} label="Verdict">
        <div style={{ display: "grid", gap: 18, justifyItems: "center", width: "100%" }} onClick={() => setVerdict(false)}>
          <Clipping>
            <h2>Ana caught</h2>
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 6 }}>
              <span style={{ font: "700 20px var(--font-body)" }}>Imposter</span>
              <Stamp>GUILTY</Stamp>
            </div>
          </Clipping>
          <p style={{ font: "600 17px var(--font-body)" }}>Word: Owl · Hint: Night</p>
        </div>
      </Takeover>
    </V2Root>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <Preview />
    </MotionConfig>
  </StrictMode>,
);
