// The POLIN Museum of the History of Polish Jews in Warsaw, drawn in code and saved as a .glb file for npm run landmark.
// The outline, the height and the roof's curves are measured from GUGiK's open surface model (NMPT, 0.5 m). The openings are read from openly licensed photos, straightened with the corners of each front.
// Run with: node site/scripts/art/polin.mjs polin.glb, then:
//   npm run landmark -- places/pl/warsaw polin.glb --building w186141946 --at "$(node site/scripts/art/polin.mjs --at)" ...
import { readFileSync, writeFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { glb, shape } from "./tools.mjs";

const { cos, sin, PI, hypot, max, min, round } = Math, mix = (a, b, t) => a + (b - a) * t;
// Everything is in meters along the street front (u, to the northeast), toward the back (v, to the northwest), and above the square (y), which is 107.8 m above the sea.
const CORNER = [52.2489627, 20.9929895], TURN = (32.012 * PI) / 180, SPOT = [32.6, 32.8], KY = 111320, KX = KY * cos((CORNER[0] * PI) / 180);
const east = (u, v) => u * cos(TURN) - v * sin(TURN), north = (u, v) => u * sin(TURN) + v * cos(TURN);
const at = [CORNER[0] + north(...SPOT) / KY, CORNER[1] + east(...SPOT) / KX].map((v) => v.toFixed(6)).join(", ");
if (process.argv[2] === "--at") { console.log(at); process.exit(); }

const s = shape(), P = (u, v, y) => [east(u - SPOT[0], v - SPOT[1]), y, -north(u - SPOT[0], v - SPOT[1])];
let seed = 11;
const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, pick = (list) => list[Math.floor(chance() * list.length)];

const PRINTED = ["#a3bab2", "#9db5ad", "#a9beb6", "#98b1a9"], BEHIND = ["#7f9893", "#7a938e"], COPPER = "metal #4d625c", BACK = "concrete #465552", RIM = "metal #66777a", STEEL = "metal #59656a", GRATE = "metal #6d7a78";
const GLASS = "glass #5d707a", CLEAR = "glass #8297a0", STONE = "concrete #c8b595", CREAM = "lamp #cfc6a4", PALE = "concrete #cbc8bf", ROOF = "concrete #83867f";

// ---------- The four fronts ----------
const TOP = 19.2, FOOT = -1.6, WIDE = 67.4, GAP = 1.15, FIN = 0.36, U0 = -1.1, U1 = U0 + WIDE, V0 = -0.9, V1 = V0 + WIDE;
/** Each front runs counterclockwise: t is meters along it, and out is meters in front of the glass skin. */
const FRONT = {
  south: (t, y, out = 0) => P(U0 + t, V0 - out, y),
  east: (t, y, out = 0) => P(U1 + out, V0 + t, y),
  north: (t, y, out = 0) => P(U1 - t, V1 + out, y),
  west: (t, y, out = 0) => P(U0 - out, V1 - t, y),
};
const area = (r) => r.reduce((n, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return n + x * b - a * y; }, 0) / 2, ccw = (r) => (area(r) < 0 ? [...r].reverse() : r);
/** A flat shape on a front, facing out. */
function face(m, on, ring, out, holes = []) {
  const all = [ring, ...holes], pts = all.flat(), v2 = all.map((r) => r.map(([a, b]) => new Vector2(a, b)));
  for (const [a, b, c] of ShapeUtils.triangulateShape(v2[0], v2.slice(1))) { const [A, B, C] = [pts[a], pts[b], pts[c]], left = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0, q = ([t, y]) => on(t, y, out); left ? s.tri(m, q(A), q(B), q(C)) : s.tri(m, q(A), q(C), q(B)); }
}
/** A ring moved outward by k. */
function wider(ring, k) {
  const r = ccw(ring), n = r.length;
  return r.map((p, i) => {
    const a = r[(i + n - 1) % n], b = r[(i + 1) % n], d = (p, q) => { const l = hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; }, e = d(a, p), f = d(p, b), x = e[1] + f[1], y = -e[0] - f[0], l = max(0.6, (x * x + y * y) / 2);
    return [p[0] + (x * k) / l, p[1] + (y * k) / l];
  });
}
/** Rounds the corners of a ring, except those listed. */
const soft = (ring, keep = []) => ring.flatMap((p, i) => { if (keep.includes(i)) return [p]; const a = ring.at(i - 1), b = ring[(i + 1) % ring.length], near = (q) => { const l = hypot(q[0] - p[0], q[1] - p[1]), k = min(0.45, 0.9 / l); return [mix(p[0], q[0], k), mix(p[1], q[1], k)]; }, [x, y] = [near(a), near(b)]; return [0, 0.33, 0.67, 1].map((t) => [0, 1].map((j) => (1 - t) ** 2 * x[j] + 2 * t * (1 - t) * p[j] + t * t * y[j])); });
/** Where a line straight up at t is inside a ring. */
const inside = (ring, t) => { const y = []; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; if (a[0] <= t !== b[0] <= t) y.push(a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0])); }); y.sort((p, q) => p - q); return Array.from({ length: y.length / 2 }, (_, i) => [y[i * 2], y[i * 2 + 1]]); };
/** A dark metal frame around an opening, and its sides going back to `deep`. */
function frame(on, ring, deep, { wide = 0.3, m = RIM, side = m } = {}) {
  const r = ccw(ring), o = wider(r, wide);
  r.forEach((a, i) => { const j = (i + 1) % r.length, b = r[j], c = o[i], d = o[j]; s.quad(m, on(...c, 0.1), on(...d, 0.1), on(...b, 0.1), on(...a, 0.1)); s.quad(m, on(...c, -FIN), on(...d, -FIN), on(...d, 0.1), on(...c, 0.1)); s.quad(side, on(...a, 0.1), on(...b, 0.1), on(...b, -deep), on(...a, -deep)); });
}
const line = (m, on, a, b, out, w, h = w) => s.bar(m, on(...a, out), on(...b, out), w, h);

/** The glass skin, drawn as a dull metal because the printed glass is milky and isn't lit like a window: printed panels set at an angle, with strips of copper between them, in 11 rows. */
function skin(on, openings, shades) {
  const n = 96, wide = WIDE / n, rows = 11, bottom = 0.05, high = (TOP - bottom) / rows, e = 0.015;
  for (let i = 0; i < n; i++) {
    const a = i * wide, tones = Array.from({ length: rows }, () => [pick(PRINTED), pick(BEHIND)]), depth = (t) => -FIN * (1 - (t - a) / wide);
    // Cut the strip wherever an opening has a corner, so every piece has straight edges.
    const cuts = [a, ...openings.flat().map(([t]) => t).filter((t) => t > a + 0.01 && t < a + wide - 0.01), a + wide].sort((p, q) => p - q);
    for (let c = 0; c + 1 < cuts.length; c++) {
      const [x, z] = [cuts[c], cuts[c + 1]]; if (z - x < 0.005) continue;
      // The free parts between the openings, as [low at x, low at z, high at x, high at z].
      const gaps = openings.flatMap((ring) => { const p = inside(ring, x + 0.002), q = inside(ring, z - 0.002); return p.map(([lo, hi], k) => [lo, q[k]?.[0] ?? lo, hi, q[k]?.[1] ?? hi]); }).sort((p, q) => p[0] - q[0]), free = [];
      let from = [bottom, bottom]; for (const [p, q, r, t] of gaps) { free.push([...from, p, q]); from = [max(from[0], r), max(from[1], t)]; } free.push([...from, TOP, TOP]);
      for (const [p, q, r, t] of free) for (let k = 0; k < rows; k++) {
        const lo = bottom + k * high + e, hi = bottom + (k + 1) * high - e, la = min(hi, max(lo, p)), lb = min(hi, max(lo, q)), ha = max(la, min(hi, r)), hb = max(lb, min(hi, t));
        if (ha - la < 0.01 && hb - lb < 0.01) continue;
        const y = (la + hb) / 2, mid = (x + z) / 2, dark = shades.some(([x0, x1, y0, y1]) => mid > x0 && mid < x1 && y > y0 && y < y1);
        s.quad(`metal ${tones[k][dark ? 1 : 0]}`, on(x, la, depth(x)), on(z, lb, depth(z)), on(z, hb, depth(z)), on(x, ha, depth(x)));
        if (c + 2 === cuts.length && hb - lb > 0.02) s.quad(COPPER, on(z, lb, 0), on(z, lb, -FIN), on(z, hb, -FIN), on(z, hb, 0));
      }
    }
  }
}
/** The wall behind the skin, with grated walkways in the gap between them. */
function wall(on, holes, stops) {
  face(BACK, on, [[GAP, FOOT], [WIDE - GAP, FOOT], [WIDE - GAP, TOP - 0.3], [GAP, TOP - 0.3]], -GAP, holes);
  s.quad(PALE, on(0, FOOT, -0.3), on(WIDE, FOOT, -0.3), on(WIDE, 0.05, -0.3), on(0, 0.05, -0.3));
  s.quad(PALE, on(0, 0.05, -0.3), on(WIDE, 0.05, -0.3), on(WIDE - GAP, 0.05, -GAP), on(GAP, 0.05, -GAP));
  s.quad(GRATE, on(0.3, TOP - 0.15, -FIN), on(WIDE - 0.3, TOP - 0.15, -FIN), on(WIDE - GAP - 0.5, TOP - 0.15, -GAP - 0.5), on(GAP + 0.5, TOP - 0.15, -GAP - 0.5));
  for (const y of [3.5, 7, 10.5, 14]) { let from = 0.4; for (const [a, b] of [...stops, [WIDE - 0.4, WIDE]]) { if (a - from > 1) line(GRATE, on, [from, y], [a, y], -0.72, 0.62, 0.06); from = b; } }
}
/** Panes in one plane, with a grid of bars. */
const pane = (m, on, ring, out, ups, across, w = 0.09) => {
  face(m, on, ring, out);
  bars(on, ring, out + 0.05, ups, across, w);
};
function bars(on, ring, out, ups, across, w = 0.09, m = STEEL) {
  for (const t of ups) for (const [lo, hi] of inside(ring, t)) line(m, on, [t, lo], [t, hi], out, w, w * 1.6);
  const flip = ring.map(([a, b]) => [b, a]);
  for (const y of across) for (const [lo, hi] of inside(flip, y)) line(m, on, [lo, y], [hi, y], out, w, w);
}
const box4 = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], steps = (a, b, d) => Array.from({ length: max(0, Math.floor((b - a) / d + 0.01) + 1) }, (_, i) => a + i * d);

// East: the entrance, facing the Monument to the Ghetto Heroes. Positions are v + 0.9.
{
  const on = FRONT.east, gate = [[27.57, -0.4], [27.57, 0], [21.9, 11.2], [18.6, 17.8], [17.8, 18.2], [11.65, 18.15], [11.29, 17.4], [12.6, 10.6], [13.93, 6.45], [13.93, 5.4], [12, 0], [12, -0.4]];
  const back = [[25.9, -0.4], [25.9, 0], [20.5, 10.4], [17.8, 15.75], [15.5, 16.9], [12.7, 16.9], [12.1, 15.6], [13.12, 10.9], [14.19, 6.7], [13.9, 5.4], [13.45, 0], [13.45, -0.4]], DEEP = 6.5;
  const tri = [[0, 1.55], [5.74, 1.55], [0, 9.05]], sign = box4(43.75, 49.85, 1.9, 4.4);
  skin(on, [wider(gate, 0.3), [[-0.01, 1.25], [6.15, 1.25], [-0.01, 9.45]], wider(sign, 0.2)], [[29.5, 34, 8.8, 10.5], [31, 43.6, 1.9, 4.5]]);
  wall(on, [gate, [[GAP + 0.01, 1.55], [5.74, 1.55], [GAP + 0.01, 7.55]], sign], [[0, 6], [11, 28]]);
  // The stone-colored portal narrows and curves on its way in.
  const ring = (k) => gate.map((p, i) => [mix(p[0], back[i][0], k ** 1.4), mix(p[1], back[i][1], k ** 0.8)]), depths = [0, 0.25, 0.5, 0.75, 1];
  const o = wider(gate, 0.3); gate.forEach((_, i) => { const r = ccw(gate), w = o, j = (i + 1) % r.length; s.quad(RIM, on(...w[i], 0.1), on(...w[j], 0.1), on(...r[j], 0.1), on(...r[i], 0.1)); s.quad(RIM, on(...w[i], -FIN), on(...w[j], -FIN), on(...w[j], 0.1), on(...w[i], 0.1)); });
  for (let k = 0; k < 4; k++) { const a = ring(depths[k]), b = ring(depths[k + 1]), da = k ? -DEEP * depths[k] : 0.1, db = -DEEP * depths[k + 1]; a.forEach((p, i) => { const j = (i + 1) % a.length; s.quad(STONE, on(...p, da), on(...a[j], da), on(...b[j], db), on(...b[i], db)); }); }
  const g = back.map(([t, y]) => [t, max(y, 0)]).filter((p, i, l) => i === 0 || p[0] !== l[i - 1][0] || p[1] !== l[i - 1][1]);
  s.quad("concrete #a9a396", on(12, 0.03, 0.1), on(27.57, 0.03, 0.1), on(25.9, 0.03, -DEEP), on(13.45, 0.03, -DEEP));
  pane(GLASS, on, g, -DEEP + 0.02, [15.6, 17.8, 21.4], [2.5, 4.4, 6.6, 9.2, 11.8, 14.4], 0.13);
  for (const t of [18.5, 19.4, 20.3]) line(STEEL, on, [t, 0], [t, 2.5], -DEEP + 0.12, 0.09);
  // The window that wraps around the corner, and the one with a wide dark frame.
  pane(CLEAR, on, tri, -0.12, [1.45], [4.35, 7.05], 0.13); line(RIM, on, [-0.1, 9.2], [5.95, 1.4], -0.05, 0.3, 0.34); line(RIM, on, [-0.1, 1.4], [6.05, 1.4], -0.05, 0.3, 0.3);
  frame(on, sign, GAP, { wide: 0.2, m: "metal #2d3436" }); pane("glass #b39a4e", on, sign, -0.2, [46.8], [], 0.16);
}
// South: the street front and the lower entrance. Positions are u + 1.1.
{
  const on = FRONT.south, high = box4(25.7, 33.7, 12.8, 16), door = box4(25.5, 36.6, -1.2, 1.9), tri = [[55.9, 1.55], [WIDE, 1.55], [WIDE, 9.05]];
  skin(on, [wider(high, 0.15), wider(door, 0.15), [[55.4, 1.25], [WIDE + 0.01, 1.25], [WIDE + 0.01, 9.45]]], [[6, 67, 10.3, 12], [6, 42.6, 6.8, 8.3], [0, 25, 1.9, 3.8], [39.7, 51, 1.9, 3.8]]);
  wall(on, [high, door, [[55.9, 1.55], [WIDE - GAP - 0.01, 1.55], [WIDE - GAP - 0.01, 8.3]]], [[25.4, 34], [55, WIDE]]);
  frame(on, high, GAP, { wide: 0.15, m: "metal #2d3436" }); pane("glass #4c6170", on, high, -0.2, [28.4, 31.1], [], 0.1);
  frame(on, door, 3, { wide: 0.15, m: PALE }); pane(GLASS, on, door, -2.6, steps(27.4, 35, 1.85), [1.1], 0.09);
  s.quad(PALE, on(25.3, 2.2, 0), on(36.8, 2.2, 0), on(36.8, 2.2, -FIN), on(25.3, 2.2, -FIN)); s.bar(PALE, on(25.3, 2.02, 0.6), on(36.8, 2.02, 0.6), 1.25, 0.3);
  pane(CLEAR, on, tri, -0.12, [58.6, 60.2, 62.6, 65.1], [4.35], 0.13); line(RIM, on, [55.6, 1.4], [WIDE + 0.1, 9.25], -0.05, 0.3, 0.34); line(RIM, on, [55.6, 1.4], [WIDE + 0.1, 1.4], -0.05, 0.3, 0.3); s.bar(STEEL, on(WIDE - 0.1, 1.5, -0.1), on(WIDE - 0.1, 9, -0.1), 0.16);
}
// North: the glass wedge at the corner, and the loading bay. Positions are 66.3 - u.
{
  const on = FRONT.north, hall = box4(49, WIDE - 0.02, 0.1, 7.6), bay = box4(32.9, 42.3, -0.5, 3.6);
  skin(on, [wider(hall, 0.15), bay], [[23.6, 29.3, 12.4, 14.2], [12.7, 27.8, 5, 6.9]]);
  wall(on, [box4(49, WIDE - GAP - 0.01, 0.1, 7.6), bay], [[48.5, WIDE]]);
  frame(on, hall, GAP, { wide: 0.15 }); pane("glass #6d818a", on, hall, -0.15, steps(50.15, 66.9, 1.15), [4.2], 0.09);
  const A = [47.8, 0.05, 0.1], T = [WIDE + 0.05, 7.65, 0.1], F = [WIDE - 0.35, 0.05, 7.2], C = [WIDE, 0.05, 0.1], q = (p) => on(p[0], p[1], p[2]), step = (p, r, t) => p.map((v, i) => mix(v, r[i], t));
  s.tri("glass #56718a", q(A), q(F), q(T)); s.tri("glass #3f4e56", q(F), q(C), q(T));
  const top = (p) => { const a = q(p); a[1] += 0.05; return a; };
  for (let i = 1; i <= 16; i++) s.bar(STEEL, top(step(A, T, i / 16)), top(step(A, F, i / 16)), i === 16 ? 0.18 : 0.08);
  for (const k of [0.25, 0.5, 0.75]) s.bar(STEEL, top(step(A, T, k)), top(step(F, T, k)), 0.08);
  s.bar(RIM, q(A), q(T), 0.22); s.bar(RIM, q(A), q(F), 0.25, 0.3); s.bar(RIM, q(F), q(C), 0.25, 0.3);
  for (let y = 0.6; y < 7; y += 0.45) s.bar(STEEL, q([WIDE + 0.08, y, 0.1]), q([mix(F[0], T[0], y / 7.65) + 0.05, y, mix(F[2], T[2], y / 7.65)]), 0.05);
  // The bay for deliveries, in pale concrete.
  s.quad(PALE, on(32.9, 3.7, 0), on(32.9, 3.7, 2.2), on(42.3, 3.7, 2.2), on(42.3, 3.7, 0)); s.quad(PALE, on(32.9, FOOT, -GAP), on(32.9, FOOT, 2.2), on(32.9, 3.7, 2.2), on(32.9, 3.7, -GAP)); s.quad(PALE, on(42.3, FOOT, 2.2), on(42.3, FOOT, -GAP), on(42.3, 3.7, -GAP), on(42.3, 3.7, 2.2));
  face(PALE, on, box4(32.9, 42.3, FOOT, 3.7), 2.2, [box4(33.6, 37.3, 0, 2.9), box4(37.9, 41.6, 0, 2.9)]); face("metal #a6abab", on, box4(33.6, 37.3, 0, 2.9), 2); face("concrete #33393a", on, box4(37.9, 41.6, 0, 2.9), 1.4);
}
// West: the great window toward the park. Positions are 66.5 - v.
{
  const on = FRONT.west, big = soft([[10, 15.5], [12.6, 8.5], [16.2, 2.8], [18.2, 1.6], [46.9, 1.6], [46.7, 4.6], [50, 5.7], [56.2, 6.9], [58.6, 10.6], [60.6, 15.4], [59.4, 16.2], [55.2, 16.9], [48.9, 17.9], [41.9, 18.25], [35, 18.05], [27.6, 17.4], [18.9, 16.7], [11, 16]], [4]);
  const hatch = box4(1.6, 4.3, -0.5, 2.6);
  skin(on, [wider(big, 0.35), hatch], []); wall(on, [big], [[9.5, 61]]);
  frame(on, big, GAP + 0.1, { wide: 0.35, side: CREAM });
  face("metal #5f6b6c", on, box4(1.6, 4.3, -0.5, 2.6), 0.08); line(STEEL, on, [2.95, 0], [2.95, 2.5], 0.1, 0.06);
  // Slim fins and cables hold the panes, 1.9 m wide and 3.6 m high. The hall is seen between them.
  bars(on, big, -0.5, steps(11.9, 59.5, 1.86), [5.35, 8.9, 12.45, 16], 0.07); 
  // Inside, two curving walls lead to the entrance on the other side: [height, where the wall turns inward].
  const LEFT = [[0, 36.2], [2.4, 38], [6.9, 42.3], [12, 43.3], [18.4, 44]], RIGHT = [[0, 47.5], [2.4, 48.6], [6, 51.2], [12, 55], [18.4, 57.5]], read = (l, y) => { for (let i = 1; i < l.length; i++) if (y <= l[i][0]) return mix(l[i - 1][1], l[i][1], (y - l[i - 1][0]) / (l[i][0] - l[i - 1][0])); return l.at(-1)[1]; };
  const ys = Array.from({ length: 13 }, (_, i) => (i * 18.4) / 12), IN = GAP + 0.1;
  const left = (y) => { const e = read(LEFT, y), a = 9.4; return [...Array.from({ length: 13 }, (_, i) => { const k = i / 12; return [mix(a, e, k), -IN - 1.5 - 5.5 * k ** 2 + 0.5 * sin(k * 9)]; }), [e + 1.2, -IN - 10], [e + 1.6, -IN - 16], [e + 1, -IN - 26], [e + 2.5, -IN - 40]]; };
  const right = (y) => { const e = read(RIGHT, y), a = 61.2; return [[e - 1, -IN - 40], [e - 2, -IN - 26], [e - 0.8, -IN - 14], ...Array.from({ length: 7 }, (_, i) => { const k = 1 - i / 6; return [mix(a, e, k), -IN - 1.2 - 4 * k ** 1.6]; })]; };
  // The ceiling comes down a little behind the window, to stay under the dip in the roof.
  const under = (y, out) => y * (1 - 0.055 * min(1, (-IN - out) / 6));
  for (const side of [left, right]) for (let j = 0; j < 12; j++) { const a = side(ys[j]), b = side(ys[j + 1]); for (let i = 0; i + 1 < a.length; i++) { const q = ([x, out], y) => on(x, under(y, out), out); s.quad(CREAM, q(a[i], ys[j]), q(a[i + 1], ys[j]), q(b[i + 1], ys[j + 1]), q(b[i], ys[j + 1])); }; }
  s.quad("concrete #8d8778", on(9, 0.1, -IN), on(62, 0.1, -IN), on(62, 0.1, -IN - 42), on(9, 0.1, -IN - 42)); for (const [d, e] of [[42, 6], [6, 0]]) { const y = (k) => under(18.4, -IN - k); s.quad("concrete #a49c86", on(9, y(d), -IN - d), on(62, y(d), -IN - d), on(62, y(e), -IN - e), on(9, y(e), -IN - e)); }
  face("glass #51646d", on, box4(36, 62, 0.1, 17.3), -IN - 39.5);
  // A footbridge crosses the hall.
  s.bar("concrete #b9b29b", on(40, 7.3, -IN - 11), on(56, 7.3, -IN - 11), 2.4, 0.5); s.quad("glass #7f949c", on(40, 7.5, -IN - 9.8), on(56, 7.5, -IN - 9.8), on(56, 8.6, -IN - 9.8), on(40, 8.6, -IN - 9.8));
  // Low walls in front.
  for (const [a, b] of [[5.5, 16.5], [53.5, 64]]) { s.quad(PALE, on(a, FOOT, 3), on(b, FOOT, 3), on(b, 1.2, 3), on(a, 1.2, 3)); s.quad(PALE, on(b, FOOT, 2.6), on(a, FOOT, 2.6), on(a, 1.2, 2.6), on(b, 1.2, 2.6)); s.quad(PALE, on(a, 1.2, 3), on(b, 1.2, 3), on(b, 1.2, 2.6), on(a, 1.2, 2.6)); s.quad(PALE, on(a, FOOT, 2.6), on(a, FOOT, 3), on(a, 1.2, 3), on(a, 1.2, 2.6)); s.quad(PALE, on(b, FOOT, 3), on(b, FOOT, 2.6), on(b, 1.2, 2.6), on(b, 1.2, 3)); }
}

// ---------- The roof ----------
{
  // Heights every meter from the scan, in tenths of a meter: the swelling over the auditorium, and the crest over the hall.
  const grid = JSON.parse(readFileSync(new URL("polin-roof.json", import.meta.url), "utf8")), n = grid.length - 1, q = (i, j) => P((i * 65) / n + 0.05, (j * 65) / n + 0.1, grid[j][i] / 10);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]; Math.abs(a[1] - c[1]) <= Math.abs(b[1] - d[1]) ? s.quad(ROOF, a, b, c, d) : s.quad(ROOF, b, c, d, a); }
  // Machines behind louvers, from the scan.
  const box = (m, u0, u1, v0, v1, y0, y1, top = m) => { const c = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; c.forEach((a, i) => { const b = c[(i + 1) % 4]; s.quad(m, P(...a, y0), P(...b, y0), P(...b, y1), P(...a, y1)); }); s.quad(top, ...c.map((p) => P(...p, y1))); };
  const pit = (u0, u1, v0, v1, slats) => { box("metal #4f5a5c", u0, u1, v0, v1, 18.5, 18.75); for (const [a, b, c, d] of [[u0, u1, v0, v0 + 0.3], [u0, u1, v1 - 0.3, v1], [u0, u0 + 0.3, v0, v1], [u1 - 0.3, u1, v0, v1]]) box(GRATE, a, b, c, d, 18.5, 19.2); for (const [a, b] of slats) box("metal #8f9896", a, b, v0 + 0.8, v1 - 0.8, 18.6, 19); };
  pit(36.5, 64, 55.4, 64.7, [[37.5, 42.5], [45.8, 48.5], [53.5, 57], [58, 60]]); pit(36.5, 46.3, 27.8, 33.3, [[38, 44.5]]); pit(0.8, 4, 1.4, 7.4, [[1.5, 3.4]]);
  for (const v of [46.7, 32.8]) box("metal #9aa19f", 32, 36.8, v, v + 3.2, 18.5, 20.8);
}

const file = process.argv[2] ?? "polin.glb";
writeFileSync(file, glb(s));
console.log(`${file}: ${round([...s.sets.values()].reduce((n, p) => n + p.length / 9, 0)).toLocaleString("en")} triangles. Put it at ${at}`);
