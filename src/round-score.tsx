import type { ReactNode } from "react";
import { CAST, CAST_ORDER } from "./full-cast";
import { Icon } from "./icons";
import { cardArt } from "./theme";
import { card } from "./cards/catalog";
import type { CastRole, Player, ScoreRecap, ScoreRecapLine, View } from "./types";
import "./round-score.css";

type Result = NonNullable<View["result"]>;
type Outcome = Result["outcomes"][number];

export const signed = (points: number) => points < 0 ? `−${-points}` : points > 0 ? `+${points}` : "0";
export const tone = (points: number) => points < 0 ? "negative" : points > 0 ? "positive" : "neutral";

export function outcomeText(result: Result, entry: Outcome, role?: CastRole) {
  const cast = result.cast;
  const used = (id: string) => entry.score_recap?.lines.some((line) => line.card === id);
  if (role === "imposter" || entry.player_id === result.imposter_id) {
    if (result.last_word) return "Caught by the room, saved by Last Word";
    return result.escaped ? "Escaped the room’s vote" : "Caught by the room";
  }
  if (role === "accomplice") {
    if (cast?.accomplice_caught) return "Spotted by the Detective";
    if (result.last_word) return "The Imposter was saved by Last Word";
    return result.escaped ? "The Imposter escaped" : "The Imposter was caught";
  }
  if (role === "decoy") {
    if (cast?.bait_decoy && result.accused_id === entry.player_id) {
      return used("turncoat") ? "Convicted by the room, scored with Turncoat" : "Convicted by the room";
    }
    if (cast?.decoy_caught) return used("turncoat") ? "Spotted by the Imposter, scored with Turncoat" : "Spotted by the Imposter";
  }
  if (used("turncoat")) return "Switched sides and scored on the escape";
  if (role === "judge" && cast?.judge_tiebreak) return "Broke the tie and caught the Imposter";
  if (role === "detective") {
    if (used("second-opinion")) {
      return cast?.accomplice_caught
        ? "Backup pick found the Imposter. Found the Accomplice too"
        : "Backup pick found the Imposter";
    }
    if (entry.outcome === "correct") {
      return cast?.accomplice_caught ? "Found the Imposter and the Accomplice" : "Found the Imposter, missed the Accomplice";
    }
    if (entry.outcome === "wrong") {
      return cast?.accomplice_caught ? "Missed the Imposter, found the Accomplice" : "Missed both picks";
    }
  }
  if (used("second-opinion")) return "Backup pick found the Imposter";
  if (entry.outcome === "correct") return "Voted for the Imposter";
  if (entry.outcome === "wrong") return "Voted for the wrong player";
  return "No vote recorded";
}

const sourceIcons: Record<ScoreRecapLine["kind"], string> = {
  pick: "check",
  "wrong-pick": "x",
  "side-pick": "fingerprint",
  role: "shield",
  bet: "spark",
  draw: "cards",
  bounty: "star",
  card: "cards",
  report: "case",
  adjustment: "info",
};

export function ScoreSlip({ score, nameOf }: { score: ScoreRecap; nameOf: (id: string) => string }) {
  return (
    <div className="round-score-slip">
      <dl className="round-score-sources">
        {score.lines.map((line, index) => {
          const info = line.card && card(line.card);
          return (
            <div className="round-score-source" key={index}>
              <dt>
                <span className={`round-source-icon is-${line.kind}${info ? ` is-${info.tier}` : ""}`} aria-hidden="true">
                  {info
                    ? <img src={cardArt(info.id, true)} alt="" decoding="async" draggable={false} />
                    : <Icon name={sourceIcons[line.kind]} size={15} />}
                </span>
                <span>
                  {info ? info.name : line.label || line.card}
                  {line.from && <span className="round-score-from"> · {nameOf(line.from)}</span>}
                </span>
              </dt>
              <dd className={tone(line.points)}>{signed(line.points)}</dd>
            </div>
          );
        })}
        <div className="round-score-transfer">
          <dt>Standings</dt>
          <dd>{score.before} → {score.after}</dd>
        </div>
      </dl>
    </div>
  );
}

export function RoundScores({
  result, players, viewer, avatar,
}: {
  result: Result;
  players: Player[];
  viewer: string;
  avatar: (player?: Player) => ReactNode;
}) {
  const people = new Map(players.map((player) => [player.id, player]));
  const nameOf = (id: string) => people.get(id)?.name ?? "Player";
  const roleOf = (id: string) => result.cast?.roles[id];
  const rank = (id: string) => {
    const role = roleOf(id);
    return role ? CAST_ORDER.indexOf(role) : Number(id !== result.imposter_id);
  };
  const outcomes = [...result.outcomes].sort((a, b) => rank(a.player_id) - rank(b.player_id));

  return (
    <>
      <h2 id="everyone-results-title">Everyone’s results</h2>
      <div className="round-score-columns">
        <p>{outcomes.some(({ score_recap }) => score_recap) ? "Tap a player to see their points." : "Round scores and standings"}</p>
        <span>This round</span>
        <span>Standings</span>
      </div>
      <ul className="round-score-list">
        {outcomes.map((entry) => {
          const id = entry.player_id;
          const player = people.get(id);
          const role = roleOf(id);
          const roleName = role ? CAST[role].name : id === result.imposter_id ? "Imposter" : "Civilian";
          const score = entry.score_recap;
          const delta = score ? score.after - score.before : entry.delta;
          const after = score?.after ?? player?.points;
          const row = (
            <>
              {avatar(player)}
              <span className="round-score-player">
                <strong>{nameOf(id)}</strong>
                <span className="round-score-role">{roleName}{id === viewer ? " · You" : ""}</span>
                <span className="round-score-outcome">{outcomeText(result, entry, role)}</span>
              </span>
              <span className={`round-score-delta ${delta == null ? "neutral" : tone(delta)}`}>
                <span className="sr-only">This round: </span>
                <span className={delta ? "round-score-chip" : undefined}>{delta == null ? "—" : signed(delta)}</span>
              </span>
              <span className="round-score-after"><span className="sr-only">Standings: </span>{after ?? "—"}</span>
            </>
          );
          return (
            <li key={id} className={`round-score-person${id === viewer ? " is-me" : ""}`}>
              {score ? (
                <details>
                  <summary className="round-score-row">
                    {row}
                    <Icon name="chevron" size={17} className="round-score-chevron" />
                  </summary>
                  <ScoreSlip score={score} nameOf={nameOf} />
                </details>
              ) : <div className="round-score-row">{row}</div>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
