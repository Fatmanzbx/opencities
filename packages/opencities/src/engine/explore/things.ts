import type { Ground } from "../hills.ts";
import { treeVariation } from "../scenery-format.mjs";
import type { Roads } from "./roads.ts";

/** An upright post: a trunk, a lamp or a traffic light. */
export type Post = { x: number; z: number; r: number; tall: number };
/** A car in traffic. `sin` and `cos` point where it goes. */
export type Block = { x: number; y: number; z: number; sin: number; cos: number };
type Spot = { x: number; y: number; z: number };
const CELL = 16;
/** Half of a traffic car's width and length, and its height, in meters. */
export const CAR = { wide: 0.95, long: 2.2, tall: 1.4 };

/** The things in the street that stop people and cars, besides buildings. */
export function thingsOf(ground: Ground, roads: Roads) {
  const trees = new Map<string, Post[]>(), posts = new Map<string, Post[]>(), onRoad = new Map<Post, boolean>();
  let cars: Block[] = [];
  const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const put = (into: Map<string, Post[]>, p: Post) => { const k = key(p.x, p.z), l = into.get(k); if (l) l.push(p); else into.set(k, [p]); };
  /** A few recorded trees stand in the drawn road, where they would only be in the way. */
  const skip = (p: Post) => { let is = onRoad.get(p); if (is === undefined) onRoad.set(p, (is = roads.edge(p.x, p.z) < 0)); return is; };
  return {
    /** The place's trees, three numbers each: east and north in half meters, and height in tenths of a meter. The numbers match how trees are drawn. */
    plant(list: Int16Array | null, streamed = false) {
      trees.clear();
      onRoad.clear();
      if (!list) return;
      for (let i = 0; i < list.length; i += 3) {
        const east = list[i], north = list[i + 1], height = list[i + 2] / 10;
        // Match the tree vertex shader's fract after multiplying the stored float.
        const grain = streamed ? Math.fround(treeVariation(east, north) * Math.fround(17.3)) : ((i * 0.137) % 1) * 17.3;
        const radius = height * 0.028 * (0.85 + 0.4 * (grain % 1));
        put(trees, { x: east / 2, z: -north / 2, r: radius, tall: height * 0.45 });
      }
    },
    /** The lamps and traffic lights that stand now. */
    stand(list: Post[]) { posts.clear(); for (const p of list) put(posts, p); },
    /** The traffic close enough to touch. */
    drive(list: Block[]) { cars = list; },
    /** Moves a round body out of anything it is in. Returns whether it touched something. */
    push(p: Spot, radius: number, tall: number) {
      let touched = false;
      for (let i = Math.floor((p.x - 2) / CELL); i <= Math.floor((p.x + 2) / CELL); i++) for (let j = Math.floor((p.z - 2) / CELL); j <= Math.floor((p.z + 2) / CELL); j++) for (const from of [trees, posts]) for (const t of from.get(`${i},${j}`) ?? []) {
        const dx = p.x - t.x, dz = p.z - t.z, far = Math.hypot(dx, dz), room = radius + t.r;
        if (far >= room) continue;
        const base = ground(t.x, t.z);
        if (p.y > base + t.tall || p.y + tall < base || (from === trees && skip(t))) continue;
        const k = far > 1e-6 ? room / far : 0;
        p.x = k ? t.x + dx * k : t.x + room; p.z = k ? t.z + dz * k : t.z;
        touched = true;
      }
      for (const c of cars) {
        if (p.y > c.y + CAR.tall || p.y + tall < c.y) continue;
        const dx = p.x - c.x, dz = p.z - c.z, along = dx * c.sin + dz * c.cos, side = dx * c.cos - dz * c.sin;
        const a = Math.max(-CAR.long, Math.min(CAR.long, along)), s = Math.max(-CAR.wide, Math.min(CAR.wide, side)), off = Math.hypot(along - a, side - s);
        if (off >= radius) continue;
        let toA = along, toS = side;
        // Inside a car, the way out is over the nearest side.
        if (off < 1e-6) { if (CAR.wide - Math.abs(side) < CAR.long - Math.abs(along)) toS = (side < 0 ? -1 : 1) * (CAR.wide + radius); else toA = (along < 0 ? -1 : 1) * (CAR.long + radius); }
        else { toA = a + ((along - a) / off) * radius; toS = s + ((side - s) / off) * radius; }
        p.x = c.x + toA * c.sin + toS * c.cos; p.z = c.z + toA * c.cos - toS * c.sin;
        touched = true;
      }
      return touched;
    },
  };
}
