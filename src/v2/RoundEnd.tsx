import { useEffect, useRef, useState } from "react";
import { BountyNote, CardsReplay } from "../cards/Results";
import { RoomResults } from "./RoomResults";
import { DrinkOrDare } from "./DrinkOrDare";
import { signed, tone } from "../round-score";
import { card } from "../cards/catalog";
import type { Player } from "../types";
import { Actions, Art, GameButton, Headline } from "./hud";
import { Table } from "./Table";
import { seatOrder } from "./seats";
import type { V2Ctx } from "./Game";
import { TimerRing } from "./TimerRing";

export function Portrait({ player }: { player: Player }) {
  return <Art className="v2-portrait" name={player.look + "-portrait"} alt={player.name} />;
}

function LastWord({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const chance = view.cards?.mine.last_word;
  const [left, setLeft] = useState(chance?.remaining_ms ?? 0);
  useEffect(() => {
    if (!chance) return;
    const end = performance.now() + chance.remaining_ms;
    const id = window.setInterval(() => setLeft(Math.max(0,end - performance.now())), 150);
    return () => window.clearInterval(id);
  }, [chance?.remaining_ms]);
  return (
    <div className="v2-hud v2-hud-body">
      {chance && ctx.me && <Art className="v2-spotlight" name={ctx.me.look+"-caught"} alt={ctx.me.name}/>}
      <Headline sub={chance ? "Caught. Name the real word." : "Someone has one last chance. Results in a moment."}>Last Word</Headline>
      {!chance && <div className="v2-lw-wait" aria-hidden="true"><Art name="card-last-word" /></div>}
      {chance && <>
        <TimerRing remaining={left} total={20000} />
        <Actions>
          <p className="v2-line">Get it right and you and your Accomplice score as if you escaped.</p>
          <div className="v2-choices">
            {chance.options.map(word => <button key={word} disabled={!left || ctx.busy || view.paused}
              onClick={() => ctx.send("last_word",word)}>{word}</button>)}
          </div>
        </Actions>
      </>}
    </div>
  );
}

/** Whether a scroll box has more below its fold, so the room list can say so. */
function useMoreBelow(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const check = () => setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 8);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const watch = new ResizeObserver(check);
    watch.observe(el);
    Array.from(el.children).forEach((c) => watch.observe(c));
    return () => {
      el.removeEventListener("scroll", check);
      watch.disconnect();
    };
  }, [active]);
  return [ref, more] as const;
}

function Results({ctx}: {ctx: V2Ctx}) {
  const { view } = ctx;
  const result = view.result!;
  const [scroll, more] = useMoreBelow(!!ctx.roomSeen);
  const mine = result.outcomes.find(o => o.player_id === view.my_id);
  const before = mine?.score_recap?.before ?? result.score.before;
  const change = result.score.after - before;
  if (!ctx.roomSeen && mine?.outcome) {
    const role = result.cast?.my_role;
    // A Detective who missed the Imposter but found the Accomplice still scored.
    const headline = role === "detective" && mine.outcome === "wrong" && result.cast?.accomplice_caught
      ? "You found the Accomplice"
      : ctx.outcome(mine.outcome, role).headline;
    const mood = change > 0 ? "positive" : change < 0 ? "negative" : "neutral";
    return (
      <div className="v2-hud v2-hud-body v2-recap">
        <Headline sub={"Round " + view.round_id}>{headline}</Headline>
        <div className="v2-personal">
          <Art className="pr-art" name={"result-" + mine.outcome + "-sm"} />
          <div className="pr-slip">
            <div className="pr-head">
              <span className={`rr-chip pr-chip ${mood}`}><span>{signed(change)}</span></span>
              <div>
                <b>{change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change)} {Math.abs(change) === 1 ? "point" : "points"}</b>
                <small>{before} → {result.score.after} · First to {view.score_session.target}</small>
              </div>
            </div>
            {!!mine.score_recap?.lines.length && <dl className="pr-lines">
              {mine.score_recap.lines.map((line, i) => (
                <div key={i}><dt>{(line.card && card(line.card)?.name) || line.label || line.card}</dt><dd className={tone(line.points)}>{signed(line.points)}</dd></div>
              ))}
            </dl>}
          </div>
        </div>
        <Actions><GameButton onClick={ctx.seeRoom}>See the room</GameButton></Actions>
      </div>
    );
  }
  return (
    <div className="v2-hud v2-hud-body v2-room">
      <Headline sub={"Round " + view.round_id + " results"}>
        {ctx.name(result.imposter_id)} {result.escaped ? "got away" : result.last_word ? "was saved by Last Word" : "was caught"}
      </Headline>
      <div className="v2-room-scroll" ref={scroll}>
        <RoomResults view={view} />
        <BountyNote view={view}/>
        <CardsReplay view={view} who={ctx.who}/>
      </div>
      {more && (
        <button type="button" className="v2-more" onClick={() => scroll.current?.scrollBy({ top: scroll.current.clientHeight * 0.8, behavior: "smooth" })}>
          More below
        </button>
      )}
      <Actions>
        {view.is_host ? <GameButton disabled={ctx.busy} onClick={()=>ctx.send("punish")}>Continue</GameButton> :
          <p className="v2-line">Waiting for {ctx.name(view.host_id)} to continue.</p>}
        {view.reporting && (view.reporting.my_reports === null ?
          <GameButton variant="secondary" disabled={ctx.busy} onClick={ctx.report}>Report a rule violation</GameButton> :
          <p className="v2-line" role="status">Report submitted.</p>)}
      </Actions>
    </div>
  );
}

export function RoundEnd({ctx}: {ctx: V2Ctx}) {
  const {view}=ctx;
  const seats=seatOrder(ctx.players,view.my_id).filter(p=>p.id!==view.my_id);
  // The room's results and Drink or Dare sit over a dimmed table.
  const dim = view.phase==="last_word" || view.phase==="punishment" || (view.phase==="results" && (ctx.roomSeen || !view.result?.outcomes.some(o=>o.player_id===view.my_id && o.outcome)));
  return <Table players={seats} dim={dim}>
    {view.phase==="last_word" ? <LastWord ctx={ctx}/> :
      view.phase==="punishment" ? <DrinkOrDare ctx={ctx}/> :
      view.phase==="rankings" ? <div className="v2-hud v2-hud-body">
        <Headline>The standings</Headline>
        <Actions><p className="v2-line">Tap the trophy to see the scores.</p></Actions>
      </div> : <Results ctx={ctx}/>}
  </Table>;
}
