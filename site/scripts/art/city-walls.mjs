// The brick walls round the Old Town of Warsaw, with their battlements, the Knights' Tower and the Powder Tower.
// The plan follows OpenStreetMap. old-town-walls.json holds, for each wall, [east, north, top, lowest ground, usual ground] every 4 m or less, read from the survey office's laser scan (GUGiK, 0.5 m grid).
// The map has no dry moat and a smoother ground than the real one, so every wall stands on the map's ground with its measured height above the real ground beside it.
//   node site/scripts/art/city-walls.mjs walls.glb
import { readFileSync, writeFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { glb, shape } from "./tools.mjs";

const { hypot, cos, sin, PI, max, min, round, abs } = Math;
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8")), ground = groundOf(read("../../../places/pl/warsaw/scene.json").hills);
const EAST = -20, NORTH = 1060, ZERO = ground(EAST, -NORTH), CORE = [70, 1070];
const BRICK = "brick #98604c", EDGE = "brick #87513f", DARK = "paint #2a2422", STONE = "stone #b7a58e";
const s = shape(), at = ([e, n], y) => [e - EAST, y, NORTH - n], floor = ([e, n]) => ground(e, -n) - ZERO;
const area = (r) => r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);
/** A block with a level top on any outline. */
const block = (m, ring, y0, y1) => { const r = area(ring) > 0 ? ring : [...ring].reverse(); s.skin(m, [y0, y1].map((y) => r.map((p) => at(p, y))), { base: true }); };

const TOWER = 135771918, POWDER = [[-69.7, 1136.4], [-70.4, 1137.1], [-70.9, 1138.2], [-71.1, 1139.3], [-71, 1140.6], [-70.4, 1141.7], [-69.4, 1142.8], [-68.5, 1143.4], [-67.3, 1143.6], [-66.3, 1143.6], [-65.2, 1143.3], [-64.4, 1142.8], [-63.7, 1142.2], [-62.8, 1141.5], [-68.3, 1135.3], [-68.8, 1135.7]];
for (const { id, pts } of read("./old-town-walls.json")) {
  if (id === TOWER) continue;
  const turned = area(pts) > 0 ? pts : [...pts].reverse(), n = turned.length;
  // Trees and gates disturb single readings, so each height is the middle one of its neighbors.
  const high = turned.map((p) => min(8.5, max(0.5, p[2] - (p[3] + p[4]) / 2))), level = turned.map((p, i) => { const near = [-2, -1, 0, 1, 2].map((k) => high[(i + k + n) % n]).sort((a, b) => a - b); return near[2]; });
  const crown = turned.map((p, i) => (level[i] > 2.2 ? 0.75 : 0)), foot = turned.map(floor), top = turned.map((p, i) => foot[i] + level[i] - crown[i] * 0.6);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = turned[i], b = turned[j], L = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], out = [t[1], -t[0]];
    s.quad(BRICK, at(a, foot[i] - 1.2), at(b, foot[j] - 1.2), at(b, top[j]), at(a, top[i]));
    // Battlements stand on the side that looks away from the town.
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], away = out[0] * (mid[0] - CORE[0]) + out[1] * (mid[1] - CORE[1]);
    if (away < 0.45 * hypot(mid[0] - CORE[0], mid[1] - CORE[1]) || !crown[i] || !crown[j] || L < 1.2) continue;
    const m = max(1, round(L / 2.3)), p = (u, d) => [a[0] + t[0] * u + out[0] * d, a[1] + t[1] * u + out[1] * d];
    for (let k = 0; k < m; k++) { const u = ((k + 0.5) * L) / m, w = min(0.8, (L / m) * 0.36), y = top[i] + ((top[j] - top[i]) * u) / L; block(EDGE, [p(u - w, 0.03), p(u + w, 0.03), p(u + w, -0.45), p(u - w, -0.45)], y - 0.1, y + crown[i]); if (k % 2 === 0) s.quad(DARK, at(p(u - 0.09, 0.05), y + 0.1), at(p(u + 0.09, 0.05), y + 0.1), at(p(u + 0.09, 0.05), y + 0.5), at(p(u - 0.09, 0.05), y + 0.5)); }
  }
  const flat = turned.map(([x, y]) => new Vector2(x, y));
  for (const [a, b, c] of ShapeUtils.triangulateShape(flat, [])) s.tri(EDGE, at(turned[a], top[a]), at(turned[b], top[b]), at(turned[c], top[c]));
}
{
  // The Knights' Tower: three walls, open to the town, with a row of openings under the top.
  const o = [-50.1, 972.9], t = [0.6558, -0.7549], n = [0.7549, 0.6558], p = (u, d) => [o[0] + t[0] * u + n[0] * d, o[1] + t[1] * u + n[1] * d], W = 7, D = 4.6, y = floor([-46, 971]), H = 13.3;
  block(BRICK, [p(0, 0), p(W, 0), p(W, 1.1), p(0, 1.1)], y - 1, y + H); block(BRICK, [p(0, 1.1), p(1.1, 1.1), p(1.1, D), p(0, D)], y - 1, y + H); block(BRICK, [p(W - 1.1, 1.1), p(W, 1.1), p(W, D), p(W - 1.1, D)], y - 1, y + H);
  block(EDGE, [p(1.1, 1.1), p(W - 1.1, 1.1), p(W - 1.1, D - 0.6), p(1.1, D - 0.6)], y - 1, y + 5);
  const spot = (m, a, b, c, e, ends) => { const [q, r] = ends, k = (z) => [q[0] + (r[0] - q[0]) * z, q[1] + (r[1] - q[1]) * z]; s.quad(m, at(k(a), y + c), at(k(b), y + c), at(k(b), y + e), at(k(a), y + e)); s.quad(m, at(k(b), y + c), at(k(a), y + c), at(k(a), y + e), at(k(b), y + e)); };
  const face = [p(0, -0.04), p(W, -0.04)]; for (const u of [0.2, 0.47, 0.74]) spot(DARK, u, u + 0.08, H - 2.1, H - 1.2, face); for (const u of [0.24, 0.66]) { spot(STONE, u, u + 0.08, H - 5.2, H - 4.6, face); spot(DARK, u + 0.02, u + 0.07, H - 8.4, H - 7.7, face); }
  for (const e of [[p(-0.04, D), p(-0.04, 0)], [p(W + 0.04, 0), p(W + 0.04, D)]]) for (const u of [0.25, 0.6]) spot(DARK, u, u + 0.11, H - 2.1, H - 1.2, e);
}
{
  // The Powder Tower: a round wall, a ledge, and a steep brick spire with a stone cap.
  const y = floor([-67, 1139.5]), ring = area(POWDER) > 0 ? POWDER : [...POWDER].reverse(), c = [-66.9, 1139.4], grow = (k) => ring.map((q) => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]), lift = (r, h) => r.map((q) => at(q, y + h));
  s.skin(BRICK, [lift(ring, -1.5), lift(ring, 7)], { cap: false }); s.skin(EDGE, [lift(grow(1.03), 6.9), lift(grow(1.05), 7.15), lift(grow(1.05), 8.2), lift(grow(0.9), 8.2), lift(grow(0.9), 7.3)], { base: true });
  const eight = (r, h) => Array.from({ length: 8 }, (_, i) => at([c[0] + r * cos((i * PI) / 4 + 0.39), c[1] + r * sin((i * PI) / 4 + 0.39)], y + h));
  s.skin(BRICK, [eight(2.5, 7.2), eight(1.95, 9), eight(0.75, 13.2)]); s.skin(STONE, [eight(0.9, 13.1), eight(0.95, 13.4), eight(0.6, 14.1), eight(0.3, 14.7)], { base: true });
  for (let i = 1; i < 13; i += 2) { const [a, b] = [ring[(i + 1) % ring.length], ring[(i + 2) % ring.length]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], q = (u) => [m[0] + t[0] * u + t[1] * 0.05, m[1] + t[1] * u - t[0] * 0.05]; s.quad(DARK, at(q(-0.16), y + 4), at(q(0.16), y + 4), at(q(0.16), y + 5.4), at(q(-0.16), y + 5.4)); const v = (u) => [c[0] + (q(u)[0] - c[0]) * 1.06, c[1] + (q(u)[1] - c[1]) * 1.06]; s.quad(DARK, at(v(-0.12), y + 7.5), at(v(0.12), y + 7.5), at(v(0.12), y + 7.9), at(v(-0.12), y + 7.9)); }
}

if (process.argv[2] === "--at") console.log(`${(52.24 + NORTH / 111320).toFixed(6)}, ${(21.011 + EAST / (111320 * cos((52.24 * PI) / 180))).toFixed(6)}`);
else {
  const file = process.argv[2] ?? "walls.glb"; writeFileSync(file, glb(s));
  let n = 0, high = 0; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) high = max(high, p[i]); }
  console.log(`${file}: ${round(n)} triangles, highest point ${high.toFixed(1)} m`);
}
