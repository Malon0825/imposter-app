// Where the other players sit at the Table (BUILD-SPEC.md §4). You are never
// seated: you are the hands at the near edge. Up to 5 others sit in one row
// across the table. With 6 or more, a far row sits raised behind the near
// row, in its gaps, like people across a crowded table.
// Seat order is clockwise from your left: the near row's left half, the far
// row left to right, then the near row's right half.

export interface Seat {
  /** Centre of the character, % of the stage width. */
  x: number;
  /** % of the scene height below the table line (negative: raised). */
  drop: number;
  scale: number;
  row: "near" | "far";
  /** Paint order: higher draws in front. */
  z: number;
  /** Every other tag in a row hangs lower, so neighbours never collide. */
  low: boolean;
}

const ROW_X: Record<number, number[]> = {
  1: [50],
  2: [33, 67],
  3: [25, 50, 75],
  4: [20, 40, 60, 80],
  5: [14, 32, 50, 68, 86],
  6: [10, 26, 42, 58, 74, 90],
};
// Near row size by players at the table besides you; the rest sit far.
const NEAR: Record<number, number> = { 6: 4, 7: 4, 8: 5, 9: 5, 10: 5, 11: 6 };
const NEAR_SCALE: Record<number, number> = { 1: 1.15, 2: 1.15, 3: 1.15, 4: 1, 5: 1, 6: 0.86 };
const FAR = { scale: 0.64, drop: -11 };

/** Near and far row sizes for `others` players (0–11). */
export function rowCounts(others: number): { near: number; far: number } {
  const n = Math.max(0, Math.min(11, others));
  const near = n <= 5 ? n : NEAR[n];
  return { near, far: n - near };
}

/** Seats in clockwise order for the other players around the table. */
export function seatLayout(others: number): Seat[] {
  const { near, far } = rowCounts(others);
  // In two rows the near row is a little smaller, so the far faces show.
  const nearScale = (NEAR_SCALE[near] ?? 1) * (far ? 0.9 : 1);
  const nearSeats: Seat[] = (ROW_X[near] ?? []).map((x, i) => ({
    x,
    low: i % 2 === 1,
    drop: 0,
    scale: nearScale,
    row: "near",
    // Middle seats are painted in front of the outer ones.
    z: 30 - Math.round(Math.abs(x - 50) / 5),
  }));
  const farSeats: Seat[] = (ROW_X[far] ?? []).map((x, i) => ({
    x,
    low: i % 2 === 1,
    drop: FAR.drop,
    scale: FAR.scale,
    row: "far",
    z: 10 - Math.round(Math.abs(x - 50) / 5),
  }));
  const half = Math.ceil(near / 2);
  return [...nearSeats.slice(0, half), ...farSeats, ...nearSeats.slice(half)];
}

/** The other players in seat order, starting after `me` in join order. */
export function seatOrder<T extends { id: string }>(players: T[], me: string): T[] {
  const at = players.findIndex((p) => p.id === me);
  if (at < 0) return players;
  return [...players.slice(at + 1), ...players.slice(0, at)];
}
