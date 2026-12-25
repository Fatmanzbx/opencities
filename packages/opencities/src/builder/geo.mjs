// Flat map math. Scenes use whole half meters east and north of the place's center.
export const METERS = 111320, EARTH = 6378137;
export const project = ([lat0, lon0]) => {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180);
  return {
    to: ({ lat, lon }) => [Math.round((lon - lon0) * kx * 2), Math.round((lat - lat0) * METERS * 2)],
    from: ([x, y]) => ({ lat: lat0 + y / 2 / METERS, lon: lon0 + x / 2 / kx }),
  };
};
/** Square meters, positive when the ring runs counterclockwise. */
export const area = (r) => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 8;
export const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[i], [bx, by] = r[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } return c; };
/** The same test as `inside`, ready for many points: only the edges level with a point are looked at. */
export function insideOf(r, row = 64) {
  const rows = new Map();
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [lo, hi] = [r[i][1], r[j][1]].sort((a, b) => a - b);
    for (let k = Math.floor(lo / row); k <= Math.floor(hi / row); k++) { const l = rows.get(k); if (l) l.push(i, j); else rows.set(k, [i, j]); }
  }
  return ([x, y]) => {
    const l = rows.get(Math.floor(y / row)) ?? [];
    let c = false;
    for (let k = 0; k < l.length; k += 2) { const [ax, ay] = r[l[k]], [bx, by] = r[l[k + 1]]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; }
    return c;
  };
}
export const middle = (r) => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
export const boxOf = (r) => r.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
/** A clean counterclockwise ring without repeated points, or null when there is no area. */
export const tidy = (points) => {
  const r = points.filter((p, i) => { const q = points[(i + 1) % points.length]; return p[0] !== q[0] || p[1] !== q[1]; });
  if (r.length < 3) return null;
  return area(r) < 0 ? r.reverse() : r;
};
/** Drops points that sit within `off` half meters of the line between their neighbors. */
export const simplify = (line, off) => {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length), stack = [[0, line.length - 1]];
  keep[0] = keep[line.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = line[a], dx = line[b][0] - ax, dy = line[b][1] - ay, len = Math.hypot(dx, dy);
    let far = off, at = -1;
    for (let i = a + 1; i < b; i++) { const [x, y] = line[i], d = len ? Math.abs((x - ax) * dy - (y - ay) * dx) / len : Math.hypot(x - ax, y - ay); if (d > far) [far, at] = [d, i]; }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return line.filter((_, i) => keep[i]);
};
/** A transverse Mercator grid on the GRS 80 ellipsoid, as many countries use: meters east of its middle line `lon0` and north of the equator, as [longitude, latitude]. `K` is its scale along that line. */
export function fromMercator(east, north, lon0, K) {
  const F = 1 / 298.257222101, N = F / (2 - F), A = (6378137 / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64), deg = 180 / Math.PI;
  const x = north / (K * A), y = east / (K * A);
  const back = [N / 2 - (2 * N ** 2) / 3 + (37 * N ** 3) / 96, N ** 2 / 48 + N ** 3 / 15, (17 * N ** 3) / 480], up = [2 * N - (2 * N ** 2) / 3 - 2 * N ** 3, (7 * N ** 2) / 3 - (8 * N ** 3) / 5, (56 * N ** 3) / 15];
  let u = x, v = y;
  back.forEach((b, i) => { const j = 2 * (i + 1); u -= b * Math.sin(j * x) * Math.cosh(j * y); v -= b * Math.cos(j * x) * Math.sinh(j * y); });
  const w = Math.asin(Math.sin(u) / Math.cosh(v));
  const lat = up.reduce((s, d, i) => s + d * Math.sin(2 * (i + 1) * w), w), lon = Math.atan2(Math.sinh(v), Math.cos(u));
  return [lon0 + lon * deg, lat * deg].map((d) => Math.round(d * 1e7) / 1e7);
}
