import type { Vector2 } from "three";

export type Road = [width: number, ...line: number[]];
/** A place a car stops when the light is red: how far along its route, for cars going forward (1) or back (-1). */
export type Stop = { at: number; way: 1 | -1; first: boolean };
export type Rules = { stops: Stop[][]; /** Seconds into the round of the lights. */ round: { value: number }; /** Who is in the street right now. */ who?: Body[] };
export type Car = { points: Vector2[]; /** Set on a bridge, whose road leaves the ground. */ heights?: number[]; lengths: number[]; total: number; at: number; /** The usual speed. Below zero goes back along the line. */ speed: number; /** The speed right now, never below zero. */ now: number; route: number; /** Free meters in front of it, up to someone in its lane. */ clear?: number };
/** Someone cars brake for: the middle of a round body, in the scene's meters. */
export type Body = { x: number; y: number; z: number; r: number };

/** Seconds of green, then yellow until the second number, and all of it. The other street has the second half. */
export const GREEN = 11, YELLOW = 14, ROUND = 28;
/** Whether a street has green, yellow or red. */
export const lightAt = (round: number, first: boolean) => { const t = (round + (first ? 0 : ROUND / 2)) % ROUND; return t < GREEN ? "green" : t < YELLOW ? "yellow" : "red"; };

/** The countries that drive on the left, by the code a place's id starts with. */
const LEFT = new Set("ag au bb bd bm bn bs bt bw cy dm fj gb gd gg gy hk ie im in jm je jp ke ki kn ky lc lk ls mo mt mu mv mw my mz na np nz pg pk sb sc sg sr sz tc th tl to tt tv tz ug vc vg vi ws za zm zw".split(" "));
export const drivesLeft = (id: string) => LEFT.has(id.split("/")[0]);

/** Joins pieces of the same street end to end, so cars can follow it. The map often splits a street at every crossing. */
export function joined(roads: Road[]): Road[] {
  const ends = new Map<string, number[]>(), used = new Set<number>(), out: Road[] = [];
  roads.forEach(([, ...l], i) => { for (const k of [`${l[0]},${l[1]}`, `${l[l.length - 2]},${l[l.length - 1]}`]) { const e = ends.get(k); if (e) e.push(i); else ends.set(k, [i]); } });
  const back = (l: number[]) => { const r: number[] = []; for (let i = l.length - 2; i >= 0; i -= 2) r.push(l[i], l[i + 1]); return r; };
  /** Adds the straightest next piece to the end, as long as there is one. */
  const grow = (line: number[], width: number) => {
    for (;;) {
      const n = line.length, x = line[n - 2], y = line[n - 1], dx = x - line[n - 4], dy = y - line[n - 3];
      let best: number[] | null = null, which = -1, straight = 0.8;
      for (const i of ends.get(`${x},${y}`) ?? []) {
        if (used.has(i) || roads[i][0] !== width) continue;
        const l = roads[i].slice(1), on = l[0] === x && l[1] === y ? l : back(l), ex = on[2] - x, ey = on[3] - y, k = (dx * ex + dy * ey) / (Math.hypot(dx, dy) * Math.hypot(ex, ey) || 1);
        if (k > straight) { straight = k; best = on; which = i; }
      }
      if (!best) return line;
      used.add(which);
      for (let i = 2; i < best.length; i++) line.push(best[i]);
    }
  };
  roads.forEach(([width, ...line], i) => { if (used.has(i)) return; used.add(i); out.push([width, ...grow(back(grow(line, width)), width)]); });
  return out;
}

/** Where cars wait on one route, from its crossings. Crossings close together count as one, so nobody waits in the middle. */
export function stopsOf(crossings: { at: number; half: number; first: boolean }[], total: number): Stop[] {
  const groups: { from: number; to: number; first: boolean; last: boolean }[] = [];
  for (const c of [...crossings].sort((a, b) => a.at - b.at)) {
    const g = groups[groups.length - 1];
    if (g && c.at - c.half - g.to < 14) { g.to = Math.max(g.to, c.at + c.half); g.last = c.first; } else groups.push({ from: c.at - c.half, to: c.at + c.half, first: c.first, last: c.first });
  }
  // The front of a car stays behind the stop line, which is 5 meters before the crossing.
  return groups.flatMap((g): Stop[] => [{ at: g.from - 8, way: 1, first: g.first }, { at: g.to + 8, way: -1, first: g.last }]).filter((s) => s.at > 0 && s.at < total);
}

/** How far a car can go before it reaches someone in its lane. The car is at x, y, z and goes toward sin, cos. */
export function clearAhead(who: Body[], x: number, y: number, z: number, sin: number, cos: number) {
  let free = Infinity;
  for (const b of who) {
    const dx = b.x - x, dz = b.z - z, along = dx * sin + dz * cos, side = Math.abs(dx * cos - dz * sin);
    // Someone right beside the car, or far above it, isn't in its way.
    if (along > 0.5 && along < 45 && side < 1.2 + b.r && Math.abs(b.y - y) < 2.5) free = Math.min(free, Math.max(0, along - 2.2 - b.r - 1.2));
  }
  return free;
}

/** Each build of the same city puts cars on the same routes in the same order.
 * Check the roads before moving any car, in case the two views loaded different surveys. */
export function copyTraffic(cars: Car[], previous: Car[]) {
  if (cars.length !== previous.length) return false;
  for (const [i, car] of cars.entries()) {
    const old = previous[i];
    if (old.route !== car.route || old.speed !== car.speed || old.total !== car.total || old.points.length !== car.points.length) return false;
    if (car.points.some((p, j) => p.x !== old.points[j].x || p.y !== old.points[j].y || car.heights?.[j] !== old.heights?.[j])) return false;
  }
  cars.forEach((car, i) => { car.at = previous[i].at; car.now = previous[i].now; });
  return true;
}

const FASTER = 3.5, BRAKE = 5, HARD = 9, SPACE = 6.5;
/** Cars that go the same way on the same route, in order. */
export function lanesOf(cars: Car[]) {
  const lanes = new Map<string, Car[]>();
  for (const c of cars) { const k = `${c.route}${c.speed > 0 ? "+" : "-"}`, l = lanes.get(k); if (l) l.push(c); else lanes.set(k, [c]); }
  for (const l of lanes.values()) l.sort((a, b) => a.at * Math.sign(a.speed) - b.at * Math.sign(b.speed));
  return [...lanes.values()];
}
/** Moves every car. With rules, they stop at red lights and behind each other. */
export function moveCars(cars: Car[], dt: number, rules: Rules | null, lanes: Car[][]) {
  if (!rules) for (const c of cars) c.now = Math.min(Math.abs(c.speed), c.now + FASTER * dt);
  else for (const lane of lanes) {
    const { total, route } = lane[0], way = Math.sign(lane[0].speed), stops = rules.stops[route];
    // Too full to keep apart, on a very short street.
    const follow = lane.length > 1 && lane.length * 9 < total;
    lane.forEach((c, i) => {
      let most = Math.min(Math.abs(c.speed), c.now + FASTER * dt);
      if (stops) for (const s of stops) {
        // Cars start their route again at its end, so they also look past it.
        const d = ((((s.at - c.at) * way) % total) + total) % total;
        if (s.way !== way || d > 60 || lightAt(rules.round.value, s.first) === "green") continue;
        // Too late to stop, so it drives on.
        if ((c.now * c.now) / (2 * HARD) > d) continue;
        most = Math.min(most, d < 0.3 ? 0 : Math.sqrt(2 * BRAKE * d));
      }
      if (c.clear !== undefined && c.clear < 45) most = Math.min(most, c.clear < 0.2 ? 0 : Math.sqrt(2 * BRAKE * c.clear));
      if (follow) { const next = lane[(i + 1) % lane.length], gap = ((((next.at - c.at) * way) % total) + total) % total; most = Math.min(most, Math.sqrt(next.now * next.now + 2 * BRAKE * Math.max(0, gap - SPACE))); if (gap < SPACE * 0.9) most = Math.min(most, next.now * 0.6); }
      c.now = Math.max(most, c.now - HARD * 1.5 * dt, 0);
    });
  }
  for (const c of cars) c.at = (((c.at + Math.sign(c.speed) * c.now * dt) % c.total) + c.total) % c.total;
}
