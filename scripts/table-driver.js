// Dev only: drive a whole party through the debug dev bridge from one page.
// Load it on the app's origin (http://localhost:1428) with
//   const D = await import("/scripts/table-driver.js");
// then D.create(12), D.to("voting"), D.seatUrl(3) to open player 3's phone.
// The table is saved in localStorage ("driver.table") so a reload keeps it.
const NAMES = ["Host", "Ben", "Cleo", "Dev", "Eve", "Kai", "Mia", "Noor", "Ola", "Pip", "Quinn", "Rosalind Fairweather"];

const post = async (method, body) => {
  const r = await fetch(`/api/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Imposter-Dev": "1" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(`${method}: ${data.error || r.statusText}`);
  return data;
};

let n = 0;
export let table = JSON.parse(localStorage.getItem("driver.table") || "null");
const save = () => localStorage.setItem("driver.table", JSON.stringify(table));

export const state = (i = 0) => post("state", { session_id: table[i].session_id });
export async function act(i, kind, value = null) {
  const view = await state(i);
  return post("action", { session_id: table[i].session_id, action: { id: `drv-${Date.now()}-${n++}`, round_id: view.round_id, kind, value } });
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A fresh party of `count` players, everyone ready. */
export async function create(count = 7, { cards = true, target = 15, name = "Driver table" } = {}) {
  const host = await post("create", { name, player: NAMES[0], wifi: "Home Wi-Fi" });
  table = [host];
  for (const name of NAMES.slice(1, count)) table.push(await post("join", { invitation: host.credentials.native_invitation, player: name }));
  for (let i = 1; i < table.length; i++) await act(i, "ready", true);
  if (cards && count >= 6) await act(0, "power_cards", true);
  if (target !== 15) await act(0, "session_target", target);
  save();
  return ids();
}
export const ids = async () => Promise.all(table.map((_, i) => state(i).then((v) => v.my_id)));

/** Debug: set points (number or {index: points}), scored card rounds, cards. */
export async function dev({ points, scores, rounds, give } = {}) {
  const idList = await ids();
  const value = {};
  if (points != null) value.points = points;
  if (scores) value.scores = Object.fromEntries(Object.entries(scores).map(([i, s]) => [idList[i], s]));
  if (rounds != null) value.rounds = rounds;
  if (give) value.give = Object.fromEntries(Object.entries(give).map(([i, c]) => [idList[i], c]));
  return act(0, "dev_cards", value);
}

/** Who is who this round, from each phone's private view. */
export async function roles() {
  const views = await Promise.all(table.map((_, i) => state(i)));
  return views.map((v, i) => ({ i, id: v.my_id, name: NAMES[i], role: v.private_role?.role ?? null, imposter: !!v.private_role?.imposter }));
}

/**
 * Lock every ballot. strategy: "catch" (everyone names the Imposter),
 * "escape" (votes spread so nobody is accused), "wrong" (all on one civilian).
 * bet: stake each player tries (capped by their max).
 */
export async function voteAll(strategy = "catch", bet = 1) {
  const cast = await roles();
  const imp = cast.find((c) => c.imposter);
  const accomplice = cast.find((c) => c.role === "accomplice");
  const decoy = cast.find((c) => c.role === "decoy");
  const civilians = cast.filter((c) => !c.imposter && c.role !== "accomplice");
  for (const c of cast) {
    const v = await state(c.i);
    if (v.phase !== "voting" || v.my_vote) continue;
    const others = cast.filter((o) => o.i !== c.i);
    let target;
    if (strategy === "catch") target = c.imposter ? others[0] : imp;
    else if (strategy === "wrong") target = civilians.find((o) => o.i !== c.i) ?? others[0];
    else target = others[(c.i * 5 + 1) % others.length];
    if (target.i === c.i) target = others[0];
    const stake = v.betting?.eligible ? Math.min(bet, v.betting.max_stake ?? 0) : 0;
    const value = { player_id: target.id, stake };
    if (c.imposter && v.private_role?.role === "imposter" && table.length >= 5) {
      const acc = accomplice && accomplice.i !== c.i ? accomplice : others[0];
      const dec = (decoy && decoy.i !== acc.i ? decoy : others.find((o) => o.i !== acc.i));
      Object.assign(value, { player_id: acc.id, accomplice_id: acc.id, decoy_id: dec.id });
    }
    if (c.role === "detective") {
      const pick = others.find((o) => o.id !== value.player_id && o.id !== v.private_role?.cleared_id);
      value.accomplice_id = (accomplice && accomplice.i !== c.i && accomplice.id !== value.player_id ? accomplice : pick).id;
    }
    try {
      await act(c.i, "vote", value);
    } catch (e) {
      console.warn(NAMES[c.i], e.message, value);
    }
  }
}

/** Step the party until the host's phase is `target` (or `stop` returns true). */
export async function to(target, { strategy = "catch", bet = 1, choice = "drink", max = 400 } = {}) {
  for (let tick = 0; tick < max; tick++) {
    const v = await state(0);
    if (v.phase === target) return v;
    try {
      await step(v, { strategy, bet, choice });
    } catch (e) {
      console.warn(v.phase, e.message);
    }
    await sleep(150);
  }
  throw Error(`Never reached ${target}; stuck at ${(await state(0)).phase}`);
}

async function step(v, { strategy, bet, choice }) {
  switch (v.phase) {
    case "lobby":
      return act(0, "start");
    case "topic_voting":
      for (let i = 0; i < table.length; i++) {
        const mine = await state(i);
        if (mine.topic_vote?.my_votes?.length) continue;
        const pool = mine.topic_vote?.available_topics ?? [];
        if (pool.length) await act(i, "topic_vote", [pool[0]]).catch(() => {});
      }
      return;
    case "topic_results":
      return act(0, "draw_topic");
    case "draw":
      for (let i = 0; i < table.length; i++) await act(i, "skip_draw").catch(() => {});
      return;
    case "roles":
      for (let i = 0; i < table.length; i++) await act(i, "role_ready").catch(() => {});
      return;
    case "discussion":
      for (let i = 1; i < table.length; i++) await act(i, "vote_ready", true).catch(() => {});
      return act(0, "open_vote", { confirm: true });
    case "voting":
      return voteAll(strategy, bet);
    case "last_word":
      return;
    case "results":
      return act(0, "punish");
    case "punishment": {
      const p = v.punishment;
      if (!p) return;
      const i = (await ids()).indexOf(p.player_id);
      if (!p.choice) return act(i, "choice", choice);
      return act(i, "done");
    }
    case "rankings":
      return act(0, "next");
    default:
      return;
  }
}

/** Poll every player so the host sees them connected (run in a driver tab). */
export function keepAlive(ms = 1500) {
  clearInterval(window.__driverAlive);
  window.__driverAlive = setInterval(() => table.forEach((_, i) => state(i).catch(() => {})), ms);
}

/** Turn this tab into player i's phone (sessionStorage is per tab). */
export function become(i) {
  localStorage.setItem("imposter.sound", "off");
  const { session_id, credentials } = table[i];
  sessionStorage.setItem("imposter.session.v1", JSON.stringify({ session_id, credentials }));
  location.reload();
}

/** Open player i's phone: navigate a tab to this URL. */
export function seatUrl(i) {
  const { session_id, credentials } = table[i];
  return `http://seat${i}.localhost:${location.port}/playtest-seat.html#` + new URLSearchParams({ session: JSON.stringify({ session_id, credentials }), sound: "off" });
}

// ---- audits (run in a player's tab) ----
const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** Text whose contrast with its nearest solid background is under `min`. */
export function contrast(min = 4) {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode;
    const el = t.parentElement;
    if (!t.textContent.trim() || !el || seen.has(el)) continue;
    seen.add(el);
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
    let opacity = 1;
    let bg = null;
    for (let a = el; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      opacity *= +s.opacity;
      const c = rgb(s.backgroundColor);
      if (s.backgroundImage !== "none" && !(c[3] === undefined || c[3] > 0.8)) { bg = "image"; break; }
      if (c.length >= 3 && (c[3] === undefined || c[3] > 0.8)) { bg = c; break; }
      if (s.backgroundImage !== "none") { bg = "image"; break; }
    }
    if (!Array.isArray(bg)) continue;
    const fg = rgb(cs.color);
    const k = ratio(fg.slice(0, 3), bg.slice(0, 3)) * (opacity < 1 ? opacity : 1) * (fg[3] !== undefined ? fg[3] : 1);
    if (k < min) out.push(`${k.toFixed(2)} "${t.textContent.trim().slice(0, 30)}" ${cs.color} on ${bg.join(",")} <${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)}>`);
  }
  return out;
}
/** Elements wider than the screen, or poking past its edges. */
export function overflow() {
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth}`);
  document.querySelectorAll("button, p, h1, h2, b, span, li").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || getComputedStyle(el).visibility === "hidden") return;
    if (r.left < -1 || r.right > innerWidth + 1) {
      if (el.closest("[data-scroll-x], .v2-drawer:not([data-open]), .v2-backdrop, .v2-seats, .v2-room-bg")) return;
      out.push(`${Math.round(r.left)}..${Math.round(r.right)} <${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)}> "${(el.textContent || "").trim().slice(0, 20)}"`);
    }
  });
  return out.slice(0, 20);
}
