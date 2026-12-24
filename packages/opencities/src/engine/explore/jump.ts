/** How high one jump goes, in meters: over the trees and onto low roofs. */
export const HIGH = 25;
/** How many jumps someone gets before landing. */
export const JUMPS = 3;
/** How quickly people come down, in meters per second, every second. */
export const FALL = 13.5;

/** The speed that takes the nth jump to n times the height of one, whenever it is pressed. `up` is how far above the first jump's start someone already is. */
export const launch = (up: number, n: number) => Math.sqrt(2 * FALL * Math.max(HIGH / 5, n * HIGH - up));
