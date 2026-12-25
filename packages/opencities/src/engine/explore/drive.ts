import type { World } from "./collide.ts";

/** Speeds in meters per second: driving, with the boost on, and backward. After holding forward for a while, `RUSH` is added to the first two. */
const TOP = 60, BOOST = 105, REVERSE = 14, RUSH = 50;
const BASE = 2.76, ENDS = [1.45, 0, -1.45], WIDE = 0.95, TALL = 1.4;
type Spot = { x: number; y: number; z: number };
export type Pedals = { gas: number; /** From -1, left, to 1, right. */ steer: number; boost: boolean; air: boolean; /** How much of the extra speed is there, from 0 to 1. */ rush?: number; /** What top gear multiplies the top speed by. */ gear?: number };
export type Drive = ReturnType<typeof driveOf>;

/** How a car moves: it grips the road, slides along walls, and keeps its speed through a jump. */
export function driveOf(world: World) {
  let vx = 0, vz = 0, wheel = 0;
  const spot = { x: 0, y: 0, z: 0 };
  /** Moves the whole length of the car out of any wall. Returns false when there is no room. */
  const settle = (at: Spot, heading: number) => {
    for (let round = 0; round < 4; round++) {
      let free = true;
      for (const o of ENDS) {
        const x = at.x + Math.sin(heading) * o, z = at.z + Math.cos(heading) * o;
        Object.assign(spot, { x, y: at.y, z });
        if (!world.push(spot, WIDE, TALL)) continue;
        const dx = spot.x - x, dz = spot.z - z, far = Math.hypot(dx, dz);
        if (far < 0.002) continue;
        // A push this long would come out on the far side of a building.
        if (far > 3) return false;
        free = false;
        at.x += dx; at.z += dz;
        const into = (vx * dx + vz * dz) / far;
        if (into < 0) { vx -= (dx / far) * into * 1.15; vz -= (dz / far) * into * 1.15; vx *= 0.99; vz *= 0.99; }
      }
      if (free) return true;
    }
    return !ENDS.some((o) => { Object.assign(spot, { x: at.x + Math.sin(heading) * o, y: at.y, z: at.z + Math.cos(heading) * o }); return world.push(spot, WIDE * 0.5, TALL); });
  };
  /** Whether the car would hang over the side of a raised road. */
  const over = (x: number, y: number, z: number, way: number) => [-1, 1].some((s) => { const px = x + Math.sin(way) * 2 + Math.cos(way) * s * WIDE, pz = z + Math.cos(way) * 2 - Math.sin(way) * s * WIDE; return y - world.floor(px, y, pz) > 1.5; });
  /** Along the railing of a raised road, the way to go on without driving over the side. Null at a dead end. */
  const rail = (at: Spot, way: number) => {
    for (let a = 0.02; a < 1.3; a += 0.04) for (const s of [1, -1]) if (!over(at.x + Math.sin(way + a * s) * 0.5, at.y, at.z + Math.cos(way + a * s) * 0.5, way + a * s)) return a * s;
    return null;
  };
  return {
    settle,
    /** Speed along a heading, in meters per second. */
    along: (heading: number) => vx * Math.sin(heading) + vz * Math.cos(heading),
    set(speed: number, heading: number) { vx = Math.sin(heading) * speed; vz = Math.cos(heading) * speed; },
    /** How far the front wheels are turned, in radians. */
    get wheel() { return wheel; },
    /** The road under the car. On a slope that is between its ends, and over an edge the higher end holds it. */
    floor(at: Spot, heading: number) {
      const under = ENDS.map((o) => world.floor(at.x + Math.sin(heading) * o, at.y, at.z + Math.cos(heading) * o)), high = Math.max(...under), low = Math.min(...under);
      return high - low < 1.6 ? (high + low) / 2 : high;
    },
    /** One step. Returns the new heading. */
    step(at: Spot, heading: number, dt: number, { gas, steer, boost, air, rush = 0, gear = 1 }: Pedals) {
      const sin = Math.sin(heading), cos = Math.cos(heading), top = ((boost ? BOOST : TOP) + RUSH * rush) * gear;
      let ahead = vx * sin + vz * cos, side = vx * cos - vz * sin;
      if (gas > 0) ahead += (ahead < 0 ? 40 : ((boost ? 48 : 22) + 30 * rush) * gear * Math.max(0, 1 - ahead / top)) * gas * dt * (air ? 0.6 : 1);
      else if (gas < 0) ahead += (ahead > 0.3 ? 45 : 12 * Math.max(0, 1 + ahead / REVERSE)) * gas * dt * (air ? 0.4 : 1);
      if (!air) {
        ahead -= Math.sign(ahead) * Math.min(Math.abs(ahead), (gas ? 0.3 : 5) * dt);
        // Without the boost, the car eases back to its usual speed.
        if (ahead > top) ahead += (top - ahead) * Math.min(1, dt * 0.8);
      }
      side *= Math.exp(-dt * (air ? 1.2 : 7));
      wheel += (-steer * 0.5 - wheel) * Math.min(1, dt * 7);
      // The wheels turn less at speed, so the car stays easy to hold. In the air, side jets turn it.
      const turn = air ? wheel * 2.6 : Math.max(-1.5, Math.min(1.5, (ahead * Math.tan(wheel / (1 + Math.abs(ahead) * 0.05))) / BASE));
      let to = heading + turn * dt;
      vx = sin * ahead + cos * side; vz = cos * ahead - sin * side;
      const n = Math.max(1, Math.ceil((Math.hypot(vx, vz) * dt) / 0.4));
      for (let i = 0; i < n; i++) {
        const { x, z } = at;
        if (!air && ahead > 1 && at.y - world.ground(x, z) > 1.5 && world.bridge(x, at.y, z) > at.y - 0.8 && over(x, at.y, z, to)) {
          const off = rail(at, to);
          if (off !== null) { to += off; const fast = Math.hypot(vx, vz) * (1 - Math.min(0.5, Math.abs(off) * 0.6)); vx = Math.sin(to) * fast; vz = Math.cos(to) * fast; }
        }
        at.x += (vx * dt) / n; at.z += (vz * dt) / n;
        if (!settle(at, to)) { at.x = x; at.z = z; vx *= -0.2; vz *= -0.2; return settle(at, to) ? to : heading; }
      }
      return to;
    },
  };
}
