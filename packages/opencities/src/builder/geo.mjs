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
