/** What there is to ride. The coupe is the car, and comes in each of the paints. */
export const RIDES = ["coupe", "carpet", "duck", "tub", "saucer"] as const;
export type RideName = (typeof RIDES)[number];
export const PAINTS = { red: "#a5160f", blue: "#12408f", yellow: "#d8a50d", green: "#1d6b3a", white: "#e6e6e3", black: "#16171a" } as const;
export type PaintName = keyof typeof PAINTS;
/** What can hold someone up in the air. */
export const GEAR = ["jetpack", "balloons", "bird", "broom", "cloud"] as const;
export type GearName = (typeof GEAR)[number];
/** What someone chose to ride and to fly with. */
export type Kit = { ride?: string; paint?: string; gear?: string };

/** The saved choices, or the red coupe and the jetpack where one isn't a choice we have. */
export const rideNamed = (name: unknown): RideName => RIDES.find((r) => r === name) ?? "coupe";
export const paintNamed = (name: unknown): PaintName => (Object.keys(PAINTS) as PaintName[]).find((p) => p === name) ?? "red";
export const gearNamed = (name: unknown): GearName => GEAR.find((g) => g === name) ?? "jetpack";
