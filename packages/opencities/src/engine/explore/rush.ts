/** Holding forward builds up speed: it starts after `WAIT` seconds, and is all there after `FULL`. Holding on goes into top gear, from `LONG` to `TOP`. */
const WAIT = 0.8, FULL = 3, LONG = 5, TOP = 8;
/** How many times faster people go once it is all there, on foot and flying. Rides have their own top speeds in `drive.ts`. */
export const ON_FOOT = 2.5, FLYING = 2.4;
/** How many times faster than that top gear is, on the ground and flying. */
const GROUND = 2, SKY = 2.5;

/** How long someone has been going forward. Letting go loses it four times as fast, and top gear twelve times, so a short pause on a corner doesn't start it over. */
export const heldFor = (held: number, forward: boolean, dt: number) => forward ? Math.min(TOP, held + dt) : Math.max(0, held - dt * (held > FULL ? 12 : 4));
const ease = (held: number, from: number, to: number) => { const k = Math.min(1, Math.max(0, (held - from) / (to - from))); return k * k * (3 - 2 * k); };
/** From 0, the usual speed, to 1, all of the extra speed. It comes and goes smoothly. */
export const rushOf = (held: number) => ease(held, WAIT, FULL);
/** What top gear multiplies the speed by, from 1 up. It comes in as smoothly. */
export const gearOf = (held: number, flying = false) => 1 + ((flying ? SKY : GROUND) - 1) * ease(held, LONG, TOP);
