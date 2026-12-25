/** The sums behind walking with a headset, apart from three.js so they can be tested. Angles are like the rest of roaming: 0 is north, and they grow toward the west. */

/** What someone with a headset asks for in one step. */
export type Roam = {
  /** Where they look. */
  facing: number;
  /** The stick, from -1 to 1 each way. */
  ahead: number; side: number;
  fast: boolean;
  /** 1 rises, -1 comes down, and 0 stays. */
  lift: number;
  /** How far they really walked in their room, in meters east and south. */
  step: [x: number, z: number];
};

/** Meters a second. Real walking speeds, because the fast ones on a screen make people sick in a headset. */
export const PACE = { walk: 3, run: 8, fly: 14, rush: 45, lift: 8, climb: 25 };
const TURN = Math.PI / 6, DEAD = 0.15;
/** Someone whose head is lower than this sits down, and is lifted to the height of someone who stands. */
const SEATED = 1.35, STANDING = 1.65;

/** A stick near its middle counts as let go, and grows from there without a jump. */
export const stick = (v = 0) => (Math.abs(v) < DEAD ? 0 : (Math.sign(v) * (Math.min(1, Math.abs(v)) - DEAD)) / (1 - DEAD));

/** Turns in steps of 30 degrees, once for each push of the stick. Turning smoothly makes many people sick. */
export function snap() {
  let armed = true;
  return (x: number) => {
    if (Math.abs(x) < 0.4) armed = true;
    if (!armed || Math.abs(x) < 0.7) return 0;
    armed = false;
    return -Math.sign(x) * TURN;
  };
}

/** A direction in the room, turned the way the room stands in the city. */
export const turned = (x: number, z: number, turn: number): [x: number, z: number] => [Math.cos(turn) * x + Math.sin(turn) * z, Math.cos(turn) * z - Math.sin(turn) * x];

/** How many meters to raise someone who sits. */
export const raiseFor = (head: number) => (head < SEATED ? STANDING - head : 0);

/** How far they move in one step, in meters east and south. */
export function strideOf({ facing, ahead, side, fast, step }: Roam, flying: boolean, dt: number): [x: number, z: number] {
  const long = Math.max(1, Math.hypot(ahead, side)), pace = ((flying ? (fast ? PACE.rush : PACE.fly) : fast ? PACE.run : PACE.walk) * dt) / long;
  return [(Math.cos(facing) * side - Math.sin(facing) * ahead) * pace + step[0], (-Math.cos(facing) * ahead - Math.sin(facing) * side) * pace + step[1]];
}

/** How far the haze sits. It comes closer, and so fewer buildings are drawn, when the headset can't keep up. It never goes back out, so it doesn't swing to and fro. */
export function pacer(most: number, least = 1100) {
  let far = most, sum = 0, count = 0, wait = 4000;
  return (ms: number, target: number) => {
    // The first seconds load the streets, and a long gap means that the headset was put down.
    if (ms > 500) return far;
    if (wait > 0) { wait -= ms; return far; }
    sum += ms; count++;
    if (sum < 1500) return far;
    if (sum / count > target * 1.3 && far > least) { far = Math.max(least, far * 0.75); wait = 2500; }
    sum = count = 0;
    return far;
  };
}
