/** What there is to ride. The coupe is the car, and comes in each of the paints. */
export const RIDES = ["coupe", "carpet", "duck", "tub", "saucer"] as const;
export type RideName = (typeof RIDES)[number];
export const PAINTS = { red: "#a5160f", blue: "#12408f", yellow: "#d8a50d", green: "#1d6b3a", white: "#e6e6e3", black: "#16171a" } as const;
export type PaintName = keyof typeof PAINTS;
/** What can hold someone up in the air. */
export const GEAR = ["jetpack", "balloons", "bird", "broom", "cloud"] as const;
export type GearName = (typeof GEAR)[number];
/** Every way to get around, in one list. */
export const WAYS = ["walk", ...RIDES, ...GEAR] as const;
export type Way = (typeof WAYS)[number];

export const isRide = (way: Way): way is RideName => (RIDES as readonly string[]).includes(way);
export const isGear = (way: Way): way is GearName => (GEAR as readonly string[]).includes(way);
