// The Warsaw Barbican: a brick horseshoe with a crown of battlements and four towers with pointed tile roofs.
// The plan follows OpenStreetMap, and the heights follow the survey office's laser scan (GUGiK, 0.5 m grid). Windows and brickwork are drawn by eye from openly licensed photos.
// In meters: x east, y up from the street inside, z south. The dry moat around it isn't on the map, so the walls only go a little below the street.
//   node site/scripts/art/barbican.mjs barbican.glb
import { writeFileSync } from "node:fs";
import { glb, shape } from "./tools.mjs";

const { hypot, cos, sin, PI, max, min, round, abs } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const EAST = -56, NORTH = 1178.5, LOW = -1.6;
const BRICK = "brick #bd9179", EDGE = "brick #ad7a62", TILE = "tile #b95a3a", STONE = "stone #b9a48c", DARK = "paint #2c2624", LEAD = "lead #4d5553", IRON = "metal #2f3234";
const s = shape(), P = ([e, n], y) => [e - EAST, y, NORTH - n];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => hypot(...a), go = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

// The outer and inner face of the horseshoe, from the southeast end round the west to the northeast end.
const OUT = [[-47.6, 1170.8], [-49.4, 1170], [-54.2, 1170.4], [-57.1, 1171.5], [-58.7, 1170.6], [-62.7, 1172.6], [-63.1, 1174.2], [-66.1, 1175.4], [-67, 1176], [-67.8, 1176.9], [-68.8, 1178.2], [-69.4, 1179.7], [-69.6, 1181.2], [-69.6, 1182.3], [-69.2, 1184.4], [-68.7, 1185.5], [-67.3, 1187.4], [-65.3, 1188.9], [-64.1, 1189.4], [-62.7, 1189.5], [-61, 1189.3], [-57.8, 1187.9], [-55.8, 1186.8], [-51.3, 1184.3], [-46.4, 1181.8], [-42.4, 1179.7], [-41.7, 1179.3]];
const IN = [[-48.6, 1171.2], [-50.9, 1172.3], [-56.6, 1174.8], [-61.1, 1176.7], [-63.4, 1177.7], [-64.9, 1178.5], [-65.6, 1179.2], [-66.1, 1180], [-66.5, 1181], [-66.6, 1182], [-66.4, 1183.3], [-65.6, 1184.7], [-64.4, 1185.8], [-63.3, 1186.3], [-61.7, 1186.3], [-60, 1185.7], [-52.5, 1182], [-47.6, 1179.5], [-43, 1177.2]];
const reach = (line) => { let t = 0; const at = line.map((p, i) => [(t += i ? len(sub(p, line[i - 1])) : 0), p]); return { long: t, at: (q) => { let i = 1; while (i < at.length - 1 && at[i][0] < q) i++; const [a, p] = at[i - 1], [b, r] = at[i]; return go(p, r, min(1, max(0, (q - a) / (b - a)))); } }; };
const inner = reach(IN), outer = reach(OUT);
/** The spot on the outer face straight across from a spot on the inner one. */
const across = (p, d) => { let best = null; for (let q = 0; q <= outer.long; q += 0.05) { const o = outer.at(q), v = sub(o, p), l = len(v), side = abs(v[0] * d[0] + v[1] * d[1]) / l; if (l < 5.2 && side < 0.06 && (!best || l < best[1])) best = [o, l]; } return best?.[0]; };
const N = 150, posts = [];
for (let i = 0; i <= N; i++) { const q = (inner.long * i) / N, p = inner.at(q), a = inner.at(max(0, q - 1)), b = inner.at(min(inner.long, q + 1)), d = sub(b, a), l = len(d); posts.push({ q, p, o: across(p, [d[0] / l, d[1] / l]) ?? null, n: [-d[1] / l, d[0] / l] }); }
for (const [i, w] of posts.entries()) if (!w.o) { const near = posts.filter((x) => x.o).sort((x, y) => abs(x.q - w.q) - abs(y.q - w.q))[0], gap = len(sub(near.o, near.p)), v = sub(near.o, near.p); w.o = [w.p[0] + (v[0] / gap) * gap, w.p[1] + (v[1] / gap) * gap]; posts[i] = w; }

// The bastion is the round part in the west. Its outer wall rises above the roof, and carries the battlements.
const bastion = ({ o }) => o[0] < -56.9 && !(o[1] < 1174.6), GATE = inner.long * 0.487, HALF = 2.05;
const arch = (q) => { const u = abs(q - GATE) / HALF; return u >= 1 ? null : 2.1 + 2.5 * Math.sqrt(max(0, 1 - u ** 1.7)); };
const top = (w) => (bastion(w) ? 9.4 : 8.75);
for (let i = 0; i < N; i++) {
  const a = posts[i], b = posts[i + 1], ga = arch(a.q), gb = arch(b.q), open = ga !== null || gb !== null, ya = open ? ga ?? 0 : LOW, yb = open ? gb ?? 0 : LOW;
  s.quad(BRICK, P(a.o, ya), P(b.o, yb), P(b.o, top(b)), P(a.o, top(a))); s.quad(BRICK, P(b.p, yb), P(a.p, ya), P(a.p, 8.05), P(b.p, 8.05));
  if (open) { s.quad(EDGE, P(a.o, ya), P(a.p, ya), P(b.p, yb), P(b.o, yb)); s.quad(BRICK, P(a.o, LOW), P(b.o, LOW), P(b.o, 0.02), P(a.o, 0.02)); }
  // Tiles slope down to the courtyard and stand a little over the wall.
  const over = (w) => [w.p[0] + (w.p[0] - w.o[0]) * 0.1, w.p[1] + (w.p[1] - w.o[1]) * 0.1], back = (w) => (bastion(w) ? go(w.o, w.p, 0.17) : [w.o[0] + (w.o[0] - w.p[0]) * 0.06, w.o[1] + (w.o[1] - w.p[1]) * 0.06]);
  s.quad(TILE, P(over(a), 7.95), P(over(b), 7.95), P(back(b), top(b) - 0.05), P(back(a), top(a) - 0.05)); s.quad(EDGE, P(over(b), 7.8), P(over(a), 7.8), P(over(a), 7.95), P(over(b), 7.95)); s.quad(EDGE, P(over(a), 7.8), P(over(b), 7.8), P(b.p, 7.7), P(a.p, 7.7));
}
/** A block on a round wall: from u0 to u1 along it, y0 to y1, standing out by d. */
const round3 = (f, m, u0, u1, y0, y1, d0, d1) => { const c = [[u0, d0], [u1, d0], [u1, d1], [u0, d1]].map(([u, d]) => f(u, d)); s.skin(m, [y0, y1].map((y) => c.map((p) => P(p, y))), { base: true }); };
{
  const line = posts.filter(bastion).map((w) => w.o), path = reach(line), f = (u, d) => { const p = path.at(u), a = path.at(max(0, u - 0.4)), b = path.at(min(path.long, u + 0.4)), t = sub(b, a), l = len(t); return [p[0] + (t[1] / l) * -d * sideways, p[1] - (t[0] / l) * -d * sideways]; };
  var sideways = 1; { const c = [-62.5, 1182], p = path.at(path.long / 2), q = f(path.long / 2, 1); if (len(sub(q, c)) < len(sub(p, c))) sideways = -1; }
  const n = round(path.long / 1.25), step = path.long / n;
  // Small arches carry the crown, a band runs along it, and the merlons have swallowtail tops.
  for (let i = 0; i < n * 2; i++) { const u = ((i + 0.5) * step) / 2; round3(f, EDGE, u - 0.13, u + 0.13, 8.15, 8.85, -0.1, 0.28); }
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * step; round3(f, BRICK, i * step, (i + 1) * step, 8.8, 9.75, -0.35, 0.3); round3(f, BRICK, u - 0.36, u + 0.36, 9.75, 10.55, -0.3, 0.25);
    round3(f, STONE, u - 0.42, u - 0.1, 10.5, 10.85, -0.34, 0.3); round3(f, STONE, u + 0.1, u + 0.42, 10.5, 10.85, -0.34, 0.3); round3(f, STONE, u - 0.42, u + 0.42, 10.45, 10.58, -0.34, 0.3);
  }
  for (const u of [0.12, 0.24, 0.36, 0.66, 0.78, 0.9]) { const v = path.long * u; round3(f, DARK, v - 0.13, v + 0.13, 3.2, 4, -0.05, 0.03); round3(f, DARK, v - 0.16, v + 0.16, 6.7, 7, -0.05, 0.03); }
  // A stone edge round the gate.
  const mid = posts.filter((w) => arch(w.q) !== null);
  for (let i = 0; i + 1 < mid.length; i++) { const [a, b] = [mid[i], mid[i + 1]], out = (w, d, y) => P([w.o[0] + ((w.o[0] - w.p[0]) / len(sub(w.o, w.p))) * d, w.o[1] + ((w.o[1] - w.p[1]) / len(sub(w.o, w.p))) * d], y); s.quad(EDGE, out(a, 0.06, arch(a.q)), out(b, 0.06, arch(b.q)), out(b, 0.06, arch(b.q) + 0.4), out(a, 0.06, arch(a.q) + 0.4)); }
}

// Four towers: round outside, with a flat back on the courtyard's wall. [middle, radius, eaves, tip, does its flat end face the bridge to the Old Town?]
const TOWERS = [[[-51.95, 1170.04], 2.4, 9.15, 13.6, [-47.9, 1170.9]], [[-60.33, 1172.35], 2.5, 9.0, 13.4], [[-53.64, 1185.38], 2.7, 9.0, 13.4], [[-44.48, 1180.59], 2.4, 9.2, 13.8, [-41.9, 1179]]];
for (const [c, r, eave, tip, end] of TOWERS) {
  // The nearest spot on the inner wall gives the flat back.
  let foot = null; for (let q = 0; q < inner.long; q += 0.05) { const p = inner.at(q), l = len(sub(p, c)); if (!foot || l < foot[1]) foot = [p, l]; }
  const [back, deep] = foot, v = [(c[0] - back[0]) / deep, (c[1] - back[1]) / deep], w = [v[1], -v[0]], at = (a, k, x) => [c[0] + w[0] * a + v[0] * k + w[0] * x, c[1] + w[1] * a + v[1] * k + w[1] * x];
  const plan = (e) => [...Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * PI; return at((r + e) * cos(a), (r + e) * sin(a), 0); }), at(-r - e, -deep - e * 0.7, 0), at(r + e, -deep - e * 0.7, 0)];
  // `skin` wants points counterclockwise from above.
  const spin = (list) => { let area = 0; list.forEach((p, i) => { const q = list[(i + 1) % list.length]; area += p[0] * q[1] - q[0] * p[1]; }); return area > 0 ? list : [...list].reverse(); };
  const ring = (e, y) => spin(plan(e)).map((p) => P(p, y)), peak = [c[0] - v[0] * deep * 0.3, c[1] - v[1] * deep * 0.3], cone = (t, y) => spin(plan(0.42)).map((p) => P(go(p, peak, t), y));
  s.skin(BRICK, [ring(0, LOW), ring(0, eave - 0.5)], { cap: false }); s.skin(EDGE, [ring(0.12, eave - 0.5), ring(0.2, eave)], { cap: false, base: true });
  s.skin(TILE, [cone(0, eave - 0.05), cone(0.12, eave + 0.38), cone(0.5, mix(eave, tip, 0.47)), cone(0.93, tip - 0.35)], { base: true }); s.skin(LEAD, [cone(0.9, tip - 0.5), cone(0.93, tip - 0.1), cone(0.99, tip + 0.35)]);
  s.bar(IRON, P(peak, tip), P(peak, tip + 2), 0.07); s.bar(IRON, P(peak, tip + 1.1), P(peak, tip + 1.3), 0.2);
  const hole = (a, y, wide, high) => { const p = (k, d) => at((r + d) * cos(a) - sin(a) * k, (r + d) * sin(a) + cos(a) * k, 0); s.quad(DARK, ...[[wide, y], [-wide, y], [-wide, y + high], [wide, y + high]].map(([k, h]) => P(p(k, 0.04), h))); s.quad(DARK, ...[[-wide, y], [wide, y], [wide, y + high], [-wide, y + high]].map(([k, h]) => P(p(k, 0.04), h))); };
  for (const a of [0.32, 0.5, 0.68]) hole(a * PI, eave - 2, 0.1, 0.55); for (const a of [0.38, 0.62]) hole(a * PI, 2.7, 0.14, 0.75); hole(0.5 * PI, 5, 0.12, 0.6);
  if (!end) continue;
  // The towers by the bridge end in a flat face with two tall niches, and rows of brick teeth where a wall was meant to go on.
  const a = at(end[0] > c[0] === w[0] > 0 ? r : -r, -deep, 0), b = at(end[0] > c[0] === w[0] > 0 ? r : -r, r * 0.35, 0), d = [w[0] * (end[0] > c[0] === w[0] > 0 ? 1 : -1), w[1] * (end[0] > c[0] === w[0] > 0 ? 1 : -1)], put = (t, e) => { const p = go(a, b, t); return [p[0] + d[0] * e, p[1] + d[1] * e]; };
  const slab = (m, t0, t1, y0, y1, e) => { const q = spin([put(t0, -0.3), put(t1, -0.3), put(t1, e), put(t0, e)]); s.skin(m, [y0, y1].map((y) => q.map((p) => P(p, y))), { base: true }); };
  slab(BRICK, 0, 1, LOW, eave - 0.6, 0.15);
  for (let y = 0.3; y < eave - 1.6; y += 0.42) { slab(EDGE, 0.02, 0.3, y, y + 0.2, 0.5); slab(EDGE, 0.72, 0.98, y, y + 0.2, 0.5); }
  slab(EDGE, 0, 1, -0.2, 0.9, 0.55); slab(EDGE, 0.02, 0.98, 3.6, 3.85, 0.45); for (const y of [1.2, 4.6]) slab(DARK, 0.38, 0.64, y, y + 2.1, 0.17);
}
// Round holes under the eaves between the towers, and arrow slits lower down.
for (const w of posts) if (!bastion(w) && round(w.q / 0.28) % 6 === 0) { const l = len(sub(w.o, w.p)), out = (e, k) => [w.o[0] + ((w.o[0] - w.p[0]) / l) * e + w.n[1] * k, w.o[1] + ((w.o[1] - w.p[1]) / l) * e - w.n[0] * k]; for (const [y, wide, high] of [[7.2, 0.14, 0.28], [3.4, 0.1, 0.7]]) { const q = [out(0.04, -wide), out(0.04, wide)]; s.quad(DARK, P(q[0], y), P(q[1], y), P(q[1], y + high), P(q[0], y + high)); s.quad(DARK, P(q[1], y), P(q[0], y), P(q[0], y + high), P(q[1], y + high)); } }

if (process.argv[2] === "--at") console.log(`${(52.24 + NORTH / 111320).toFixed(6)}, ${(21.011 + EAST / (111320 * cos((52.24 * PI) / 180))).toFixed(6)}`);
else {
  const file = process.argv[2] ?? "barbican.glb"; writeFileSync(file, glb(s));
  let n = 0, high = 0; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) high = max(high, p[i]); }
  console.log(`${file}: ${round(n)} triangles, ${high.toFixed(1)} m tall`);
}
