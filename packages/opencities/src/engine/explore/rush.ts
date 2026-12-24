/** Holding forward builds up speed: it starts after `WAIT` seconds, and is all there after `FULL`. */
const WAIT = 0.8, FULL = 3;
/** How many times faster people go once it is all there, on foot and flying. Rides have their own top speeds in `drive.ts`. */
export const ON_FOOT = 2.5, FLYING = 2.4;

/** How long someone has been going forward. Letting go loses it four times as fast, so a short pause on a corner doesn't start it over. */
export const heldFor = (held: number, forward: boolean, dt: number) => forward ? Math.min(FULL, held + dt) : Math.max(0, held - dt * 4);
/** From 0, the usual speed, to 1, all of the extra speed. It comes and goes smoothly. */
export const rushOf = (held: number) => { const k = Math.min(1, Math.max(0, (held - WAIT) / (FULL - WAIT))); return k * k * (3 - 2 * k); };
