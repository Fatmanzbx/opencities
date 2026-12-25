/** The furthest north and south that the web map grid goes. Only the poles are left out. */
export const NORTHMOST = 85.05112877980659;

/** The standard web map tile that a spot is in, as [x, y], counted from the date line and from the north. Every spot on Earth has one, whichever city's map it is on. */
export function tileOf([lat, lon]: [lat: number, lon: number], zoom: number): [x: number, y: number] {
  const n = 2 ** zoom, up = (Math.max(-NORTHMOST, Math.min(NORTHMOST, lat)) * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n), y = Math.floor(((1 - Math.asinh(Math.tan(up)) / Math.PI) / 2) * n);
  // A map across the date line counts on past 180 degrees, and the tiles start again there.
  return [((x % n) + n) % n, Math.max(0, Math.min(n - 1, y))];
}
