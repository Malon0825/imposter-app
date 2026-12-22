import { PlayableNudge } from "../cards/Hand";
// The round's opening on the 2.0 Table (DEV-PLAN.md M4): topic vote, topic
// chosen, round rule, power-card draw and role reveal.
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { Player } from "../types";
import { CAST, RoleIntel, baitDecoy, castCopy } from "../full-cast";
import { ROUND_RULES, RuleIndicator } from "../round-rules";
import { RoleMeaning } from "../role-meaning";
import { CardFace } from "../cards/Card";
import { play } from "../sound";

import { preferences } from "../storage";
import { MOTION } from "../motion";
import { Actions, Art, GameButton, Headline, KraftSlip, NameTag, Stamp, Takeover } from "./hud";
import { Table, type TablePlayer } from "./Table";
import { seatOrder } from "./seats";
import type { V2Ctx } from "./Game";

function seatsFor(ctx: V2Ctx, tag: (p: Player) => Partial<TablePlayer>): TablePlayer[] {
  return seatOrder(ctx.players, ctx.view.my_id)
    .filter((p) => p.id !== ctx.view.my_id)
    .map((p) => ({ id: p.id, name: p.name, look: p.look, ...tag(p) }));
}

const topicFiles: Record<string, string> = {
  chaos: "everyday-chaos", space: "space-science", memory: "psychology",
  social: "social-behavior", dating: "relationships", puberty: "body-puberty", health: "sex-education",
};

function TopicArt({ id }: { id: string }) {
  return <Art name={`topic-${topicFiles[id] ?? id}-sm`} className="v2-topic-art" />;
}

/* ---------- Topic vote ---------- */

export function TopicVote({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const vote = view.topic_vote!;
  const rule = view.round_rule;
  const draftKey = `imposter.topic-draft.${view.id}.${view.my_id}.${view.round_id}`;
  const [selected, setSelected] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(preferences.getItem(draftKey) || "[]");
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string" && vote.available_topics.includes(id)) : [];
    } catch {
      return [];
    }
  });
  const submitted = vote.my_topics !== null;
  const toggle = (id: string) => {
    if (ctx.busy || submitted) return;
    setSelected((old) => {
      const next = old.includes(id) ? old.filter((t) => t !== id) : [...old, id];
      preferences.setItem(draftKey, JSON.stringify(next));
      return next;
    });
  };
  const featured =
    rule === "sound_only" ? ["animals", "music", "nature", "travel", "sports", "everyday"] : ["everyday", "food", "animals", "nature", "movies", "music"];
  const order = (id: string) => (featured.includes(id) ? featured.indexOf(id) : 6);
  const topics = view.catalog.filter((t) => vote.available_topics.includes(t.id)).sort((a, b) => order(a.id) - order(b.id));
  const voted = (id: string) => vote.submitted_ids.includes(id);
  const seats = seatsFor(ctx, (p) => ({
    tag: <NameTag name={p.name} sub={voted(p.id) ? "Voted" : !p.connected ? "Reconnecting…" : "Choosing"} ring={!p.connected ? "grey" : voted(p.id) ? "lime" : undefined} />,
  }));
  const names = (ids: string[]) => ids.map((id) => view.catalog.find((t) => t.id === id)?.name ?? id).join(" + ");
  const progress = `${vote.submitted_ids.length} of ${vote.player_ids.length} voted`;
  return (
    <Table
      players={seats}
      stage={
        submitted ? (
          <div className="v2-stack">
            <KraftSlip>Your topics: {names(vote.my_topics!)}</KraftSlip>
            <p className="v2-line">Results appear when everyone votes.</p>
          </div>
        ) : (
          <div className="v2-fan" role="group" aria-label="Topics">
            {topics.map((t) => {
              const on = selected.includes(t.id);
              return (
                <motion.button
                  key={t.id}
                  type="button"
                  className={`v2-topic${on ? " picked" : ""}`}
                  aria-pressed={on}
                  disabled={ctx.busy}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => toggle(t.id)}
                >
                  {t.opt_in && <small className="v2-optin">Opt-in</small>}
                  <TopicArt id={t.id} />
                  <b>{t.name}</b>
                </motion.button>
              );
            })}
          </div>
        )
      }
    >
      <div className="v2-hud v2-hud-body">
        <Headline
          sub={
            submitted
              ? progress
              : rule === "sound_only"
                ? "Only topics with sound-ready words."
                : rule === "act_it"
                  ? "Only topics with words you can act out."
                  : "Pick as many as you like."
          }
        >
          {submitted ? "Your topics are locked" : "Pick your topics"}
        </Headline>
        {rule && rule !== "classic" && (
          <div className="v2-old v2-rule-note">
            <RuleIndicator rule={rule} />
          </div>
        )}
        <Actions>
          {submitted ? (
            <p className="v2-line">{progress}</p>
          ) : (
            <>
              <p className="v2-line">
                {selected.length} topic{selected.length === 1 ? "" : "s"} picked · {progress}
              </p>
              <GameButton disabled={ctx.busy || !selected.length} onClick={() => ctx.send("topic_vote", selected)}>
                Lock my votes
              </GameButton>
            </>
          )}
        </Actions>
      </div>
    </Table>
  );
}

/* ---------- Topic results and topic chosen ---------- */

export function TopicChosen({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const reduced = useReducedMotion();
  const vote = view.topic_vote!;
  const counts = vote.counts ?? {};
  const chosen = view.catalog.find((t) => t.id === vote.selected_topic);
  const tied = vote.leaders.length > 1;
  const votes = (id: string) => `${counts[id] || 0} vote${counts[id] === 1 ? "" : "s"}`;
  const seats = seatsFor(ctx, (p) => ({ tag: <NameTag name={p.name} ring={!p.connected ? "grey" : undefined} /> }));
  // Results without a pick yet: the host draws among the leaders.
  if (view.phase === "topic_results" || !chosen) {
    const leaders = vote.leaders.map((id) => view.catalog.find((t) => t.id === id)).filter(Boolean);
    return (
      <Table
        players={seats}
        stage={
          <div className="v2-fan v2-fan-static">
            {leaders.map((t) => (
              <div key={t!.id} className="v2-topic picked">
                <TopicArt id={t!.id} />
                <b>{t!.name}</b>
                <small>{votes(t!.id)}</small>
              </div>
            ))}
          </div>
        }
      >
        <div className="v2-hud v2-hud-body">
          <Headline sub={tied ? "Only the tied topics go into the draw." : "The highest-voted topic wins."}>
            {tied ? "It's a tie" : "The votes are in"}
          </Headline>
          <Actions>
            {view.is_host ? (
              <GameButton disabled={ctx.busy} onClick={() => ctx.send("draw_topic")}>
                Draw the topic
              </GameButton>
            ) : (
              <p className="v2-line">Waiting for the host to draw the topic.</p>
            )}
          </Actions>
        </div>
      </Table>
    );
  }
  const offline = ctx.players.filter((p) => !p.connected && p.id !== view.my_id);
  return (
    <Table
      players={seats}
      stage={
        <motion.div
          className="v2-topic v2-topic-big picked"
          initial={reduced ? false : { opacity: 0, y: 40, scale: 0.8 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: reduced ? 0 : MOTION.roleReveal, ease: MOTION.easeOut }}
        >
          <TopicArt id={chosen.id} />
          <b>{chosen.name}</b>
        </motion.div>
      }
    >
      <div className="v2-hud v2-hud-body">
        <Headline
          sub={`${votes(chosen.id)} · ${tied ? (vote.leaders.length === 2 ? "won the 50/50 draw" : `drawn from ${vote.leaders.length} tied topics`) : "top vote"}`}
        >
          {chosen.name}
        </Headline>
        <Actions>
          {view.deal_error && view.is_host ? (
            <>
              <p className="v2-line" role="alert">{view.deal_error}</p>
              <GameButton disabled={ctx.busy} onClick={() => ctx.send("begin_round")}>
                Retry the deal
              </GameButton>
            </>
          ) : (
            <p className="v2-line">{offline.length ? "Waiting for everyone to reconnect." : "Dealing the roles…"}</p>
          )}
          {view.is_host &&
            offline.map((p) => (
              <GameButton key={p.id} variant="secondary" disabled={ctx.busy} onClick={() => ctx.removePlayer(p)}>
                Remove {p.name}
              </GameButton>
            ))}
        </Actions>
      </div>
    </Table>
  );
}

/* ---------- Round rule ---------- */

export function RuleTakeover({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const seats = seatsFor(ctx, () => ({}));
  return (
    <Table players={seats} dim>
      <Takeover show label="Round rule">
        <div className="v2-stack">
          <p className="v2-plaque">Round {view.round_id} · Round rule</p>
          {view.reveal?.stage === "shuffle" || !view.round_rule ? (
            <div className="v2-shuffle" aria-label="Drawing a round rule">
              <Art name="card-back-sm" />
            </div>
          ) : (
            <article className="v2-rule-face">
              <Art name={"rule-" + view.round_rule.replace(/_/g, "-")} />
              <h1>{ROUND_RULES[view.round_rule].name}</h1>
              <p>{ROUND_RULES[view.round_rule].short}</p>
              <small>{ROUND_RULES[view.round_rule].detail}</small>
            </article>
          )}
        </div>
      </Takeover>
    </Table>
  );
}

/* ---------- Power-card draw ---------- */

export function Draw({ ctx }: { ctx: V2Ctx }) {
  const { view } = ctx;
  const draw = view.cards?.draw;
  const mine = view.cards!.mine;
  const drawn = draw?.decided.includes(view.my_id) && !draw.ready.includes(view.my_id)
    ? mine.hand.find(h => h.new)?.id : null;
  const [shown, setShown] = useState(false);
  const ready = draw?.decided.length ?? 0;
  const pending = ctx.players.length - ready;
  const seats = seatsFor(ctx, (p) => {
    const drew = view.cards?.drew.includes(p.id);
    const ready = draw?.ready.includes(p.id);
    const decided = draw?.decided.includes(p.id);
    return {
      tag: (
        <NameTag
          name={p.name}
          sub={drew ? (ready ? "Drew" : "Looking…") : decided ? "Skipped" : "Deciding…"}
          ring={!p.connected ? "grey" : ready || (decided && !drew) ? "lime" : undefined}
        />
      ),
    };
  });
  return (
    <Table players={seats} dim>
      <div className="v2-hud v2-hud-body">
        <Headline>Draw a card</Headline>
      </div>
      <section className="v2-tray v2-tray-static open" aria-label="Your cards">
        <span className="v2-tray-tab" aria-hidden="true">
          Your cards
        </span>
        <div className="v2-tray-body v2-offer">
          {drawn ? (
            <>
              {shown ? (
                <CardFace id={drawn} width={210} />
              ) : (
                <button className="v2-sealed" aria-label="Tap the card to reveal it"
                  onClick={() => { play("seal"); setShown(true); }}>
                  <Art name="card-back-sm" />
                </button>
              )}
              <p className="v2-line">{shown ? "Only you can see this card." : "Tap to reveal your card."}</p>
              <GameButton variant={shown ? "primary" : "secondary"} disabled={ctx.busy} onClick={() => ctx.send("draw_ready")}>
                {shown ? "Continue" : "Keep it sealed"}
              </GameButton>
            </>
          ) : mine.decided || draw?.ready.includes(view.my_id) ? (
            <>
              <Art name="card-back-sm" className="v2-deck" />
              <h2>{ready} of {ctx.players.length} ready</h2>
              <p className="v2-line">{pending ? "Waiting for everyone to draw or skip." : "Dealing roles…"}</p>
            </>
          ) : (
            <>
              <Art name="card-back-sm" className="v2-deck" />
              <p className="v2-line">{mine.price === 0 ? "Underdog · Free draw" : mine.price == null ? "You need 2 points to draw." : "You have " + ctx.me?.points + " points."}</p>
              <p className="v2-line">{mine.golden_chance}% chance of a Golden card, the rarest and strongest.</p>
              <GameButton disabled={ctx.busy || mine.price == null} onClick={() => { play("draw"); ctx.send("draw"); }}>
                {mine.price === 0 ? "Draw · Free" : mine.price ? "Draw · " + mine.price + " points" : "Draw"}
              </GameButton>
              <GameButton variant="secondary" disabled={ctx.busy} onClick={() => ctx.send("skip_draw")}>Skip</GameButton>
            </>
          )}
          {view.is_host && pending > 0 && view.phase === "draw" && (
            <button className="v2-deal" disabled={ctx.busy} onClick={() => ctx.send("deal_now")}>
              Deal now · Skip {pending} still deciding
            </button>
          )}
        </div>
      </section>
    </Table>
  );
}

/* ---------- Role reveal ---------- */

/** Your role, first dealt or (review) opened again with Check my card. */
export function Roles({ ctx, review = false }: { ctx: V2Ctx; review?: boolean }) {
  const { view, role: r } = ctx;
  const reduced = useReducedMotion();
  const mine = view.private_role;
  const role = mine?.role;
  const cast = role ? CAST[role] : null;
  const players = ctx.players.length;
  const decoyWord = role === "decoy" && !baitDecoy(players);
  const seats = seatsFor(ctx, (p) => ({
    tag: <NameTag name={p.name} ring={!p.connected ? "grey" : undefined} />,
  }));
  const topic = view.catalog.find((t) => t.id === view.topic_vote?.selected_topic)?.name;
  const rule = view.round_rule && view.round_rule !== "classic" ? ROUND_RULES[view.round_rule].name : null;
  // Ready: everyone else is still looking. The seal keeps your role close.
  if (view.role_ready && !review) {
    return (
      <Table players={seats} dim>
        <div className="v2-hud v2-hud-body">
          <Headline sub={`${view.ready_count} of ${players} ready · hold the seal to see your role`}>Your secret is safe.</Headline>
          <Actions><PlayableNudge view={view} onOpen={ctx.openHand}/></Actions>
        </div>
      </Table>
    );
  }
  const side = cast?.side ?? (mine?.imposter ? "imposter" : "civilian");
  return (
    <Table players={seats} dim>
      <Takeover show label="Your role">
        <div className="v2-role">
          <p className="v2-line">{[`Round ${view.round_id}`, topic, rule].filter(Boolean).join(" · ")}</p>
          {!r.revealed ? (
            <>
              <h1 className="v2-role-title">For your eyes only</h1>
              {!review && (view.topic_vote?.leaders.length ?? 0)>1 && <p>Picked from a tie</p>}
              {!review && view.topic_vote?.counts && <details className="v2-tally">
                <summary>View topic votes</summary>
                <ul>{Object.entries(view.topic_vote.counts).sort((a,b)=>b[1]-a[1]).map(([id,n])=>
                  <li key={id}>{view.catalog.find(t=>t.id===id)?.name} · {n}</li>)}</ul>
              </details>}
              <div className="v2-card-back">
                <Art name="card-back-sm" />
              </div>
              <p className="v2-line">Keep your screen private.</p>
              <Actions>
                <GameButton disabled={ctx.busy} onClick={r.reveal}>
                  Reveal my role
                </GameButton>
                {review && <GameButton variant="secondary" onClick={ctx.endReview}>Back to the table</GameButton>}
              </Actions>
            </>
          ) : role && !r.seen ? (
            <>
              <motion.div
                className={`v2-role-card ${side}`}
                initial={reduced ? false : { rotateY: -90, opacity: 0 }}
                animate={{ rotateY: 0, opacity: 1 }}
                transition={{ duration: reduced ? 0 : MOTION.roleReveal, ease: MOTION.easeOut }}
              >
                <Art name={`role-${role}-sm`} className="v2-role-art" />
                <h1>{cast!.name}</h1>
                <span className={`v2-ribbon ${side}`}>{side === "imposter" ? "Imposter side" : "Civilian side"}</span>
                <p className="role-goal">{castCopy(role,players).goal}</p>
                <p>{castCopy(role,players).power}</p>
              </motion.div>
              <Actions>
                <GameButton onClick={r.seeWord}>{mine!.imposter ? "See my hint" : decoyWord ? "See my decoy word" : "See my word"}</GameButton>
              </Actions>
            </>
          ) : (
            <>
              <motion.div
                className="v2-word"
                initial={reduced ? false : { y: 30, opacity: 0, rotate: -3 }}
                animate={{ y: 0, opacity: 1, rotate: -1.5 }}
                transition={{ duration: reduced ? 0 : MOTION.roleReveal, ease: MOTION.easeOut }}
              >
                {role && <h2 className="v2-role-name">{cast!.name}</h2>}
                {mine && !mine.imposter && mine.definition ? (
                  <div className="v2-old v2-ink-old">
                    <RoleMeaning key={view.round_id} word={mine.clue} definition={mine.definition} label={decoyWord ? "Your decoy word" : undefined} />
                  </div>
                ) : (
                  <>
                    <small>{mine?.imposter ? "You don't know the word. Your hint:" : "Your word"}</small>
                    <strong className="secret-word">{mine?.clue}</strong>
                  </>
                )}
              </motion.div>
              {role && (
                <div className="v2-old v2-intel">
                  <RoleIntel role={role} name={ctx.name} players={players} imposterId={mine?.imposter_id ?? undefined} clearedId={mine?.cleared_id ?? undefined} />
                </div>
              )}
              <p className="v2-line">{role ? castCopy(role, players).reminder : mine?.imposter ? "Blend in. Keep them guessing." : "Give a clue. Don't say the word."}</p>
              {mine?.imposter && <Stamp>IMPOSTER</Stamp>}
              <Actions>
                <GameButton disabled={ctx.busy} onClick={review ? ctx.endReview : r.hide}>
                  {review ? "Hide & return" : view.paused ? "Hide my role" : "Hide & ready"}
                </GameButton>
              </Actions>
            </>
          )}
        </div>
      </Takeover>
    </Table>
  );
}

