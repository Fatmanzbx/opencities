import type { Box3 } from "three";

type Point = { x: number; z: number };
type Square = { key: string; bytes: number; bounds: Box3 };

/** Four meters covers a fast step. Extra room accounts for the car and the sides of raised roads. */
const SAFE = 36;
export const STREET_MARGIN = 120;
export const streetDistance = ({ bounds: { min, max } }: Square, { x, z }: Point) =>
  Math.hypot(Math.max(min.x - x, x - max.x, 0), Math.max(min.z - z, z - max.z, 0));

export const streetKeys = (squares: Square[], at: Point, radius = SAFE) => squares.filter((s) => streetDistance(s, at) <= radius);
export const streetReady = (squares: Square[], at: Point, present: (key: string) => boolean) =>
  squares.every((s) => streetDistance(s, at) > SAFE || present(s.key));

/** Keep all directions around the player. A landing and the direction of travel come before distant scenery. */
export function streetDemand(squares: Square[], player: (Point & { facing: number }) | null, landing: Point | null) {
  const next = player && { x: player.x - Math.sin(player.facing) * 340, z: player.z - Math.cos(player.facing) * 340 };
  const ranked = [];
  for (const square of squares) {
    const here = player ? streetDistance(square, player) : Infinity, there = landing ? streetDistance(square, landing) : Infinity;
    if (here <= SAFE) ranked.push({ square, priority: here });
    else if (there <= SAFE) ranked.push({ square, priority: 100 + there });
    else if (here <= STREET_MARGIN || there <= STREET_MARGIN) ranked.push({ square, priority: 200 + Math.min(here, there) });
    else if (next) { const ahead = streetDistance(square, next); if (ahead < 220) ranked.push({ square, priority: 400 + ahead }); }
  }
  ranked.sort((a, b) => a.priority - b.priority);
  return ranked.map(({ square: { key, bytes } }) => ({ key, bytes }));
}
