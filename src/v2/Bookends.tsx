import { useState, type CSSProperties, type ReactNode } from "react";
import { Art, GameButton, V2Root, Actions, RingButton, Plaque, Drawer } from "./hud";
import { Table } from "./Table";
import { Mystery } from "./Mystery";
import { LOOKS } from "./looks";
import type { View } from "../types";
import { Portrait } from "./RoundEnd";

export function Home({host,join,help}: {host:()=>void;join:()=>void;help:()=>void}) {
  return <V2Root className="v2-app">
    <Mystery>{line => (
      <div className="v2-hud v2-home">
        <div className="v2-home-help"><RingButton label="How to play" icon="help" onClick={help}/></div>
        <h1 aria-label="IMPOSTER">{[..."IMPOSTER"].map((c,i)=><span key={i} aria-hidden="true" style={{"--n":i} as CSSProperties}>{c}</span>)}</h1>
        <p>Find the one who doesn’t know the word.</p>
        <Actions>
          {line}
          <GameButton onClick={host}>Host party</GameButton>
          <GameButton variant="secondary" onClick={join}>Join party</GameButton>
        </Actions>
      </div>
    )}</Mystery>
  </V2Root>;
}

export function LookPicker({ selected, choose, view }: {selected: string; choose:(look:string)=>void; view?: View}) {
  return <div className="look-picker" role="group" aria-label="Pick your look">
    {!view && <img className="chosen-look" src={"/art/v2/"+(selected||"fan")+"-seat.webp"} alt={selected || "A free look"}/>}
    <div className="look-list">
      {LOOKS.map(look=>{
        const taken = view?.players.find(p=>!p.left && p.id!==view.my_id && p.look===look);
        return <button key={look} type="button" aria-label={look+(taken ? " · "+taken.name : "")}
          disabled={!!taken} aria-pressed={selected===look} onClick={()=>choose(look)}>
          <img src={"/art/v2/"+look+"-portrait.webp"} alt=""/>
        </button>;
      })}
    </div>
    {view && <p className="look-name">{selected ? <>Your look: <b>{selected}</b></> : "Pick a free look."}</p>}
    {!view && <p>{selected ? "If it’s taken, choose again at the table." : "Pick a look or let us choose one."}</p>}
  </div>;
}

export function Finale({view,story,restart,leave,logs,busy}: {
  view:View;story:()=>void;restart:()=>void;leave:()=>void;logs:ReactNode;busy:boolean;
}) {
  const [scores,setScores]=useState(false);
  const complete=view.phase==="session_complete";
  const sorted=[...view.players].sort((a,b)=>b.points-a.points || a.name.localeCompare(b.name));
  const winners=sorted.filter(p=>complete ? view.score_session.winner_ids.includes(p.id) : p.points===sorted[0]?.points);
  const names=winners.map(p=>p.name).join(" & ");
  return <V2Root className="v2-app">
    <div className="v2-finale">
      <div className="v2-final-bar">
        <span role="heading" aria-level={2}>{complete ? "Session "+view.score_session.number+" complete" : "That’s a wrap."}</span>
        <RingButton icon="trophy" label="Standings" onClick={()=>setScores(true)}/>
      </div>
      <h1>{names} {winners.length===1?"takes":"take"} the night</h1>
      <p>{complete ? `Target reached · ${view.score_session.target} points` : `${view.name} · Final standings`}</p>
      <div className="v2-champions">
        {winners.map(p=><Art key={p.id} name={p.look+"-cheer"} alt={p.name}/>)}
      </div>
      <Art className="v2-podium-art" name="end-podium"/>
      <Plaque>{winners[0]?.points} points</Plaque>
      <Actions>
        {!!view.cards?.story?.plays.length && <GameButton onClick={story}>Story of the night</GameButton>}
        {complete && view.is_host && <GameButton disabled={busy} onClick={restart}>Start next session</GameButton>}
        <GameButton variant="secondary" disabled={busy} onClick={leave}>{!complete?"Back to home":view.is_host?"End party":"Leave party"}</GameButton>
        {complete && <p>{view.is_host ? "Next session starts at 0. Players stay connected." :
          `Waiting for ${view.players.find(p=>p.id===view.host_id)?.name ?? "the host"} to start the next session.`}</p>}
        {view.is_host && logs}
      </Actions>
    </div>
    <Drawer title="Final standings" open={scores} onClose={()=>setScores(false)}>
      <ol className="v2-standings standings">{sorted.map(p=><li key={p.id}>
        <Portrait player={p}/><span>{p.name}{p.left?" · Left":""}</span><b>{p.points}</b>
      </li>)}</ol>
    </Drawer>
  </V2Root>;
}
