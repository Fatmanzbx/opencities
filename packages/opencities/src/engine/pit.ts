import type { Ground, Hills } from "./hills.ts";

/** A square below the street, or open stairs down to a passage. `edge` is where the ground is cut open, as [east, south] in local meters. `floor` is what lies inside, as flat pieces with the height of each corner. */
export type Pit = { edge: [x: number, z: number][]; floor: [x: number, z: number, up: number][][] };

/** How many corners the edges may have in all, so a phone can draw them. */
export const EDGES = 96;

type Corner = readonly [number, number, ...number[]];
const holds = (ring: Corner[], x: number, z: number) => {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) is = !is; }
  return is;
};
const spanOf = (ring: Corner[]) => ring.reduce(([a, b, c, d], [x, z]) => [Math.min(a, x), Math.min(b, z), Math.max(c, x), Math.max(d, z)], [Infinity, Infinity, -Infinity, -Infinity]);

/** The height of a flat piece at a spot, from its first corner and the two that make the widest triangle with it. */
function levelOf(piece: [number, number, number][]): Ground {
  const [a] = piece;
  let most = 0, east = 0, south = 0;
  for (let i = 1; i < piece.length; i++) for (let j = i + 1; j < piece.length; j++) {
    const [ux, uz, uy] = piece[i].map((v, k) => v - a[k]), [vx, vz, vy] = piece[j].map((v, k) => v - a[k]), wide = ux * vz - uz * vx;
    if (Math.abs(wide) > Math.abs(most)) [most, east, south] = [wide, (uy * vz - vy * uz) / wide, (vy * ux - uy * vx) / wide];
  }
  return (x, z) => a[2] + (x - a[0]) * east + (z - a[1]) * south;
}

/** Whether a spot is within some meters of a pit. */
export function nearPit(pits: Pit[], room = 2) {
  const spans = pits.map((p) => spanOf(p.edge));
  return (x: number, z: number) => spans.some(([a, b, c, d]) => x > a - room && z > b - room && x < c + room && z < d + room);
}

/** The ground with the pits in it, so people walk on their floors and down their stairs. */
export function sunk(ground: Ground, pits: Pit[]): Ground {
  const all = pits.map((pit) => ({ edge: pit.edge, near: nearPit([pit], 0), floor: pit.floor.map((ring) => ({ ring, level: levelOf(ring) })) }));
  return (x, z) => {
    for (const p of all) if (p.near(x, z) && holds(p.edge, x, z)) return (p.floor.find((f) => holds(f.ring, x, z)) ?? p.floor[0]).level(x, z);
    return ground(x, z);
  };
}

/** The floors of the pits, and a wall wherever the ground or the next piece of floor is higher. Corners are [x, up, z], three for each triangle. */
export function pitWalls(pits: Pit[], ground: Ground, triangulate: (ring: [number, number][]) => number[][]) {
  const position: number[] = [], normal: number[] = [], under = sunk(ground, pits);
  const tri = (n: number[], ...p: number[][]) => { for (const q of p) { position.push(...q); normal.push(...n); } };
  for (const { floor } of pits) for (const ring of floor) {
    const level = levelOf(ring), up = [level(0, 0) - level(1, 0), 1, level(0, 0) - level(0, 1)], long = Math.hypot(...up);
    for (const t of triangulate(ring.map(([x, z]) => [x, z]))) tri(up.map((v) => v / long), ...t.map((i) => [ring[i][0], ring[i][2], ring[i][1]]));
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], far = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (far < 0.01) return;
      let out = [(b[1] - a[1]) / far, (a[0] - b[0]) / far];
      if (holds(ring, (a[0] + b[0]) / 2 + out[0] * 0.02, (a[1] + b[1]) / 2 + out[1] * 0.02)) out = out.map((v) => -v);
      // Short steps, because the ground above bends. Each looks just outside, a little in from its ends, so a corner never finds the wrong neighbor.
      const steps = Math.ceil(far / 4), at = (t: number, look: number) => {
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, s = a[0] + (b[0] - a[0]) * look, u = a[1] + (b[1] - a[1]) * look;
        return { x, z, low: a[2] + (b[2] - a[2]) * t, high: under(s + out[0] * 0.03, u + out[1] * 0.03) };
      };
      for (let k = 0; k < steps; k++) {
        const p = at(k / steps, (k + 0.02) / steps), q = at((k + 1) / steps, (k + 0.98) / steps);
        if (Math.max(p.high - p.low, q.high - q.low) < 0.01) continue;
        const face = [-out[0], 0, -out[1]];
        tri(face, [p.x, p.low, p.z], [q.x, q.low, q.z], [q.x, q.high, q.z]);
        tri(face, [p.x, p.low, p.z], [q.x, q.high, q.z], [p.x, p.high, p.z]);
      }
    });
  }
  return { position, normal };
}

/** Keeps a round body out of the walls of a pit, by the closest place where the ground is too high to step on. */
export function pushIn(ground: Ground, p: { x: number; y: number; z: number }, radius: number, step: number) {
  let touched = false;
  for (let round = 0; round < 3; round++) {
    let deep = 0.001, nx = 0, nz = 0;
    for (let i = 0; i < 16; i++) {
      const dx = Math.sin((i * Math.PI) / 8), dz = Math.cos((i * Math.PI) / 8), high = (r: number) => ground(p.x + dx * r, p.z + dz * r) > p.y + step;
      if (!high(radius)) continue;
      let free = 0, wall = radius;
      for (let k = 0; k < 6; k++) { const half = (free + wall) / 2; if (high(half)) wall = half; else free = half; }
      if (radius - free > deep) [deep, nx, nz] = [radius - free, dx, dz];
    }
    if (!nx && !nz) break;
    p.x -= nx * deep; p.z -= nz * deep;
    touched = true;
  }
  return touched;
}
