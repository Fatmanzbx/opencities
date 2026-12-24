import type { Listed } from "./brand";

/** Where a visitor is, as [latitude, longitude]. */
export type Spot = [number, number];
export const NEAR = "opencities-near";

/** Rounded to a tenth of a degree, about 10 km, which is enough to choose a city and no more. */
export const rounded = ([lat, lon]: Spot): Spot => [Math.round(lat * 10) / 10, Math.round(lon * 10) / 10];
/** What the browser remembered, or null if there is nothing that makes sense. */
export function readSpot(saved: string | null): Spot | null {
  const [lat, lon, ...rest] = (saved || "none").split(",").map(Number);
  return !rest.length && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

const rad = (d: number) => (d * Math.PI) / 180;
/** How far apart two spots are, from 0 to 1 at the other side of the world. */
const apart = (a: Spot, b: Spot) => Math.sin(rad(a[0] - b[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(a[1] - b[1]) / 2) ** 2;
/** The closest city to a spot. Parks don't count. */
export const closest = <P extends Pick<Listed, "kind" | "center">>(places: P[], spot: Spot): P | undefined => places.filter((p) => p.kind === "city").reduce<P | undefined>((best, p) => (best && apart(best.center, spot) <= apart(p.center, spot) ? best : p), undefined);
