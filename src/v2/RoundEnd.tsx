import { useEffect, useState } from "react";
import { BountyNote, CardsReplay } from "../cards/Results";
import { RoundScores } from "../round-score";
import type { Player } from "../types";
import { Actions, Art, Clipping, GameButton, Headline, KraftSlip } from "./hud";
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

function Results({ctx}: {ctx: V2Ctx}) {
  const { view } = ctx;
  const result = view.result!;
  const mine = result.outcomes.find(o => o.player_id === view.my_id);
  const before = mine?.score_recap?.before ?? result.score.before;
  const change = result.score.after - before;
  if (!ctx.roomSeen && mine?.outcome) return (
    <div className="v2-hud v2-hud-body v2-recap">
      <Headline sub={"Round " + view.round_id}>{ctx.outcome(mine.outcome, result.cast?.my_role).headline}</Headline>
      <div className="v2-personal">
        <Art name={"result-" + mine.outcome + "-sm"} />
        <Clipping>
          <h2>{change > 0 ? "+" : ""}{change} {Math.abs(change) === 1 ? "point" : "points"}</h2>
          <p>{before} → {result.score.after} · First to {view.score_session.target}</p>
          {mine.score_recap?.lines.map((line,i) => <p key={i}><span>{line.label}</span> {line.points>0?"+":""}{line.points}</p>)}
        </Clipping>
      </div>
      <Actions><GameButton onClick={ctx.seeRoom}>See the room</GameButton></Actions>
    </div>
  );
  return (
    <div className="v2-hud v2-hud-body">
      <Headline sub={ctx.name(result.imposter_id) + (result.escaped ? " got away" : " caught")}>Round {view.round_id} results</Headline>
      <div className="v2-book" tabIndex={0}>
        <div className="v2-paper everyone-results round-results-scores">
          <RoundScores result={result} players={view.players} viewer={view.my_id} avatar={p=>p && <Portrait player={p}/>} />
          {!result.accused_id && <p>No one was accused.</p>}
          <p>Secret word <strong>{result.word}</strong></p>
          {result.cast?.decoy_word && <p>Decoy word <strong>{result.cast.decoy_word}</strong></p>}
          {result.definition && <details><summary>Word meaning</summary>{result.definition}</details>}
        </div>
        <BountyNote view={view}/>
        <CardsReplay view={view} who={ctx.who}/>
      </div>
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

function Choice({ ctx }: { ctx: V2Ctx }) {
  const {view, busy, send} = ctx;
  const turn = view.punishment!;
  const mine = turn.player_id === view.my_id;
  const recipient = ctx.players.find(p=>p.id===turn.player_id);
  const giver = ctx.players.find(p=>p.id===turn.giver_id);
  const canSwap = ctx.players.some(p=>p.connected && p.id!==turn.player_id && p.id!==turn.giver_id);
  return <div className="v2-hud v2-hud-body">
    <Headline sub={"Turn " + turn.turn + " of " + turn.total}>Drink or Dare</Headline>
    <div className="v2-turn">
      {recipient && <Portrait player={recipient}/>}
      {turn.choice === "dare" && giver && <Portrait player={giver}/>}
      <KraftSlip>{!turn.choice ? mine ? "Your choice" : ctx.name(turn.player_id)+" is choosing"
        : turn.choice === "drink" ? ctx.name(turn.player_id)+" chose Drink"
        : giver?.connected ? giver.name+" gives "+ctx.name(turn.player_id)+" a dare." : "Waiting for the dare giver"}</KraftSlip>
    </div>
    <Actions>
      {!turn.choice && mine && <div className="v2-choices">
        {(["drink","dare"] as const).map(choice=><button key={choice} disabled={busy} onClick={()=>send("choice",choice)}>
          <Art name={"prop-"+choice+"-sm"}/>{choice==="drink"?"Drink":"Dare"}
        </button>)}
      </div>}
      {mine && turn.choice && <GameButton disabled={busy} onClick={()=>send("done")}>Done</GameButton>}
      <div className="v2-tools">
        {view.is_host && turn.choice === "dare" && canSwap && <GameButton variant="secondary" disabled={busy} onClick={()=>send("reassign",turn.turn)}>Swap giver</GameButton>}
        {(mine || view.is_host) && <GameButton variant="secondary" disabled={busy} onClick={()=>send("skip",turn.turn)}>Skip</GameButton>}
      </div>
    </Actions>
  </div>;
}

export function RoundEnd({ctx}: {ctx: V2Ctx}) {
  const {view}=ctx;
  const seats=seatOrder(ctx.players,view.my_id).filter(p=>p.id!==view.my_id);
  return <Table players={seats} dim={view.phase==="last_word"}>
    {view.phase==="last_word" ? <LastWord ctx={ctx}/> :
      view.phase==="punishment" ? <Choice ctx={ctx}/> :
      view.phase==="rankings" ? <div className="v2-hud v2-hud-body">
        <Headline>The standings</Headline>
        <Actions><p className="v2-line">Tap the trophy to see the scores.</p></Actions>
      </div> : <Results ctx={ctx}/>}
  </Table>;
}
