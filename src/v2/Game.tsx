import { play } from "../sound";
import { TimerRing } from "./TimerRing";
import { LookPicker } from "./Bookends";
import { CastLineup } from "../full-cast";
import { Portrait, RoundEnd } from "./RoundEnd";
import { WantedPoster, StandingTags } from "../cards/Results";
// The 2.0 game screens on the Table (DEV-PLAN.md M3): lobby, discussion,
// voting and the verdict. App.tsx still owns the game state and actions and
// hands them over in a V2Ctx; pieces with card or clue logic (the clue board,
// ballot cards, Cold Feet, Your cards) are the existing components, restyled
// to match the table.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { CastRole, Player, RoundOutcome, View } from "../types";
import { CAST, baitDecoy } from "../full-cast";
import { ROUND_RULES } from "../round-rules";
import { BallotCardSlot, ballotCardReady, ColdFeet, noteCount, PlaysStrip, PublicNotes, type BallotCard, type Who } from "../cards/Round";
import { signed } from "../round-score";
import { card } from "../cards/catalog";
import {
  Actions,
  Art,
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
import { seatOrder } from "./seats";
import { lookArt, preloadLooks, useManifest } from "./art";
import { isLook, type Look } from "./looks";
import { Draw, Roles, RuleTakeover, TopicChosen, TopicVote } from "./Opening";

export const V2_PHASES = new Set([
  "lobby",
  "rule_reveal",
  "topic_voting",
  "topic_results",
  "topic_chosen",
  "draw",
  "roles",
  "discussion",
  "voting",
  "last_word", "results", "rankings", "punishment",
  "result_reveal",
]);

export interface V2Ctx {
  view: View;
  /** Players still in the party. */
  players: Player[];
  me?: Player;
  busy: boolean;
  send: (kind: string, value?: unknown) => void;
  name: (id: string | null | undefined) => string;
  who: Who;
  roomSeen: boolean;
  seeRoom: () => void;
  report: () => void;
  /** Existing screens and sheets, opened from the 2.0 HUD. */
  openHelp: () => void;
  askLeave: () => void;
  openHand: () => void;
  editClue: (turn: number) => void;
  /** Host settings for the lobby drawer (existing controls). */
  hostSettings: ReactNode;
  board: ReactNode;
  kickoff: ReactNode;
  invite: () => void;
  recheck: () => void;
  /** Check my card: the role screen is open again, over whatever phase it is. */
  reviewing: boolean;
  endReview: () => void;
  closeSecret: () => void;
  paused: boolean;
  skipRound: () => void;
  canSkipRound: boolean;
  /** Disconnected players, as the current screens show them. */
  connection: ReactNode;
  confirmOpenVote: boolean;
  setConfirmOpenVote: (on: boolean) => void;
  ballot: {
    vote: string;
    setVote: (id: string) => void;
    bet: number;
    setBet: (stake: number) => void;
    accomplice: string | null;
    setAccomplice: (id: string | null) => void;
    decoy: string | null;
    setDecoy: (id: string | null) => void;
    card: BallotCard | null;
    setCard: (card: BallotCard | null) => void;
    lock: (value: Record<string, unknown>) => void;
  };
  outcome: (o: RoundOutcome, role?: CastRole | null) => { headline: string; stamp: string; good: boolean };
  /** True while the role seal is held: the app blocks screenshots. */
  onPeek: (peeking: boolean) => void;
  removePlayer: (player: Player) => void;
  /** Still reading a drawn card while the table has moved on to roles. */
  drawPending: boolean;
  /** The private role card: the app owns concealment (page hide, screenshots). */
  role: {
    revealed: boolean;
    /** The role was shown; the word or hint comes next. */
    seen: boolean;
    reveal: () => void;
    seeWord: () => void;
    hide: () => void;
  };
}

export function V2Game({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const [help, setHelp] = useState(false);
  const [board,setBoard] = useState(false);
  // The disconnect strip can wrap; the headline starts below its real height.
  const strip = useRef<HTMLDivElement>(null);
  const connected = !ctx.connection;
  useLayoutEffect(() => {
    const el = strip.current;
    const root = el?.closest<HTMLElement>(".v2-app");
    if (!el || !root) return;
    const measure = () => root.style.setProperty("--strip", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [connected]);
  const [roster, setRoster] = useState(false);
  const [gear, setGear] = useState(false);
  const [standings, setStandings] = useState(view.phase === "rankings");
  const [peek, setPeek] = useState(false);
  const peeking = (on: boolean) => {
    if(on) play("file");
    setPeek(on);
    ctx.onPeek(on);
  };
  const topic = view.catalog.find((t) => t.id === view.topic_vote?.selected_topic)?.name;
  const round = `Round ${view.round_id}`;
  const drawing = view.phase === "draw" || (view.phase === "roles" && ctx.drawPending);
  const endLabels: Record<string,string> = {
    last_word: "Last Word", results: "Results", punishment: "Drink or Dare", rankings: "Standings",
  };
  const label: ReactNode = endLabels[view.phase] ? round + " · " + endLabels[view.phase] :
    view.phase === "lobby"
      ? `${view.name} · ${ctx.players.length}\u00a0of\u00a012`
      : view.phase === "discussion"
        ? <>{round} · Turn {view.clue_turn || 1}{topic && <small className="v2-topbar-sub">{topic}</small>}</>
        : view.phase === "voting"
          ? `${round} · Voting`
          : view.phase === "result_reveal"
            ? `${round} · Verdict`
            : drawing
              ? `${round} · Draw`
              : view.phase === "roles"
                ? `${round} · Your role`
                : view.phase === "rule_reveal"
                  ? `${round} · Round rule`
                  : `${round} · Topic`;
  // The seal holds your role once you have seen it and readied.
  const seal = view.private_role && !ctx.reviewing && !(view.phase === "roles" && !view.role_ready) && !drawing ? <RoleSeal onPeek={peeking} /> : undefined;
  const screen = ctx.reviewing ? <Roles ctx={ctx} review /> : ctx.paused ? (
    <Table players={ctx.players.filter(p => p.id !== view.my_id)} dim
      stage={<div className="v2-pause"><span className="v2-pause-plaque"><Art name="kit-plaque" /><b>Paused</b></span></div>}>
      <div className="v2-hud v2-hud-body">
        <Headline sub={view.pause_reason}>A little pause.</Headline>
        <Actions>
          {view.is_host ? <>
            <GameButton disabled={ctx.busy || view.pause_reason?.startsWith("A player left.") || ctx.players.some(p => !p.connected)}
              onClick={() => ctx.send("resume")}>Resume round</GameButton>
            <GameButton variant="secondary" onClick={ctx.skipRound}>Skip round</GameButton>
          </> : <p className="v2-line">Waiting for the host.</p>}
        </Actions>
      </div>
    </Table>
  ) : endLabels[view.phase] ? <RoundEnd ctx={ctx}/> :
    view.phase === "lobby" ? (
      <Lobby ctx={ctx} />
    ) : drawing && view.cards ? (
      <Draw ctx={ctx} />
    ) : view.phase === "roles" ? (
      <Roles ctx={ctx} />
    ) : view.phase === "rule_reveal" ? (
      <RuleTakeover ctx={ctx} />
    ) : view.phase === "topic_voting" ? (
      <TopicVote ctx={ctx} key={`${view.id}-${view.round_id}`} />
    ) : view.phase === "topic_results" || view.phase === "topic_chosen" ? (
      <TopicChosen ctx={ctx} />
    ) : view.phase === "discussion" ? (
      <Discussion ctx={ctx} onBoard={() => setBoard(true)} />
    ) : view.phase === "voting" ? (
      <Voting ctx={ctx} onBoard={() => setBoard(true)} />
    ) : (
      <Verdict ctx={ctx} />
    );
  return (
    <V2Root className="v2-app">
      {view.phase === "lobby" && <h1 className="v2-sr">{view.name}</h1>}
      {screen}
      {view.reveal && <TimerRing remaining={view.reveal.remaining_ms} total={view.reveal.total_ms} label="Next" />}
      <div className="v2-hud v2-hud-top">
        <TopBar
          label={view.is_host ? <button className="v2-roster-button" aria-label="Players" onClick={() => {ctx.closeSecret(); setRoster(true);}}>{label}</button> : label}
          onStandings={view.score_session.started ? () => {ctx.closeSecret(); setStandings(true);} : undefined}
          onHelp={() => {ctx.closeSecret(); setHelp(true);}}
          onGear={view.is_host ? () => {ctx.closeSecret(); setGear(true);} : undefined}
          seal={seal}
        />
        {ctx.connection && <div className="v2-connection" ref={strip}>{ctx.connection}</div>}
        {peek && <RolePeek ctx={ctx} />}
      </div>
      {["discussion","voting"].includes(view.phase) && <>
        <Drawer title="Clue board" open={board} onClose={()=>setBoard(false)}><div onClick={e=>{if((e.target as HTMLElement).closest(".clue-edit")) setBoard(false);}}>{ctx.board}</div></Drawer>
      </>}
      <Drawer open={standings} title="Standings" onClose={() => setStandings(false)}
        footer={view.phase === "rankings" && <div className="v2-drawer-foot">
          {view.is_host ? <GameButton disabled={ctx.busy} onClick={() => ctx.send("next")}>Next round</GameButton> :
            <p className="v2-line">Waiting for {ctx.name(view.host_id)} to start the next round.</p>}
        </div>}>
        <Standings ctx={ctx} />
        {view.phase==="rankings" && view.is_host && <>
          {ctx.kickoff}
          <GameButton variant="secondary" onClick={()=>{setStandings(false);ctx.askLeave();}}>End party</GameButton>
        </>}
      </Drawer>
      {view.is_host && <Drawer side="left" title={"Players · " + ctx.players.length + " of 12"} open={roster} onClose={() => setRoster(false)}
        footer={<GameButton onClick={() => {setRoster(false); ctx.invite();}}>Show invitation</GameButton>}>
        <ul className="v2-people">
          {view.players.map(p => <li key={p.id}>
            <Portrait player={p}/><span>{p.name}<small>{p.left ? "Left" : !p.connected ? "Reconnecting…" : p.id === view.my_id ? "Host" : "Connected"}</small></span>
            {p.id !== view.my_id && !p.left && ["lobby","rule_reveal","topic_voting","topic_results","topic_chosen","draw"].includes(view.phase) && (
              <button disabled={ctx.busy} aria-label={"Manage "+p.name} onClick={() => ctx.removePlayer(p)}>Remove</button>
            )}
          </li>)}
        </ul>
        <p className="v2-line">Players can be removed before roles are dealt.</p>
      </Drawer>}
      <Drawer open={gear && view.is_host} title={view.phase === "lobby" ? "Session settings" : "Round settings"} onClose={() => setGear(false)}>
        <GameButton variant="secondary" onClick={() => {setGear(false);setRoster(true);}}>Players</GameButton>
        {view.phase === "lobby" && <fieldset className="v2-targets" disabled={ctx.busy || view.score_session.started}>
          <legend>Points to win</legend>
          {[10,15,20,25,30].map(n => <button key={n} aria-pressed={n===view.score_session.target} onClick={()=>ctx.send("session_target",n)}>{n}</button>)}
        </fieldset>}
        <div onClick={e=>{if ((e.target as HTMLElement).closest(".button")) setGear(false);}}>{ctx.hostSettings}</div>
        <div className="v2-drawer-foot">
          {ctx.canSkipRound && <GameButton variant="secondary" onClick={()=>{setGear(false);ctx.skipRound();}}>Skip round</GameButton>}
          {["discussion","voting","roles"].includes(view.phase) && !view.paused && (
            <GameButton variant="secondary" onClick={() => { setGear(false); ctx.send("pause"); }}>
              Pause the round
            </GameButton>
          )}
          <GameButton variant="secondary" onClick={() => { setGear(false); ctx.askLeave(); }}>
            End party
          </GameButton>
        </div>
      </Drawer>
      <Sheet open={help} paper title="How to play" onClose={() => setHelp(false)}>
        <ol className="v2-rules">
          <li>Check your secret role. Most players get the word; the Imposter only gets a hint.</li>
          <li>Give clues and talk it out, without saying the word.</li>
          <li>Tap Ready to vote when you finish talking. The host opens voting.</li>
          <li>Vote in secret. Back your read with a bet if you like.</li>
        </ol>
        {ctx.players.length >= 3 && <CastLineup players={ctx.players.length}/>}
        <div className="v2-sheet-actions">
          {seal && <GameButton variant="secondary" onClick={()=>{setHelp(false);ctx.recheck();}}>Check my card</GameButton>}
          <GameButton variant="secondary" onClick={() => { setHelp(false); ctx.openHelp(); }}>
            Full rules
          </GameButton>
          {!view.is_host && (
            <GameButton variant="secondary" onClick={() => { setHelp(false); ctx.askLeave(); }}>
              Leave party
            </GameButton>
          )}
        </div>
      </Sheet>
    </V2Root>
  );
}

/** The others at the table, in seat order, with their looks. */
function useSeats(ctx: V2Ctx, tag: (p: Player, order: number) => Partial<TablePlayer>): TablePlayer[] {
  const others = seatOrder(ctx.players, ctx.view.my_id).filter((p) => p.id !== ctx.view.my_id);
  return others.map((p, i) => ({ id: p.id, name: p.name, look: p.look, ...tag(p, i) }));
}

/** A name cut to fit a list of several; the full name is on the seat. */
const brief = (name: string) => (name.length > 16 ? name.slice(0, 15).trimEnd() + "…" : name);

/** Names, bold, up to four; past that the first three and how many more.
 *  A longer list, or long names, show two, so the line stays short. */
function Names({ ids, name }: { ids: string[]; name: (id?: string | null) => string }) {
  const long = ids.slice(0, 4).reduce((n, id) => n + name(id).length, 0) > 32;
  const most = long || ids.length > 4 ? 2 : 3;
  const shown = ids.length > most + 1 ? ids.slice(0, most) : ids;
  return (
    <>
      {shown.map((id, i) => <span key={id}>{i > 0 ? ", " : ""}<b>{shown.length > 1 ? brief(name(id)) : name(id)}</b></span>)}
      {ids.length > shown.length && <> and {ids.length - shown.length} more</>}
    </>
  );
}

function YourCards({ ctx, nudge = false }: { ctx: V2Ctx; nudge?: boolean }) {
  const hand = ctx.view.cards?.mine.hand ?? [];
  // Cards that play now, outside the ballot (those ride with the vote).
  const playable = nudge && hand.some((h) => h.playable && !card(h.id)?.windows.includes("ballot"));
  if (!ctx.view.cards?.active) return null;
  return (
    <CardsTray
      open={false}
      onOpenChange={(open) => open && ctx.openHand()}
      count={hand.length}
      nudge={playable}
      peek={hand.length ? hand.slice(0, 3).map((h) => <span key={h.id} style={{backgroundImage:"url(/art/v2/card-back-sm.webp)",backgroundSize:"cover"}} className={`v2-card-top${h.playable ? " playable" : ""}`} />)
        : <span className="v2-tray-empty">No cards yet. Draw one before a round.</span>}
    >
      {null}
    </CardsTray>
  );
}

/** Card plays and public notes on one line, so they never push into the felt.
 *  Tapping it opens them all. */
function CardLine({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const [open, setOpen] = useState(false);
  const notes = noteCount(view);
  const plays = view.cards?.active ? view.cards.plays.length : 0;
  if (!notes && !plays) return null;
  return (
    <>
      <div className="v2-old v2-notes v2-cardline">
        <PlaysStrip view={view} who={ctx.who} />
        <PublicNotes view={view} who={ctx.who} />
        <button type="button" onClick={() => setOpen(true)} aria-label={`See all cards played (${plays}) and notes (${notes})`}>See all</button>
      </div>
      {createPortal(<Drawer title="Cards on the table" open={open} onClose={() => setOpen(false)}>
        <div className="v2-old v2-cardlist">
          <PlaysStrip view={view} who={ctx.who} />
          <PublicNotes view={view} who={ctx.who} />
        </div>
      </Drawer>, document.querySelector(".v2-app") ?? document.body)}
    </>
  );
}

/** Clue slips on the felt: yours first, then as many as fit. The rest are one
 *  tap away on the Clue board, never cut through the middle of a line. */
function ClueSlips({ mine, slips, onBoard }: { mine: ReactNode; slips: { id: string; name: string; text: string }[]; onBoard: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(0);
  const fit = () => {
    const el = box.current;
    const stage = el?.closest<HTMLElement>(".v2-stage");
    if (!el || !stage) return;
    const all = Array.from(el.querySelectorAll<HTMLElement>("[data-slip]"));
    const more = el.querySelector<HTMLElement>(".v2-slip-more");
    all.forEach((s) => (s.style.display = ""));
    if (more) more.style.display = "none";
    const css = getComputedStyle(stage);
    const room = stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    const bottom = () => Array.from(el.children).reduce((n, c) => Math.max(n, (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight), 0) - el.offsetTop;
    let left = all.length;
    if (bottom() > room && more) {
      more.style.display = "";
      while (left > 0 && bottom() > room) all[--left].style.display = "none";
      // Not even one fits: the headline already links to the Clue board.
      if (!left) more.style.display = "none";
    }
    setHidden(all.length - left);
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const stage = box.current?.closest(".v2-stage");
    if (!stage) return;
    const watch = new ResizeObserver(fit);
    watch.observe(stage);
    return () => watch.disconnect();
  }, []);
  return (
    <div className="v2-slips" ref={box}>
      {mine}
      {slips.map((s) => (
        <span key={s.id} data-slip="" className="v2-slip">{s.name}: {s.text}</span>
      ))}
      <button type="button" className="v2-slip-more" onClick={onBoard}>+{hidden} more on the Clue board</button>
    </div>
  );
}

function RolePeek({ ctx }: { ctx: V2Ctx }) {
  const r = ctx.view.private_role;
  if (!r) return null;
  const cast = r.role ? CAST[r.role] : null;
  return (
    <div className="v2-peek" aria-live="polite">
      <Clipping>
        <h2>{cast ? cast.name : r.imposter ? "Imposter" : "Civilian"}</h2>
        <p className="v2-peek-side">{(cast?.side ?? (r.imposter ? "imposter" : "civilian")) === "imposter" ? "Imposter side" : "Civilian side"}</p>
        <p className="v2-peek-word">
          {r.imposter ? "Hint" : r.role === "decoy" && !baitDecoy(ctx.players.length) ? "Your decoy word" : "Your word"}: <b>{r.clue}</b>
        </p>
      </Clipping>
    </div>
  );
}

function Standings({ ctx }: { ctx: V2Ctx }) {
  const manifest = useManifest();
  const sorted = [...ctx.view.players].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  return (
    <>
      <p className="v2-line">First to {ctx.view.score_session.target} points</p>
      <div className="v2-podium" aria-hidden="true">
        {[sorted[1],sorted[0],sorted[2]].map(p=>p && <Art key={p.id} name={p.look+"-portrait"} alt={p.name}/>)}
      </div>
      <ol className="v2-standings standings">
        {sorted.map((p) => {
          const art = isLook(p.look) ? lookArt(p.look, "portrait", manifest) : null;
          return (
            <li key={p.id} className={p.id === ctx.view.my_id ? "mine" : undefined}>
              {art ? <img src={art} alt={p.name} /> : <span className="v2-portrait-blank" />}
              <span>{p.name}{p.left && " · Left"}<StandingTags cards={ctx.view.cards} id={p.id}/></span>
              <b>{p.points}</b>
            </li>
          );
        })}
      </ol>
      <WantedPoster view={ctx.view} who={ctx.who}/>
      <ComebackNote ctx={ctx} />
    </>
  );
}

/** What makes an Underdog, from the host's numbers (MECHANICS.md §7). The
 *  engine sends no standing when cards couldn't run next round. */
function ComebackNote({ ctx }: { ctx: V2Ctx }) {
  const s = ctx.view.cards?.on ? ctx.view.cards.standing : null;
  if (!s || s.gap == null) return null;
  // Scored rounds this session, not the round number on screen, which keeps
  // counting across sessions and skipped rounds.
  const wait = s.starts_in ?? 0;
  if (wait > 0)
    return (
      <p className="v2-comeback">
        <b>Underdogs start in {wait} round{wait === 1 ? "" : "s"}</b>: anyone {s.gap} or more points under the Leader.
      </p>
    );
  return (
    <details className="v2-comeback">
      <summary><span><b>Underdogs</b> are {s.gap} or more points under the Leader.</span></summary>
      <ul>
        <li>They draw free.</li>
        <li>They can bet 3. A winning bet pays +1 more.</li>
        <li>Lose a bet bigger than your points? Drink or Dare.</li>
      </ul>
    </details>
  );
}

/* ---------- Lobby ---------- */

function Lobby({ ctx }: { ctx: V2Ctx }) {
  const { view, players, me } = ctx;
  const [picking, setPicking] = useState(false);
  const notReady = players.filter((p) => !p.ready || !p.connected).length;
  const short = Math.max(0, 3 - players.length);
  const seats = useSeats(ctx, (p) => ({
    tag: (
      <NameTag
        name={p.name}
        sub={p.id === view.host_id ? "Host" : !p.connected ? "Reconnecting…" : p.ready ? "Ready" : "Not ready"}
        ring={!p.connected ? "grey" : p.ready || p.id === view.host_id ? "lime" : undefined}
      />
    ),
  }));
  const headline = short ? `Invite ${short} more` : notReady ? "Waiting for everyone" : "Everyone's ready";
  return (
    <Table
      players={seats}
      stage={
        <div className="v2-stack">
          <Plaque>First to {view.score_session.target} points</Plaque>
          <div className="v2-lobby-buttons">
            <button onClick={() => setPicking(true)}>
              {me && <img className="v2-portrait" src={"/art/v2/"+me.look+"-portrait.webp"} alt=""/>}My look
            </button>
            {view.is_host && <button onClick={ctx.invite}>＋ Invite</button>}
          </div>
          {view.random_rules && <p className="v2-line">The round rule comes before topic voting.</p>}
        </div>
      }
    >
      <div className="v2-hud v2-hud-body">
        <Headline sub={view.is_host ? `Hosting on ${view.wifi}` : `Waiting for ${ctx.name(view.host_id)} to start`}>{headline}</Headline>
        <Actions>
          {view.is_host ? (
            view.deck_status?.reason ? (
              <p className="v2-line">The word deck needs more topics. Open settings.</p>
            ) : (
              <>
                {(short > 0 || notReady > 0) && (
                  <p className="v2-line">{short ? `${short} more to start` : `${notReady} not ready`}</p>
                )}
                <GameButton disabled={ctx.busy || short > 0 || notReady > 0} onClick={() => ctx.send("start")}>
                  Start the session
                </GameButton>
              </>
            )
          ) : (
            <GameButton
              variant={me?.ready ? "secondary" : "primary"}
              disabled={ctx.busy}
              onClick={() => ctx.send("ready", !me?.ready)}
            >
              {me?.ready ? "You're ready ✓ · Tap to undo" : "I'm ready"}
            </GameButton>
          )}
        </Actions>
      </div>
      <Sheet title="Pick your look" open={picking} onClose={()=>setPicking(false)}>
        <LookPicker view={view} selected={me?.look ?? ""} choose={look=>{setPicking(false);ctx.send("look",look);}}/>
      </Sheet>
    </Table>
  );
}

/* ---------- Discussion ---------- */

function Discussion({ ctx, onBoard }: { ctx: V2Ctx; onBoard: () => void }) {
  const { view } = ctx;
  const order = view.speaking_order ?? [];
  const turn = view.clue_turn || 1;
  const rule = view.round_rule ?? "classic";
  const nonverbal = rule === "act_it" || rule === "sound_only";
  const latest = (id: string) =>
    (view.clues ?? []).filter((c) => c.player_id === id).sort((a, b) => b.turn - a.turn)[0];
  const performed = (id: string) => (view.performed ?? []).some((c) => c.player_id === id && c.turn === turn);
  // Speech is face to face. Advance the cue on logged clues or performances,
  // without imposing a clock or requiring anyone to log a clue.
  const pending = order.filter(id => !view.vote_ready?.ready_ids.includes(id) &&
    !(nonverbal ? performed(id) : latest(id)?.turn === turn));
  const speaker = pending[0];
  const next = ctx.players.find(p => p.id === pending[1])?.look;
  useEffect(() => {
    if (isLook(next)) preloadLooks([next], ["talk"]);
  }, [next]);
  const waiting = view.vote_ready?.waiting_ids ?? [];
  const seats = useSeats(ctx, (p) => ({
    pose: p.id === speaker ? "talk" : "seat",
    tag: (
      <NameTag
        name={p.name}
        order={order.includes(p.id) ? order.indexOf(p.id) + 1 : undefined}
        ring={!p.connected ? "grey" : p.id === speaker || view.vote_ready?.ready_ids.includes(p.id) ? "lime" : undefined}
        sub={!p.connected ? "Reconnecting…" : nonverbal && performed(p.id) ? "Performed" : undefined}
      />
    ),
  }));
  // Your own clue is on your editable slip, not repeated here.
  const slips = ctx.players
    .filter((p) => !(!nonverbal && p.id === view.my_id))
    .map((p) => ({ p, c: latest(p.id) }))
    .filter(({ c }) => c);
  const mine = (view.clues ?? []).find((c) => c.player_id === view.my_id && c.turn === turn);
  const owed = view.cards?.owed ?? [];
  const sub = nonverbal
    ? rule === "sound_only"
      ? "Sounds for clues. Talking for discussion."
      : "Silent actions for clues. Talking for discussion."
    : rule !== "classic"
      ? ROUND_RULES[rule].instruction
      : view.is_host
        ? "Vote once everyone’s ready."
        : `${ctx.name(view.host_id)} opens the vote.`;
  return (
    <Table
      players={seats}
      stage={
        <ClueSlips onBoard={onBoard} slips={slips.map(({ p, c }) => ({ id: p.id, name: p.name, text: c!.text }))} mine={<>
          {!nonverbal && !view.paused && (
            <button type="button" className="v2-slip v2-slip-button" aria-label={(mine?"Edit my clue for turn ":"Add clue for turn ")+turn} disabled={ctx.busy} onClick={() => ctx.editClue(turn)}>
              {mine ? `You: ${mine.text}` : `Your clue for turn ${turn}…`}
            </button>
          )}
          {nonverbal && !performed(view.my_id) && (
            <button
              type="button"
              className="v2-slip v2-slip-button"
              disabled={ctx.busy || view.paused}
              onClick={() => ctx.send("performed", { turn, performed: true })}
            >
              Mark my turn performed
            </button>
          )}
        </>} />
      }
    >
      <div className="v2-hud v2-hud-body">
        {/* The Clue board link lives in the headline, clear of every seat tag. */}
        <Headline sub={<>{sub} <button type="button" className="v2-sub-link" onClick={onBoard}>Clue board</button></>}>Who sounds suspicious?</Headline>
        <Actions tray={!!view.cards?.active}>
          <CardLine ctx={ctx} />
          {waiting.length > 0 && <p className="v2-line v2-wait" role="status">
            {/* A long list would push the felt off a small phone: name the first few. */}
            Not ready to vote: <Names ids={waiting} name={ctx.name} />
          </p>}
          {view.is_host ? (
            <>
              {ctx.confirmOpenVote && owed.length > 0 && (
                <p className="v2-line" role="status">
                  {owed.map(ctx.name).join(", ")} still owes a clue.
                </p>
              )}
              <GameButton
                disabled={ctx.busy || view.paused || waiting.length > 0}
                onClick={() => {
                  // Put on the Spot: an owed clue asks the host once.
                  if (owed.length && !ctx.confirmOpenVote) return ctx.setConfirmOpenVote(true);
                  ctx.send("open_vote", owed.length ? { confirm: true } : null);
                }}
              >
                {ctx.confirmOpenVote && owed.length ? "Open the vote anyway" : "Open the vote"}
              </GameButton>
              <GameButton variant="secondary" disabled={ctx.busy || view.paused} onClick={() => ctx.send("next_clue_turn", view.clue_turn)}>
                Add a clue turn
              </GameButton>
            </>
          ) : (
            <GameButton disabled={ctx.busy || view.paused} variant={view.vote_ready?.mine ? "secondary" : "primary"}
              onClick={() => ctx.send("vote_ready", !view.vote_ready?.mine)}>
              {view.vote_ready?.mine ? "Ready ✓ · Tap to undo" : "Ready to vote"}
            </GameButton>
          )}
        </Actions>
      </div>
      <YourCards ctx={ctx} nudge />
    </Table>
  );
}

/* ---------- Voting ---------- */

/** With the suspect already on the record, a Detective only picks the Accomplice. */
const recordedMode = (mode: PickMode, view: View, detective: boolean): PickMode =>
  detective && view.cards?.active && view.cards.on_record.some((r) => r.player_id === view.my_id) ? "accomplice" : mode;

type PickMode = "suspect" | "accomplice" | "decoy";

function Voting({ ctx, onBoard }: { ctx: V2Ctx; onBoard: () => void }) {
  const { view, ballot } = ctx;
  const role = view.private_role?.role;
  const crew = role === "imposter" && !baitDecoy(ctx.players.length);
  const detective = role === "detective";
  const cleared = detective ? view.private_role?.cleared_id ?? null : null;
  const [mode, setMode] = useState<PickMode>(crew ? "accomplice" : "suspect");
  const picking: PickMode = recordedMode(mode, view, detective);
  const [cardSheet, setCardSheet] = useState(false);
  // On the Record already locked this suspect, so the ballot carries it. It
  // binds everyone but the Imposter (game.rs "vote").
  const recorded = view.private_role?.imposter
    ? null
    : (view.cards?.active && view.cards.on_record.find((r) => r.player_id === view.my_id)?.vote) || null;
  const suspect = recorded ?? ballot.vote;
  // Ballot cards ride with the vote; they are chosen in a sheet, not on the felt.
  const ballotCards = !!view.cards?.active && view.cards.mine.hand.some((h) => h.playable && card(h.id)?.windows.includes("ballot"));
  const topPayout = view.betting.top_payout ?? 3;
  // An Underdog's winning bet pays +1 more (MECHANICS.md §7).
  const underdog = !!view.cards?.active && view.cards.underdogs.includes(view.my_id);
  const win = (stake: number) => (stake === 3 ? topPayout : stake) + (underdog ? 1 : 0);
  // Losing a bet bigger than your points sends you to Drink or Dare.
  const myPoints = view.players.find((p) => p.id === view.my_id)?.points ?? 0;
  const betTitle = role ? CAST[role].bet : view.private_role?.imposter ? "Bet on your escape" : "Confidence bet";
  const ready = crew ? !!ballot.accomplice && !!ballot.decoy : detective ? !!suspect && !!ballot.accomplice && ballot.accomplice !== suspect : !!suspect;
  const locked = !!view.my_vote;
  const pick = (id: string) => {
    play("tap");
    if (picking === "accomplice") {
      ballot.setAccomplice(id);
      if (crew && ballot.decoy === id) ballot.setDecoy(null);
      if (detective && ballot.vote === id) ballot.setVote("");
      // The Imposter names the accomplice first, then the decoy.
      if (crew && (!ballot.decoy || ballot.decoy === id)) setMode("decoy");
    } else if (picking === "decoy") {
      ballot.setDecoy(id);
      if (ballot.accomplice === id) ballot.setAccomplice(null);
    } else {
      ballot.setVote(id);
      if (detective && ballot.accomplice === id) ballot.setAccomplice(null);
      if (detective && (!ballot.accomplice || ballot.accomplice === id)) setMode("accomplice");
    }
  };
  const seats = useSeats(ctx, (p) => {
    const marks = [
      suspect === p.id && !crew ? (recorded ? "On the record" : "Your suspect") : null,
      ballot.accomplice === p.id ? "Accomplice" : null,
      ballot.decoy === p.id ? "Decoy" : null,
      p.id === cleared ? "Cleared" : null,
    ].filter(Boolean);
    return {
      selected: !!marks.length && p.id!==cleared,
      disabled: ctx.busy || view.paused,
      onTap: locked || p.id === cleared || p.id === recorded || (recorded && !detective) ? undefined : () => pick(p.id),
      tag: (
        <NameTag
          name={p.name}
          sub={marks[0] ?? (!p.connected ? "Reconnecting…" : undefined)}
          // Accomplice picks are lime, the suspect or decoy red, so both read
          // apart even on a crowded table where the labels are hidden.
          ring={p.id === cleared || !p.connected ? "grey" : ballot.accomplice === p.id ? "lime" : (crew ? ballot.decoy === p.id : suspect === p.id) ? "red" : undefined}
        />
      ),
    };
  });
  const heading = locked ? "Your vote is locked" : crew ? "Find your crew" : role === "accomplice" ? "Who takes the fall?" : "Who's the Imposter?";
  // Tags shorten long names on a full table, so the picks are spelled out here.
  const picks = [
    detective && suspect ? `Imposter: ${brief(ctx.name(suspect))}` : null,
    (crew || detective) && ballot.accomplice ? `Accomplice: ${brief(ctx.name(ballot.accomplice))}` : null,
    crew && ballot.decoy ? `Decoy: ${brief(ctx.name(ballot.decoy))}` : null,
  ].filter(Boolean).join(" · ");
  const progress = `${view.vote_count} of ${ctx.players.length} voted`;
  const stillVoting = ctx.players.filter((p) => !p.left && !(view.voted_ids ?? []).includes(p.id)).map((p) => p.id);
  const modes: [PickMode, string][] = crew
    ? [["accomplice", "Your Accomplice"], ["decoy", "The Decoy"]]
    : detective
      ? [["suspect", "The Imposter"], ["accomplice", "The Accomplice"]]
      : [];
  return (
    <Table
      players={seats}
      stage={
        locked ? (
          <div className="v2-stack">
            <KraftSlip>
              {crew && view.betting.my_picks
                ? `Accomplice: ${ctx.name(view.betting.my_picks.accomplice)} · Decoy: ${ctx.name(view.betting.my_picks.decoy)}`
                : `You voted for ${ctx.name(view.my_vote)}`}
            </KraftSlip>
            {view.betting.my_stake ? <p className="v2-line">{betTitle}: {view.betting.my_stake}</p> : null}
            {stillVoting.length > 0 && <p className="v2-line v2-wait" role="status">Still voting: <Names ids={stillVoting} name={ctx.name} /></p>}
            <div className="v2-old">
              <ColdFeet view={view} send={ctx.send} busy={ctx.busy} />
            </div>
          </div>
        ) : (
          <div className="v2-stack">
            {modes.length > 0 && (
              <div className="v2-modes" role="tablist" aria-label="What you're picking">
                {modes.map(([m, text]) => (
                  <button key={m} type="button" role="tab" aria-selected={picking === m} disabled={!!recorded && m === "suspect"} onClick={() => setMode(m)}>
                    <span className={`v2-dot ${m === "accomplice" ? "v2-dot-lime" : "v2-dot-red"}`} aria-hidden="true" />
                    {text}
                  </button>
                ))}
              </div>
            )}
            {role==="imposter" && <p className="v2-line">Escape to score.</p>}
            {role === "accomplice" && <p className="v2-line">Your vote counts like anyone's. An odd vote can give you away.</p>}
            {(cleared || recorded) && (
              <p className="v2-line">
                {cleared && <>Cleared: <b>{brief(ctx.name(cleared))}</b></>}
                {cleared && recorded && " · "}
                {recorded && <>On the Record: <b>{brief(ctx.name(recorded))}</b></>}
              </p>
            )}
            {view.betting.eligible && (
              <>
                <BetChips value={ballot.bet} max={view.betting.max_stake} onChange={ballot.setBet} disabled={ctx.busy || view.paused} />
                <p className="v2-line" aria-live="polite">
                  {view.betting.max_stake === 0
                    ? "Bet up to your points. You have none yet."
                    : ballot.bet > 0
                      ? `${betTitle}: win +${win(ballot.bet)}${underdog ? " (Underdog +1)" : ""}, lose −${ballot.bet}`
                      : role === "gambler"
                        ? `${betTitle} · optional. A winning bet of 3 pays +${topPayout}.`
                        : `${betTitle} · optional. Win it or lose it.`}
                </p>
                {underdog && <p className="v2-line v2-underdog-line">
                  {ballot.bet > myPoints ? `Underdog: lose this bet and it's Drink or Dare` : "Underdog: bet up to 3, +1 on a win"}
                </p>}
              </>
            )}
          </div>
        )
      }
    >
      <div className="v2-hud v2-hud-body">
        <Headline sub={<>
          {locked ? "Waiting for the other votes" : picks ? picks : recorded && !detective ? progress : !crew && !detective && suspect ? `${progress} · you pick ${ctx.name(suspect)}` : `${progress} · tap a face`}
          {" "}
          {/* The Clue board link lives in the headline while voting: lower on the
              felt it collides with tips and card buttons, higher with the far row's tags. */}
          <button type="button" className="v2-sub-link" onClick={onBoard}>Clue board</button>
        </>}>{heading}</Headline>
        <Actions tray={!!view.cards?.active}>
          <CardLine ctx={ctx} />
          {locked ? (
            <p className="v2-line">{progress}</p>
          ) : (
            <div className={ballotCards ? "v2-vote-buttons two" : "v2-vote-buttons"}>
              {ballotCards && (
                <GameButton variant="secondary" disabled={ctx.busy} onClick={() => setCardSheet(true)}>
                  {ballot.card ? `With your vote: ${card(ballot.card.id)?.name ?? "a card"}` : "Add a card to your vote"}
                </GameButton>
              )}
              <GameButton
                disabled={ctx.busy || view.paused || !ready || !ballotCardReady(ballot.card)}
                onClick={() =>
                  ballot.lock({
                    player_id: crew ? ballot.accomplice : suspect,
                    stake: view.betting.eligible ? ballot.bet : 0,
                    ...(crew && { accomplice_id: ballot.accomplice, decoy_id: ballot.decoy }),
                    ...(detective && { accomplice_id: ballot.accomplice }),
                    ...(ballot.card && { card: ballot.card }),
                  })
                }
              >
                {ballot.bet > 0 && view.betting.eligible ? `Lock my vote · Bet ${ballot.bet}` : "Lock my vote"}
              </GameButton>
            </div>
          )}
        </Actions>
      </div>
      <YourCards ctx={ctx} />
      <Sheet open={cardSheet && !locked} title="Your cards" onClose={() => setCardSheet(false)}>
        <div className="v2-old">
          <BallotCardSlot
            view={view}
            value={ballot.card}
            onChange={ballot.setCard}
            accused={crew ? ballot.accomplice : suspect}
            stake={view.betting.eligible ? ballot.bet : 0}
            who={ctx.who}
          />
        </div>
        <div className="v2-sheet-actions">
          <GameButton disabled={!ballotCardReady(ballot.card)} onClick={() => setCardSheet(false)}>
            Done
          </GameButton>
        </div>
      </Sheet>
    </Table>
  );
}

/* ---------- Verdict ---------- */

function Verdict({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const manifest = useManifest();
  const verdict = view.verdict;
  const mine = verdict?.my_outcome;
  const imposter = ctx.players.find((p) => p.id === verdict?.imposter_id);
  const look = imposter && isLook(imposter.look) ? (imposter.look as Look) : null;
  const pose = verdict?.escaped ? "cheer" : "caught";
  const figure = look ? lookArt(look, pose, manifest) ?? lookArt(look, "seat", manifest) : null;
  const seats = useSeats(ctx, () => ({}));
  const delta = verdict?.my_round_delta ?? verdict?.my_delta;
  const result = mine ? ctx.outcome(mine, verdict?.my_role) : null;
  // A caught Imposter scores 0; a loss is their bet. Say so, not "caught −1".
  const betOnly = verdict?.my_bet != null && verdict.my_bet < 0 && delta === verdict.my_bet;
  return (
    <Table players={seats} dim>
      <Takeover show label="Verdict">
        {!verdict ? (
          <div className="v2-stack">
            <Headline sub={`${view.vote_count} of ${view.vote_count} votes locked`}>The votes are in</Headline>
          </div>
        ) : (
          <div className="v2-verdict">
            {figure && <img className="v2-verdict-figure" src={figure} alt={imposter?.name ?? ""} />}
            <Clipping>
              <h2 className={ctx.name(verdict.imposter_id).length > 12 ? "long" : undefined}>
                {verdict.tied ? "A tie. " : ""}
                {ctx.name(verdict.imposter_id)} {verdict.escaped ? "got away" : "was caught"}
              </h2>
              <div className="v2-verdict-row">
                <span>Imposter</span>
                <Stamp tone={verdict.escaped || verdict.last_word ? "brass" : "red"}>
                  {verdict.escaped ? "ESCAPED" : verdict.last_word ? "SAVED" : "GUILTY"}
                </Stamp>
              </div>
              {verdict.last_word != null && (
                <p className="v2-line v2-ink">
                  {verdict.last_word ? "Saved by Last Word: they named the real word." : "Last Word missed the real word."}
                </p>
              )}
              {verdict.tied && <p className="v2-line v2-ink">No one was accused.</p>}
            </Clipping>
            {result && (
              <div className={`v2-result outcome-art ${result.good ? "good" : "bad"}`} aria-live="polite">
                <b>{result.headline}</b>
                {delta != null && verdict?.my_delta != null && delta !== verdict.my_delta && (
                  <small>Vote and bet {signed(verdict.my_delta)} · Cards and draw {signed(delta - verdict.my_delta)}</small>
                )}
                {delta != null && (
                  <span>
                    {betOnly ? "Lost bet " : ""}
                    {delta > 0 ? "+" : delta < 0 ? "−" : ""}
                    {Math.abs(delta)}{betOnly ? "" : Math.abs(delta) === 1 ? " point" : " points"}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </Takeover>
    </Table>
  );
}
