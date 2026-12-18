// Results, everyone's view: the case file (who the Imposter was, the words)
// and the table's ledger, one walnut row per player with the round's chip and
// their new total. Tap a row for the host's settled score sources.
import type { CSSProperties } from "react";
import { CAST } from "../full-cast";
import { Icon } from "../icons";
import { outcomeText, ScoreSlip, signed, tone } from "../round-score";
import type { View } from "../types";
import { Portrait } from "./RoundEnd";
import { Stamp } from "./hud";

type Result = NonNullable<View["result"]>;

export function RoomResults({ view }: { view: View }) {
  const result = view.result as Result;
  const people = new Map(view.players.map((p) => [p.id, p]));
  const nameOf = (id: string) => people.get(id)?.name ?? "Player";
  const imposter = people.get(result.imposter_id);
  const rows = result.outcomes
    .map((entry) => {
      const score = entry.score_recap;
      const delta = score ? score.after - score.before : entry.delta;
      const after = score?.after ?? people.get(entry.player_id)?.points ?? null;
      return { entry, delta, after };
    })
    // The round's story first: biggest winners at the top, the Imposter
    // ahead of anyone they tie with.
    .sort(
      (a, b) =>
        (b.delta ?? -99) - (a.delta ?? -99) ||
        Number(b.entry.player_id === result.imposter_id) - Number(a.entry.player_id === result.imposter_id) ||
        (b.after ?? 0) - (a.after ?? 0),
    );
  const verdict = result.last_word
    ? "Caught, then saved by Last Word"
    : result.escaped
      ? result.accused_id
        ? `The room accused ${nameOf(result.accused_id)}`
        : "No one was accused"
      : "The room caught them";
  const anyRecap = rows.some((r) => r.entry.score_recap);
  return (
    <div className="rr" tabIndex={0} aria-label="Everyone's results">
      <section className="rr-case" aria-label="The case">
        <div className="rr-mug">
          {imposter && <Portrait player={imposter} />}
          <span className="rr-mug-stamp">
            <Stamp tone={result.escaped || result.last_word ? "brass" : "red"}>{result.escaped ? "Escaped" : result.last_word ? "Saved" : "Guilty"}</Stamp>
          </span>
        </div>
        <div className="rr-case-text">
          <span className="rr-kicker">The Imposter</span>
          <b className="rr-imp">{nameOf(result.imposter_id)}</b>
          <span className="rr-verdict">{verdict}</span>
        </div>
        <div className="rr-words">
          <span className="rr-tag">
            <small>Secret word</small>
            <b>{result.word}</b>
          </span>
          {result.cast?.decoy_word && (
            <span className="rr-tag rr-tag-decoy">
              <small>Decoy word</small>
              <b>{result.cast.decoy_word}</b>
            </span>
          )}
        </div>
        {result.definition && (
          <details className="rr-meaning">
            <summary>Word meaning</summary>
            <p>{result.definition}</p>
          </details>
        )}
      </section>
      <h2 className="rr-title">
        The table
        {anyRecap && <small>Tap a player to see their points</small>}
      </h2>
      <ol className="rr-list">
        {rows.map(({ entry, delta, after }, i) => {
          const id = entry.player_id;
          const player = people.get(id);
          const role = result.cast?.roles[id];
          const roleName = role ? CAST[role].name : id === result.imposter_id ? "Imposter" : "Civilian";
          const side = role ? CAST[role].side : id === result.imposter_id ? "imposter" : "civilian";
          const mood = delta == null ? "neutral" : tone(delta);
          const row = (
            <>
              <span className="rr-face">{player && <Portrait player={player} />}</span>
              <span className="rr-who">
                <span className="rr-name">
                  <b>{nameOf(id)}</b>
                  {id === view.my_id && <em>You</em>}
                </span>
                <span className={`rr-role side-${side}`}>{roleName}</span>
                <span className="rr-out">{outcomeText(result, entry, role)}</span>
              </span>
              <span className={`rr-chip ${mood}`} aria-label={`This round ${delta == null ? "no change" : signed(delta)}`}>
                <span>{delta == null ? "–" : signed(delta)}</span>
              </span>
              <span className="rr-total" aria-label={`Standings ${after ?? "unknown"}`}>
                <b>{after ?? "–"}</b>
                <small>pts</small>
              </span>
            </>
          );
          return (
            <li key={id} className={`rr-row ${mood}${id === view.my_id ? " me" : ""}`} style={{ "--i": i } as CSSProperties}>
              {entry.score_recap ? (
                <details>
                  <summary>
                    {row}
                    <Icon name="chevron" size={16} className="rr-chevron" />
                  </summary>
                  <ScoreSlip score={entry.score_recap} nameOf={nameOf} />
                </details>
              ) : (
                <div className="rr-line">{row}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
