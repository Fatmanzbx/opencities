/** How high one jump goes, in meters: over the trees and onto low roofs. */
export const HIGH = 25;
/** How many jumps in a row keep adding more. After that each one adds as much as the last, for as long as someone keeps going. */
export const JUMPS = 10;
/** As high as jumps go, in meters above the first one, so the city below never gets lost in the haze. */
export const CEILING = 1000;
/** How quickly people come down, in meters per second, every second. */
export const FALL = 13.5;

/** Gliding, in meters per second. `nose` goes from -1, slowly backward, through 0, still in midair, to 1, fast forward. It is almost level, so people cross a whole city. Letting go of the wings falls, and diving is the quick way down. */
export const glideOf = (nose: number) => nose > 0 ? { ahead: 85 * nose, sink: 0.6 * nose } : { ahead: 15 * nose, sink: 0 };

/** How high n jumps in a row go. The first three add the same height, and each later one adds 10 meters more than the one before. */
export const reachOf = (n: number) => { const more = Math.max(0, n - 3); return n * HIGH + 5 * more * (more + 1); };

/** The speed that takes the nth jump to its full height, whenever it is pressed. `up` is how far above the first jump's start someone already is. */
export const launch = (up: number, n: number) => {
  const last = reachOf(JUMPS), to = n <= JUMPS ? reachOf(n) : Math.max(last, up + last - reachOf(JUMPS - 1));
  return Math.sqrt(2 * FALL * Math.max(0.1, Math.min(CEILING - up, Math.max(HIGH / 5, to - up))));
};

/** How fast diving comes down, in meters per second. From the ceiling it takes about ten seconds. */
export const DIVE = 100;
/** The speed up or down after diving for a moment. Someone who already falls faster just keeps falling. */
export const diveOf = (rising: number, dt: number) => rising > -DIVE ? rising + (-DIVE - rising) * Math.min(1, dt * 3) : rising - FALL * dt;
