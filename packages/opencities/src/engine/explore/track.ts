/** Where someone else was, in the scene's meters. */
export type Step = { x: number; y: number; z: number; turn: number; air: boolean; hover: boolean };
/** How far in the past others are shown, in seconds. Steps come 4 times a second, so there is nearly always a next one to move toward. */
export const LATE = 0.35;
const EVERY = 0.25, FAR = 400;

/** Smooth movement between the few steps that arrive. Times are in seconds. */
export function trackOf(first: Step, now: number) {
  const steps: { at: number; step: Step }[] = [{ at: now - LATE, step: first }];
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  return {
    add(step: Step, now: number) {
      const last = steps.at(-1)!;
      // Nobody sends steps while standing still, so the next one starts from there just before it arrives.
      if (now - last.at > EVERY * 1.8) steps.push({ at: now - EVERY, step: last.step });
      // Someone who went far at once, as from the small map, is simply there.
      if (Math.hypot(step.x - last.step.x, step.y - last.step.y, step.z - last.step.z) > FAR) steps.length = 0;
      steps.push({ at: now, step });
      if (steps.length > 12) steps.shift();
    },
    /** The place at this moment, and how fast they move: over the ground, upward and turning, each second. */
    at(now: number) {
      const t = now - LATE;
      while (steps.length > 2 && steps[1].at <= t) steps.shift();
      const [a, b] = steps;
      if (!b || t < a.at) return { ...a.step, speed: 0, rising: 0, turning: 0, ahead: 0 };
      if (t >= b.at) return { ...b.step, speed: 0, rising: 0, turning: 0, ahead: 0 };
      const long = Math.max(0.02, b.at - a.at), k = (t - a.at) / long, p = a.step, q = b.step, dx = q.x - p.x, dz = q.z - p.z, off = Math.atan2(Math.sin(q.turn - p.turn), Math.cos(q.turn - p.turn)), turn = p.turn + off * k;
      return { x: mix(p.x, q.x, k), y: mix(p.y, q.y, k), z: mix(p.z, q.z, k), turn, air: k < 0.5 ? p.air : q.air, hover: k < 0.5 ? p.hover : q.hover, speed: Math.hypot(dx, dz) / long, rising: (q.y - p.y) / long, turning: off / long, /** Below zero when a ride backs up. */ ahead: (dx * Math.sin(turn) + dz * Math.cos(turn)) / long };
    },
  };
}

/** Who is drawn: the nearest ones, and those already there stay a little longer, so nobody flickers at the edge. Cars are heavy, so only a few of them. */
export function nearestOf<T>(all: { who: T; far: number; shown: boolean; car: boolean }[], most: number, reach: number, cars: number) {
  let left = cars;
  return all.filter((o) => o.far < reach * (o.shown ? 1.1 : 1)).sort((a, b) => a.far * (a.shown ? 0.85 : 1) - b.far * (b.shown ? 0.85 : 1)).filter((o) => !o.car || left-- > 0).slice(0, most).map((o) => o.who);
}
