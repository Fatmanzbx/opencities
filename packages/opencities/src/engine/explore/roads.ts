import { pairs } from "../facades.ts";

/** One straight piece of street, in the scene's meters. `from` is how far along its road it starts. */
export type Piece = { road: number; width: number; ax: number; az: number; dx: number; dz: number; from: number; long: number };
export type Roads = ReturnType<typeof roadsOf>;
/** Where a road meets another: how far along, how wide the other is, and which of the two gets the green light first. */
export type Crossing = { at: number; half: number; first: boolean };
const CELL = 40, MOTORWAY = 16;

/** Finds the streets near a spot quickly. */
export function roadsOf(roads: [width: number, ...line: number[]][]) {
  const cells = new Map<string, Piece[]>(), pieces: Piece[] = [];
  roads.forEach(([width, ...flat], road) => {
    const line = pairs(flat);
    let from = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], long = Math.hypot(b.x - a.x, b.y - a.y);
      if (long < 0.01) continue;
      const p: Piece = { road, width, ax: a.x, az: -a.y, dx: (b.x - a.x) / long, dz: (a.y - b.y) / long, from, long };
      from += long;
      pieces.push(p);
      for (let x = Math.floor(Math.min(a.x, b.x) / CELL); x <= Math.floor(Math.max(a.x, b.x) / CELL); x++) for (let z = Math.floor(Math.min(-a.y, -b.y) / CELL); z <= Math.floor(Math.max(-a.y, -b.y) / CELL); z++) { const k = `${x},${z}`, l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); }
    }
  });
  const near = (x: number, z: number, r: number) => {
    const out = new Set<Piece>();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const p of cells.get(`${i},${j}`) ?? []) out.add(p);
    return out;
  };
  const away = (p: Piece, x: number, z: number) => { const t = Math.max(0, Math.min(p.long, (x - p.ax) * p.dx + (z - p.az) * p.dz)); return Math.hypot(p.ax + p.dx * t - x, p.az + p.dz * t - z); };
  return {
    near, away, pieces,
    /** Meters from the edge of the nearest street, up to 40. Below zero is on it. */
    edge(x: number, z: number, skip = -1) { let d = 40; for (const p of near(x, z, 40)) if (p.road !== skip) d = Math.min(d, away(p, x, z) - p.width / 2); return d; },
    /** Where the main streets among these pieces cross other main streets, for each road. */
    crossings(pieces: Iterable<Piece>) {
      const out = new Map<number, Crossing[]>(), main = (p: Piece) => p.width >= 9 && p.width !== MOTORWAY, angle = (p: Piece) => ((Math.atan2(p.dz, p.dx) % Math.PI) + Math.PI) % Math.PI;
      for (const p of pieces) {
        if (!main(p)) continue;
        for (const q of near(p.ax + (p.dx * p.long) / 2, p.az + (p.dz * p.long) / 2, p.long / 2 + 1)) {
          if (q.road === p.road || !main(q)) continue;
          const det = p.dx * q.dz - p.dz * q.dx, wx = q.ax - p.ax, wz = q.az - p.az, t = (wx * q.dz - wz * q.dx) / det, u = (wx * p.dz - wz * p.dx) / det;
          // Nearly the same direction is one street continuing as another.
          if (Math.abs(det) < 0.5 || t < -1.5 || t > p.long + 1.5 || u < -1.5 || u > q.long + 1.5) continue;
          const list = out.get(p.road) ?? [], at = p.from + t, same = list.find((c) => Math.abs(c.at - at) < 6);
          if (same) same.half = Math.max(same.half, q.width / 2); else list.push({ at, half: q.width / 2, first: angle(p) < angle(q) });
          out.set(p.road, list);
        }
      }
      return out;
    },
  };
}
