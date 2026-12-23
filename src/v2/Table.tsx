// The Table: the one base screen of 2.0 (BUILD-SPEC.md §2, §4). Layers, back
// to front: room, seated players, table, stage (what the phase puts on the
// felt), your hands, light. The HUD, tray and overlays go on top of it.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Art } from "./hud";
import { lookArt, preloadLooks, useManifest } from "./art";
import { isLook, type Look, type Pose } from "./looks";
import { seatLayout, type Seat } from "./seats";

export interface TablePlayer {
  id: string;
  name: string;
  look: string;
  /** seat by default; talk on their turn; caught / cheer at the verdict. */
  pose?: Exclude<Pose, "portrait">;
  tag?: ReactNode;
  /** Makes the seat a button (voting: tap a face). */
  selected?: boolean;
  disabled?: boolean;
  onTap?: () => void;
}

function Figure({ look, pose, name }: { look: Look | null; pose: Pose; name: string }) {
  const manifest = useManifest();
  // A pose that hasn't shipped yet falls back to the listening pose.
  const url = look ? lookArt(look, pose, manifest) ?? lookArt(look, "seat", manifest) : null;
  // Crossfade: the old pose stays under the new one until it has loaded.
  const [shown, setShown] = useState(url);
  const [under, setUnder] = useState<string | null>(null);
  useEffect(() => {
    if (url === shown) return;
    setUnder(shown);
    setShown(url);
  }, [url, shown]);
  return (
    <div className="v2-figure">
      <div className="v2-pose v2-breathe">
        {!shown && <div className="v2-silhouette" />}
        {under && <img src={under} alt="" decoding="async" draggable={false} />}
        {shown && (
          <img
            key={shown}
            src={shown}
            alt={name}
            decoding="async"
            draggable={false}
            onLoad={() => setUnder(null)}
          />
        )}
      </div>
    </div>
  );
}

function seatStyle(seat: Seat, index: number) {
  return {
    "--x": seat.x,
    "--drop": seat.drop,
    "--scale": seat.scale,
    "--z": seat.z,
    "--i": index,
  } as CSSProperties;
}

function SeatView({ seat, player, index }: { seat: Seat; player: TablePlayer; index: number }) {
  const look = isLook(player.look) ? player.look : null;
  const tappable = !!player.onTap && !player.disabled;
  return (
    <div className={`v2-seat ${seat.row}${player.selected ? " picked" : ""}${tappable ? " tappable" : ""}`} style={seatStyle(seat, index)} data-seat={index}>
      <Figure look={look} pose={player.pose ?? "seat"} name={player.name} />
    </div>
  );
}

/** Tags sit in their own layer above the table, so no neighbour or table
 * edge ever covers a name. When seats can be picked, each tag is also the
 * seat's button: it is what keyboards and screen readers use. Taps on the
 * painted figures go through `figureAt`. */
function SeatTag({ seat, player, index }: { seat: Seat; player: TablePlayer; index: number }) {
  // Neighbouring tags in a row alternate high and low so they don't collide.
  const className = `v2-seat v2-seat-box ${seat.row}${seat.low ? " tag-low" : ""}`;
  if (!player.tag) return null;
  return (
    <div className={className} style={seatStyle(seat, index)}>
      <div className="v2-seat-tag">
        {player.onTap ? (
          <button type="button" className="v2-tag-button" onClick={player.onTap} aria-pressed={!!player.selected} disabled={player.disabled} aria-label={player.name}>
            {player.tag}
          </button>
        ) : (
          player.tag
        )}
      </div>
    </div>
  );
}

// ---- tapping a painted figure ----
// Seats overlap like people round a crowded table, so a rectangle per seat
// would hand one player's head to the neighbour behind them. Instead a tap
// asks each figure, front to back, whether it painted that pixel.
const ALPHA_W = 72;
const alphaCache = new Map<string, { w: number; h: number; data: Uint8ClampedArray } | null>();

function alphaMap(img: HTMLImageElement) {
  const key = img.currentSrc || img.src;
  if (alphaCache.has(key)) return alphaCache.get(key)!;
  if (!img.complete || !img.naturalWidth) return null;
  let map: { w: number; h: number; data: Uint8ClampedArray } | null = null;
  try {
    const w = ALPHA_W;
    const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (c) {
      c.drawImage(img, 0, 0, w, h);
      map = { w, h, data: c.getImageData(0, 0, w, h).data };
    }
  } catch {
    map = null;
  }
  alphaCache.set(key, map);
  return map;
}

/** Did this seat's figure paint the point (x, y)? */
function paints(el: HTMLElement, x: number, y: number): boolean {
  const r = el.getBoundingClientRect();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
  const imgs = el.querySelectorAll("img");
  const img = imgs[imgs.length - 1] as HTMLImageElement | undefined;
  const map = img && alphaMap(img);
  if (!img || !map) {
    // Art not ready: the middle of the seat, where the body is.
    const fx = (x - r.left) / r.width;
    return fx > 0.28 && fx < 0.72 && y > r.top + r.height * 0.08;
  }
  // object-fit: contain, anchored bottom centre.
  const scale = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const left = r.left + (r.width - dw) / 2;
  const top = r.bottom - dh;
  const u = Math.floor(((x - left) / dw) * map.w);
  const v = Math.floor(((y - top) / dh) * map.h);
  if (u < 0 || v < 0 || u >= map.w || v >= map.h) return false;
  // A few pixels of slack round the outline, for fingers.
  for (const [du, dv] of [[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2]]) {
    const uu = Math.min(map.w - 1, Math.max(0, u + du));
    const vv = Math.min(map.h - 1, Math.max(0, v + dv));
    if (map.data[(vv * map.w + uu) * 4 + 3] > 48) return true;
  }
  return false;
}

/** The front-most seat whose figure covers the point, or -1. */
export function figureAt(root: HTMLElement, seats: Seat[], x: number, y: number): number {
  const order = seats.map((s, i) => ({ s, i })).sort((a, b) => b.s.z - a.s.z || (a.s.row === "near" ? -1 : 1));
  for (const { i } of order) {
    const el = root.querySelector<HTMLElement>(`[data-seat="${i}"]`);
    if (el && paints(el, x, y)) return i;
  }
  return -1;
}

/** Keep every name tag on screen, and the felt's stage clear of the
 * buttons and notes the HUD stacks at the bottom. */
function fitScene(scene: HTMLDivElement | null) {
  if (!scene) return;
  const box = scene.getBoundingClientRect();
  const pad = 4;
  // Text the HUD draws over the top of the scene (headline, round rule).
  const body = scene.parentElement?.querySelector<HTMLElement>(".v2-hud-body");
  const heads = body
    ? (Array.from(body.children) as HTMLElement[])
        .filter((c) => !c.classList.contains("v2-actions"))
        .map((c) => c.getBoundingClientRect())
        .filter((r) => r.height > 0 && r.bottom < box.top + box.height * 0.45)
    : [];
  scene.querySelectorAll<HTMLElement>(".v2-seat-tag").forEach((t) => {
    t.style.setProperty("--nudge", "0px");
    t.style.setProperty("--tag-drop", "0px");
    const r = t.getBoundingClientRect();
    const dx = r.left < box.left + pad ? box.left + pad - r.left : r.right > box.right - pad ? box.right - pad - r.right : 0;
    if (dx) t.style.setProperty("--nudge", `${Math.round(dx)}px`);
    let dy = 0;
    for (const h of heads) {
      if (r.right + dx < h.left || r.left + dx > h.right) continue;
      dy = Math.max(dy, h.bottom + 2 - r.top);
    }
    if (dy > 0) t.style.setProperty("--tag-drop", `${Math.round(Math.min(dy, 30))}px`);
  });
  const stage = scene.querySelector<HTMLElement>(".v2-stage");
  const actions = scene.parentElement?.querySelector<HTMLElement>(".v2-hud-body .v2-actions");
  if (!stage) return;
  stage.style.bottom = "";
  if (!actions) return;
  // The highest thing the HUD shows at the bottom (a note, a toast, a button).
  let top = Infinity;
  for (const child of Array.from(actions.children) as HTMLElement[]) {
    const r = child.getBoundingClientRect();
    if (r.height > 0 && r.width > 0) top = Math.min(top, r.top);
  }
  if (!Number.isFinite(top)) return;
  const needed = box.bottom - top + 8;
  const current = box.bottom - stage.getBoundingClientRect().bottom;
  if (needed > current) stage.style.bottom = `${Math.round(needed)}px`;
}

export function Table({
  players,
  stage,
  dim = false,
  children,
}: {
  /** Everyone except you, in seat order (see seatOrder). */
  players: TablePlayer[];
  stage?: ReactNode;
  dim?: boolean;
  /** The HUD and anything else drawn over the scene. */
  children?: ReactNode;
}) {
  const seats = seatLayout(players.length);
  // Two rows: near tags move down onto the chest, far tags stay above heads.
  const crowded = seats.some((s) => s.row === "far");
  // A near-row name too long for its slot gets the row's tags in two steps.
  const longNames = crowded && players.some((p, i) => seats[i]?.row === "near" && p.name.length > 7);
  const seatsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => fitScene(sceneRef.current));
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    // Late changes: fonts, a toast or note appearing in the HUD, rotation.
    const again = () => fitScene(scene);
    const watch = new ResizeObserver(again);
    watch.observe(scene);
    const body = scene.parentElement?.querySelector(".v2-hud-body .v2-actions");
    if (body) watch.observe(body);
    return () => watch.disconnect();
  }, []);
  const picking = players.some((p) => p.onTap);
  const tapFigure = (e: MouseEvent) => {
    if (!seatsRef.current) return;
    const i = figureAt(seatsRef.current, seats.slice(0, players.length), e.clientX, e.clientY);
    const p = players[i];
    if (p?.onTap && !p.disabled) p.onTap();
  };
  useEffect(() => {
    // Only the active speaker needs a talking pose.
    const looks = players.map((p) => p.look).filter(isLook);
    preloadLooks(looks, ["seat"]);
  }, [players]);
  return (
    <>
      <div className="v2-backdrop" aria-hidden="true">
        <Art name="room-back-blur" />
      </div>
      <div ref={sceneRef} className={`v2-scene${dim ? " dim" : ""}${crowded ? " crowded" : ""}${longNames ? " long-names" : ""}`}>
        <div className="v2-room" aria-hidden="true">
          <Art name="room-back" />
        </div>
        <div className={`v2-seats${picking ? " picking" : ""}`} ref={seatsRef} onClick={picking ? tapFigure : undefined}>
          {players.map((p, i) => seats[i] && <SeatView key={p.id} seat={seats[i]} player={p} index={i} />)}
        </div>
        <div className="v2-table" aria-hidden="true">
          <Art name="room-table" fallback={<div className="v2-table-fallback" />} />
        </div>
        <div className="v2-tags">
          {players.map((p, i) => seats[i] && <SeatTag key={p.id} seat={seats[i]} player={p} index={i} />)}
        </div>
        <div className="v2-stage">{stage}</div>
        <div className="v2-hands" aria-hidden="true">
          <Art name="hands-first-person" />
        </div>
        <div className="v2-light" aria-hidden="true" />
      </div>
      {children}
    </>
  );
}
