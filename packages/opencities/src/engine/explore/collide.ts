import { nearPit, type Pit, pushIn } from "../pit.ts";
import { tunnelAt, WALL_HALF, type Tunnel } from "../tunnel.ts";
import type { Deck, Ground } from "../hills.ts";
import type { Solid } from "../pick.ts";

const CELL = 32;
/** How high a person can step up without jumping, in meters. */
const STEP = 0.6;
/** On a roof, people also get over its low edge and up its slope, even when running. */
const CLIMB = 1.6;
type Piece = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; half: number; prevX: number; prevZ: number; nextX: number; nextZ: number };
export type World = ReturnType<typeof worldOf>;

const inside = (s: Solid, x: number, z: number) => {
  let is = false;
  const y = -z, r = s.ring;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) is = !is; }
  return is;
};

/** What a person can stand on and bump into: the ground, buildings and raised roads. Sorted into squares, so only the nearest are ever looked at. */
export function worldOf(solids: Solid[], ground: Ground, decks: Deck[], roof: (s: Solid, x: number, z: number) => number = (s) => s.high, tunnels: Tunnel[] = [], pits: Pit[] = []) {
  const sunken = nearPit(pits);
  const walls = new Map<string, Solid[]>(), roads = new Map<string, Piece[]>();
  const put = <T>(into: Map<string, T[]>, thing: T, x0: number, z0: number, x1: number, z1: number) => {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = `${i},${j}`, l = into.get(k); if (l) l.push(thing); else into.set(k, [thing]); }
  };
  const setSolids = (current: Solid[], roofAt: typeof roof) => {
    roof = roofAt;
    walls.clear();
    for (const s of current) put(walls, s, s.box.min.x - 2, s.box.min.z - 2, s.box.max.x + 2, s.box.max.z + 2);
  };
  setSolids(solids, roof);
  // Anything thinner than 2 meters is a cable.
  for (const [width, ...l] of decks) if (width >= 2) for (let i = 0; i + 5 < l.length; i += 3) {
    const p = { ax: l[i] / 2, az: -l[i + 1] / 2, ay: l[i + 2] / 2, bx: l[i + 3] / 2, bz: -l[i + 4] / 2, by: l[i + 5] / 2, half: width / 2 + 0.8,
      prevX: i ? l[i - 3] - l[i] : 0, prevZ: i ? l[i + 1] - l[i - 2] : 0,
      nextX: i + 8 < l.length ? l[i + 6] - l[i + 3] : 0, nextZ: i + 8 < l.length ? l[i + 4] - l[i + 7] : 0 };
    put(roads, p, Math.min(p.ax, p.bx) - p.half, Math.min(p.az, p.bz) - p.half, Math.max(p.ax, p.bx) + p.half, Math.max(p.az, p.bz) + p.half);
  }
  const at = <T>(from: Map<string, T[]>, x: number, z: number): T[] => from.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];

  /** The height of the raised road under someone's feet, if they are on one. */
  const bridge = (x: number, y: number, z: number) => {
    let up = -Infinity;
    for (const r of at(roads, x, z)) {
      const dx = r.bx - r.ax, dz = r.bz - r.az, t = Math.max(0, Math.min(1, ((x - r.ax) * dx + (z - r.az) * dz) / (dx * dx + dz * dz || 1)));
      // The round ends fill gaps on the outside of a bend. Over the next piece
      // of the same road, follow its slope instead of standing on the higher end.
      if (t === 0 && (x - r.ax) * r.prevX + (z - r.az) * r.prevZ > 0) continue;
      if (t === 1 && (x - r.bx) * r.nextX + (z - r.bz) * r.nextZ > 0) continue;
      const high = r.ay + (r.by - r.ay) * t;
      if (high > up && high <= y + STEP && Math.hypot(r.ax + dx * t - x, r.az + dz * t - z) <= r.half) up = high;
    }
    return up;
  };

  return {
    ground, setSolids,
    /** The highest thing under someone's feet: the ground, a roof or a bridge. */
    floor(x: number, y: number, z: number) {
      const bore = tunnels.length ? tunnelAt(tunnels, x, y, z) : null;
      if (bore !== null) {
        const deck = bridge(x, y, z);
        if (Math.abs(deck - bore.floor) <= 2) return deck;
        // Some road decks leave a gap between the paving and the tunnel wall.
        if (bore.along >= 0 && bore.along <= bore.length) return bore.floor;
      }
      let up = ground(x, z);
      for (const s of at(walls, x, z)) {
        // Far below or above this roof.
        if (s.low > y + CLIMB || !inside(s, x, z)) continue;
        const high = roof(s, x, z);
        if (high > up && high <= y + (y > ground(x, z) + 2 ? CLIMB : STEP)) up = high;
      }
      return Math.max(up, bridge(x, y, z));
    },
    bridge,
    /** The height of each raised road over a spot, from the lowest up. */
    levels(x: number, z: number) {
      const all: number[] = [];
      for (let y = Infinity; ;) { const h = bridge(x, y, z); if (h === -Infinity) return all.reverse(); all.push(h); y = h - 3; }
    },
    /** Moves a round body out of any wall it is in, so it slides along instead of stopping. */
    push(p: { x: number; y: number; z: number }, radius: number, tall: number) {
      let touched = false;
      for (let round = 0; round < 3; round++) {
        let moved = false;
        for (const s of at(walls, p.x, p.z)) {
          if (s.low > p.y + tall || s.high + 6 <= p.y) continue;
          let near = Infinity, nx = 0, nz = 0;
          const r = s.ring;
          for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
            const ax = r[j].x, az = -r[j].y, dx = r[i].x - ax, dz = -r[i].y - az, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1)));
            const ox = p.x - ax - dx * t, oz = p.z - az - dz * t, d = Math.hypot(ox, oz);
            if (d < near) { near = d; nx = ox; nz = oz; }
          }
          const isIn = inside(s, p.x, p.z);
          if (!isIn && near >= radius) continue;
          // Above this part of the roof there is no wall. From outside, look just past the edge.
          const past = isIn || near < 1e-6 ? 0 : -(near + 0.4) / near, high = roof(s, p.x + nx * past, p.z + nz * past);
          if (high <= p.y + (p.y > ground(p.x, p.z) + 2 ? CLIMB : STEP)) continue;
          const k = near > 1e-6 ? (isIn ? -(near + radius) : radius - near) / near : 0;
          p.x += nx * k; p.z += nz * k;
          moved = touched = true;
        }
        if (!moved) break;
      }
      if (pits.length && sunken(p.x, p.z) && pushIn(ground, p, radius, STEP)) touched = true;
      const padding = radius + WALL_HALF;
      const bore = tunnels.length ? tunnelAt(tunnels, p.x, p.y, p.z, 0, padding) : null;
      if (!bore) return touched;
      const distance = Math.abs(bore.side) - bore.half;
      if (Math.abs(distance) >= padding) return touched;
      const shift = ((distance > 0 ? padding : -padding) - distance) * Math.sign(bore.side);
      p.x += shift * bore.dz; p.z -= shift * bore.dx;
      return true;
    },
    /** Everything standing within some meters of a spot, and a little more. */
    near(x: number, z: number, r: number) {
      const found = new Set<Solid>();
      for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const s of walls.get(`${i},${j}`) ?? []) found.add(s);
      return [...found];
    },
    /** Everything standing near a line between two spots. */
    between(ax: number, az: number, bx: number, bz: number) {
      const found = new Set<Solid>(), n = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL / 2)) || 1;
      for (let i = 0; i <= n; i++) for (const s of at(walls, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) found.add(s);
      return [...found];
    },
  };
}
