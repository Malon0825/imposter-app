// Drink or Dare. The player whose turn it is gets two cards dealt onto the
// felt; everyone else watches them under the lamp. After the choice the
// chosen card turns over for the whole table: a drink, or the dare giver
// facing the player they dare.
import { useEffect, useId, useState, type CSSProperties } from "react";
import { play } from "../sound";
import type { Player } from "../types";
import type { V2Ctx } from "./Game";
import { Actions, Art, GameButton, Headline, KraftSlip } from "./hud";
import { nextDare } from "./dares";
import { Portrait } from "./RoundEnd";

const COPY = {
  drink: { name: "Drink", line: "Take a sip. That's it.", frame: "card-frame-rare", art: "prop-drink" },
  dare: { name: "Dare", line: "A random player gives you a dare.", frame: "card-frame-golden", art: "prop-dare" },
} as const;

function DDCard({ kind, onPick, disabled, i, big = false }: { kind: "drink" | "dare"; onPick?: () => void; disabled?: boolean; i: number; big?: boolean }) {
  const c = COPY[kind];
  const lineId = useId();
  const face = (
    <>
      <span className="dd-window" aria-hidden="true">
        <Art name={c.art} />
      </span>
      <Art className="dd-frame" name={c.frame} />
      <span className="dd-text">
        <b>{c.name}</b>
        <small id={lineId}>{c.line}</small>
      </span>
    </>
  );
  const style = { "--i": i } as CSSProperties;
  return onPick ? (
    <button type="button" className={`dd-card dd-${kind}`} style={style} disabled={disabled} onClick={onPick} aria-label={c.name} aria-describedby={lineId}>
      {face}
    </button>
  ) : (
    <div className={`dd-card dd-${kind}${big ? " dd-big" : ""}`} style={style}>
      {face}
    </div>
  );
}

function Spot({ player, label }: { player?: Player; label: string }) {
  return (
    <figure className="dd-spot">
      <span className="dd-spot-frame">{player && <Portrait player={player} />}</span>
      <figcaption>
        <b className={(player?.name.length ?? 0) > 9 ? "long" : undefined}><span>{player?.name ?? "Player"}</span></b>
        <small>{label}</small>
      </figcaption>
    </figure>
  );
}

export function DrinkOrDare({ ctx }: { ctx: V2Ctx }) {
  const { view, busy, send } = ctx;
  const turn = view.punishment!;
  const mine = turn.player_id === view.my_id;
  // The dare giver can ask for an idea; it stays on their phone only.
  const [idea, setIdea] = useState<string | null>(null);
  useEffect(() => setIdea(null), [turn.turn, turn.giver_id]);
  const recipient = view.players.find((p) => p.id === turn.player_id);
  const giver = view.players.find((p) => p.id === turn.giver_id);
  const canSwap = ctx.players.some((p) => p.connected && p.id !== turn.player_id && p.id !== turn.giver_id);
  const choose = (kind: "drink" | "dare") => {
    play("tap");
    send("choice", kind);
  };
  const name = recipient?.name ?? "Player";
  const headline = !turn.choice
    ? mine
      ? "Drink or Dare?"
      : `${name}'s turn`
    : turn.choice === "drink"
      ? mine
        ? "Drink up"
        : `${name} drinks`
      : giver?.id === view.my_id
        ? `Give ${name} a dare`
        : mine
          ? "You picked Dare"
          : `${name} picked Dare`;
  const sub = !turn.choice
    ? mine
      ? "You lost this round. Pick one."
      : "Drink or Dare"
    : turn.choice === "drink"
      ? mine
        ? "Tap Done when your glass is down."
        : `Waiting for ${name} to finish`
      : !giver?.connected
        ? "Waiting for the dare giver"
        : giver.id === view.my_id
          ? `Say it out loud. ${name} taps Done after.`
          : mine
            ? `${giver.name} gives you a dare. Do it, then tap Done.`
            : `${giver.name} gives ${name} a dare`;
  return (
    <div className="v2-hud v2-hud-body dd">
      <Headline sub={sub}>{headline}</Headline>
      <div className="dd-pips" aria-label={`Turn ${turn.turn} of ${turn.total}`}>
        {Array.from({ length: turn.total }, (_, i) => (
          <span key={i} className={i + 1 < turn.turn ? "done" : i + 1 === turn.turn ? "now" : undefined} />
        ))}
      </div>
      <div className="dd-stage" key={`${turn.turn}-${turn.choice ?? "open"}`}>
        {!turn.choice ? (
          mine ? (
            <div className="dd-pair">
              <DDCard kind="drink" i={0} disabled={busy} onPick={() => choose("drink")} />
              <span className="dd-or" aria-hidden="true">or</span>
              <DDCard kind="dare" i={1} disabled={busy} onPick={() => choose("dare")} />
            </div>
          ) : (
            <Spot player={recipient} label="is choosing…" />
          )
        ) : turn.choice === "drink" ? (
          <div className="dd-reveal">
            {!mine && <Spot player={recipient} label="Drink" />}
            <DDCard kind="drink" i={0} big />
          </div>
        ) : (
          <div className="dd-duel">
            <Spot player={giver} label={giver?.connected ? "gives the dare" : "reconnecting…"} />
            <span className="dd-arrow" aria-hidden="true">
              <Art name="prop-dare-sm" />
            </span>
            <Spot player={recipient} label="takes the dare" />
          </div>
        )}
      </div>
      <Actions>
        {turn.choice === "dare" && giver?.id === view.my_id && (
          <>
            {idea && <div className="dd-idea" aria-live="polite"><KraftSlip>{idea}</KraftSlip></div>}
            <GameButton variant="secondary" onClick={() => setIdea(nextDare(idea ?? undefined))}>
              {idea ? "Another idea" : "Need an idea?"}
            </GameButton>
          </>
        )}
        {mine && turn.choice && (
          <GameButton disabled={busy} onClick={() => send("done")}>
            Done
          </GameButton>
        )}
        {!mine && !view.is_host && <p className="v2-line">Watch the table.</p>}
        <div className="v2-tools dd-tools">
          {view.is_host && turn.choice === "dare" && canSwap && (
            <GameButton variant="secondary" disabled={busy} onClick={() => send("reassign", turn.turn)}>
              Swap giver
            </GameButton>
          )}
          {((mine && !turn.choice) || (view.is_host && !mine)) && (
            <button type="button" className="dd-skip" disabled={busy} onClick={() => send("skip", turn.turn)}>
              {mine ? "Skip my turn" : `Skip ${name}'s turn`}
            </button>
          )}
        </div>
      </Actions>
    </div>
  );
}
