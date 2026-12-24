/** How high one jump goes, in meters: over the trees and onto low roofs. */
export const HIGH = 25;
/** How many jumps someone gets before landing. All of them together go higher than almost any building. */
export const JUMPS = 10;
/** How quickly people come down, in meters per second, every second. */
export const FALL = 13.5;

/** Gliding, in meters per second: level, slow with the nose up, and fast in a dive. `nose` goes from -1 for up to 1 for down. */
export const glideOf = (nose: number) => nose > 0 ? { ahead: 50 + 35 * nose, sink: 6 + 22 * nose } : { ahead: 50 + 25 * nose, sink: 6 + 2 * nose };

/** How high n jumps in a row go. The first three add the same height, and each later one adds 10 meters more than the one before. */
export const reachOf = (n: number) => { const more = Math.max(0, n - 3); return n * HIGH + 5 * more * (more + 1); };

/** The speed that takes the nth jump to its full height, whenever it is pressed. `up` is how far above the first jump's start someone already is. */
export const launch = (up: number, n: number) => Math.sqrt(2 * FALL * Math.max(HIGH / 5, reachOf(n) - up));
