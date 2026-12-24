/** How high one jump goes, in meters: over the trees and onto low roofs. */
export const HIGH = 25;
/** How many jumps someone gets before landing. All of them together go higher than almost any building. */
export const JUMPS = 10;
/** How quickly people come down, in meters per second, every second. */
export const FALL = 13.5;

/** How high n jumps in a row go. The first three add the same height, and each later one adds 10 meters more than the one before. */
export const reachOf = (n: number) => { const more = Math.max(0, n - 3); return n * HIGH + 5 * more * (more + 1); };

/** The speed that takes the nth jump to its full height, whenever it is pressed. `up` is how far above the first jump's start someone already is. */
export const launch = (up: number, n: number) => Math.sqrt(2 * FALL * Math.max(HIGH / 5, reachOf(n) - up));
