import { Icon } from "./icons";
import { cardArt } from "./theme";
import { card } from "./cards/catalog";
import type { CastRole, ScoreRecap, ScoreRecapLine, View } from "./types";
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
