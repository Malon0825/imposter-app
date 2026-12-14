// The Table: the one base screen of 2.0 (BUILD-SPEC.md §2, §4). Layers, back
// to front: room, seated players, table, stage (what the phase puts on the
// felt), your hands, light. The HUD, tray and overlays go on top of it.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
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
  return (
    <div className={`v2-seat ${seat.row}`} style={seatStyle(seat, index)}>
      <Figure look={look} pose={player.pose ?? "seat"} name={player.name} />
    </div>
  );
}

/** Tags and tap targets sit in their own layer above the table, so no
 * neighbour or table edge ever covers a name. */
function SeatTag({ seat, player, index }: { seat: Seat; player: TablePlayer; index: number }) {
  // Neighbouring tags in a row alternate high and low so they don't collide.
  const className = `v2-seat v2-seat-box ${seat.row}${index % 2 ? " tag-low" : ""}`;
  const tag = player.tag && <div className="v2-seat-tag">{player.tag}</div>;
  return player.onTap ? (
    <button type="button" className={className} style={seatStyle(seat, index)} onClick={player.onTap} aria-pressed={player.selected} disabled={player.disabled} aria-label={player.name}>
      {tag}
    </button>
  ) : (
    <div className={className} style={seatStyle(seat, index)}>
      {tag}
    </div>
  );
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
      <div className={`v2-scene${dim ? " dim" : ""}${crowded ? " crowded" : ""}`}>
        <div className="v2-room" aria-hidden="true">
          <Art name="room-back" />
        </div>
        <div className="v2-seats">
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
