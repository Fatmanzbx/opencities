/** How high one jump goes, in meters: over the trees and onto low roofs. */
export const HIGH = 25;
/** How many jumps in a row keep adding more. After that each one adds as much as the last, for as long as someone keeps going. */
export const JUMPS = 10;
/** As high as jumps go, in meters above the first one, so the city below never gets lost in the haze. Mountains raise it. */
export const CEILING = 1000;
/** How far above the highest ground someone can always get. */
const OVER = 300;
/** The ceiling for jumps that start at a height, so the highest mountain on the map is never out of reach. */
export const ceilingOf = (highest: number, from: number) => Math.max(CEILING, highest + OVER - from);
/** How quickly people come down, in meters per second, every second. */
export const FALL = 13.5;

/** Hovering, in meters per second. `nose` goes from -1, slowly backward, through 0, still in midair, to 1, fast forward. It is almost level, so people cross a whole city. Turning it off falls, and diving is the quick way down. */
export const hoverOf = (nose: number) => nose > 0 ? { ahead: 85 * nose, sink: 0.6 * nose } : { ahead: 15 * nose, sink: 0 };

/** How high n jumps in a row go. The first three add the same height, and each later one adds more than the one before: 10 meters more under the usual ceiling. Under a higher one they grow faster, so the tenth always gets about halfway. */
export const reachOf = (n: number, ceiling = CEILING) => { const more = Math.max(0, n - 3), most = JUMPS - 3; return n * HIGH + more * (more + 1) * (0.53 * ceiling - JUMPS * HIGH) / (most * (most + 1)); };

/** The speed that takes the nth jump to its full height, whenever it is pressed. `up` is how far above the first jump's start someone already is. */
export const launch = (up: number, n: number, ceiling = CEILING) => {
  const last = reachOf(JUMPS, ceiling), to = n <= JUMPS ? reachOf(n, ceiling) : Math.max(last, up + last - reachOf(JUMPS - 1, ceiling));
  return Math.sqrt(2 * FALL * Math.max(0.1, Math.min(ceiling - up, Math.max(HIGH / 5, to - up))));
};

/** How fast diving comes down under the usual ceiling, in meters per second. A higher ceiling makes it faster, so coming down from any of them takes about ten seconds. */
export const DIVE = 100;
/** The speed up or down after diving for a moment. Someone who already falls faster just keeps falling. */
export const diveOf = (rising: number, dt: number, ceiling = CEILING) => { const most = (DIVE * ceiling) / CEILING; return rising > -most ? rising + (-most - rising) * Math.min(1, dt * 3) : rising - FALL * dt; };
