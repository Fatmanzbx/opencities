// The Copernicus Science Centre in Warsaw, drawn in code and saved as a .glb file for npm run landmark.
// Heights, the roof's craters and the garden beds are measured from GUGiK's open surface model (NMPT, 0.5 m), and the windows on the street from an openly licensed drone photo.
// Run with: node site/scripts/art/kopernik.mjs kopernik.glb, then:
//   npm run landmark -- places/pl/warsaw kopernik.glb --building w504034835 --replaces w869531541 --at "$(node site/scripts/art/kopernik.mjs --at)" ...
import { readFileSync, writeFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { glb, shape } from "./tools.mjs";

const { cos, sin, PI, hypot, max, min, round } = Math;
// Everything is in meters along the street (u, to the southeast), toward the river (v), and above the terrace around the building (y), which is 87.7 m above the sea.
// The model's own spot is near the street, where the map's ground is about as high as the terrace.
const WEST = [52.2420286, 21.0278079], TURN = (-51.347 * PI) / 180, SPOT = [60, 10], KY = 111320, KX = KY * cos((WEST[0] * PI) / 180);
const east = (u, v) => u * cos(TURN) - v * sin(TURN), north = (u, v) => u * sin(TURN) + v * cos(TURN);
const at = [WEST[0] + north(...SPOT) / KY, WEST[1] + east(...SPOT) / KX].map((v) => v.toFixed(6)).join(", ");
if (process.argv[2] === "--at") { console.log(at); process.exit(); }

const s = shape(), p3 = ([u, v], y) => [east(u - SPOT[0], v - SPOT[1]), y, -north(u - SPOT[0], v - SPOT[1])];
let seed = 7;
const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (list) => { let t = chance() * list.reduce((n, [, w]) => n + w, 0); for (const [v, w] of list) if ((t -= w) <= 0) return v; return list[0][0]; };

const DARK = "concrete #2b2524", COPING = "metal #757c81", STEEL = "metal #a3a6a5", FRAME = "metal #5c6266", PALE = "concrete #cfcbc2", GLASS = "glass #4a6068", CONCRETE = "concrete #8d7f6b", PATH = "concrete #918e86", LOUVER = "metal #46302a";
// Glass-fiber concrete in the browns, reds and greys that the architects chose with Rieder.
const PANELS = [["#806259", 5], ["#70534b", 5], ["#624843", 4], ["#775f5b", 4], ["#8a6e61", 3], ["#84503f", 1.2], ["#a8a49c", 1.6], ["#807d78", 1]], SHADY = [["#6b4b43", 5], ["#5b403b", 5], ["#7d564b", 4], ["#8c5540", 2], ["#837d78", 1.4], ["#4a3a38", 3]];

/** A flat shape with holes, facing up or down. */
function flat(m, ring, y, { holes = [], down = false, over = null } = {}) {
  const all = [ring, ...holes], v2 = all.map((r) => r.map(([a, b]) => new Vector2(a, b))), pts = all.flat(), h = (q) => p3(q, over ? over(q) : y);
  for (const [a, b, c] of ShapeUtils.triangulateShape(v2[0], v2.slice(1))) {
    const [A, B, C] = [pts[a], pts[b], pts[c]], up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
    up !== down ? s.tri(m, h(A), h(B), h(C)) : s.tri(m, h(A), h(C), h(B));
  }
}
const area = (r) => r.reduce((n, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return n + x * b - a * y; }, 0) / 2, ccw = (r) => (area(r) < 0 ? [...r].reverse() : r);
/** Walls around a shape, facing out, or in for a shaft. */
const walls = (m, ring, y0, y1, inward = false) => { const r = ccw(ring); r.forEach((a, i) => { const b = r[(i + 1) % r.length]; inward ? s.quad(m, p3(b, y0), p3(a, y0), p3(a, y1), p3(b, y1)) : s.quad(m, p3(a, y0), p3(b, y0), p3(b, y1), p3(a, y1)); }); };
const block = (m, ring, y0, y1, top = m) => { walls(m, ring, y0, y1); flat(top, ccw(ring), y1); flat(m, ccw(ring), y0, { down: true }); };
const box = (m, u0, u1, v0, v1, y0, y1, top) => block(m, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], y0, y1, top);
const bar = (m, a, ya, b, yb, w, h) => s.bar(m, p3(a, ya), p3(b, yb), w, h);

// ---------- Walls clad in slanted panels ----------
/** One wall from a to b, facing right of that direction. Openings are { top: [from, to], foot: [from, to], y0, y1, kind }, in meters along the wall. */
function clad(a, b, y0, y1, openings = [], { tones = PANELS, wide = 1.15, slant = 0.45 } = {}) {
  const long = hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], n = [d[1], -d[0]], spot = (t, out) => [a[0] + d[0] * t + n[0] * out, a[1] + d[1] * t + n[1] * out];
  /** A slab standing off the wall, with four corners [along, up] counterclockwise. */
  const slab = (m, c, from, to) => { const f = c.map(([t, y]) => p3(spot(t, to), y)), k = c.map(([t, y]) => p3(spot(t, from), y)); s.quad(m, ...f); c.forEach((_, i) => { const j = (i + 1) % 4; s.quad(m, k[i], k[j], f[j], f[i]); }); };
  const pane = (m, c, out) => s.quad(m, ...c.map(([t, y]) => p3(spot(t, out), y)));
  const wall = (t0, t1, f0, f1, lo, hi) => { if (hi - lo < 0.15) return; const on = (f, t, y) => f + ((t - f) * (y - y0)) / (y1 - y0), g = 0.02; slab(`concrete ${pick(tones)}`, [[on(f0, t0, lo) + g, lo + g], [on(f1, t1, lo) - g, lo + g], [on(f1, t1, hi) - g, hi - g], [on(f0, t0, hi) + g, hi - g]], 0.02, 0.2 + chance() * 0.04); };
  const strips = (t0, t1, f0, f1) => {
    const k = max(1, round((t1 - t0 + f1 - f0) / 2 / wide)), T = [t0], F = [f0];
    for (let i = 1; i < k; i++) { const j = (chance() - 0.5) * 0.5, l = (chance() - 0.5) * 2 * slant; T.push(t0 + ((t1 - t0) * (i + j * 0.6)) / k + l / 2); F.push(f0 + ((f1 - f0) * (i + j * 0.6)) / k - l / 2); }
    T.push(t1); F.push(f1);
    for (let i = 0; i < k; i++) { if (T[i + 1] - T[i] < 0.12 || F[i + 1] - F[i] < 0.12) { T[i + 1] = max(T[i + 1], T[i] + 0.15); F[i + 1] = max(F[i + 1], F[i] + 0.15); } const cuts = [y0, ...(y1 - y0 > 5 ? [y0 + (y1 - y0) * (0.25 + chance() * 0.2), y0 + (y1 - y0) * (0.55 + chance() * 0.25)] : chance() > 0.6 ? [y0 + (y1 - y0) * 0.5] : []), y1]; for (let c = 0; c + 1 < cuts.length; c++) wall(T[i], T[i + 1], F[i], F[i + 1], cuts[c], cuts[c + 1]); }
  };
  let t = 0, f = 0;
  for (const o of [...openings].sort((p, q) => p.top[0] - q.top[0])) {
    const lo = o.y0 ?? y0, hi = o.y1 ?? y1 - 0.3, on = (k, y) => o.foot[k] + ((o.top[k] - o.foot[k]) * (y - y0)) / (y1 - y0), c = [[on(0, lo), lo], [on(1, lo), lo], [on(1, hi), hi], [on(0, hi), hi]];
    strips(t, o.top[0], f, o.foot[0]);
    if (lo > y0 + 0.15 && !o.open) wall(o.top[0], o.top[1], o.foot[0], o.foot[1], y0, lo);
    if (hi < y1 - 0.15) wall(o.top[0], o.top[1], o.foot[0], o.foot[1], hi, y1);
    if (o.kind === "slot") pane("concrete #191617", c, 0.04);
    else if (o.kind === "loggia") {
      // A balcony: a clear band under the roof, a deep dark opening, and a glass rail.
      const rail = lo + 2.6, head = hi - 2.6, part = (m, p, q, out) => pane(m, [[on(0, p), p], [on(1, p), p], [on(1, q), q], [on(0, q), q]], out);
      part("glass #a9bcc0", lo, rail, 0.12); part("concrete #1f1a1a", rail, head, 0.03); part("glass #b4c6c9", head, hi, 0.12);
      for (const y of [lo, rail, head, hi]) slab(STEEL, [[on(0, y), y - 0.05], [on(1, y), y - 0.05], [on(1, y), y + 0.05], [on(0, y), y + 0.05]], 0.02, 0.2);
    } else {
      pane(GLASS, c, 0.05);
      const w = o.top[1] - o.top[0], ups = max(1, round(w / 1.6)), step = 1.35, j = 0.045;
      for (let i = 0; i <= ups; i++) { const q = (y) => on(0, y) + ((on(1, y) - on(0, y)) * i) / ups; slab(STEEL, [[q(lo) - j, lo], [q(lo) + j, lo], [q(hi) + j, hi], [q(hi) - j, hi]], 0.04, 0.15); }
      for (let y = lo; y <= hi + 0.01; y += (hi - lo) / round((hi - lo) / step)) slab(STEEL, [[on(0, y), y - j], [on(1, y), y - j], [on(1, y), y + j], [on(0, y), y + j]], 0.04, 0.13);
    }
    t = o.top[1]; f = o.foot[1];
  }
  strips(t, long, f, long);
}
const glazed = (a, b, y0, y1, wide = 1.9, high = 1.9, m = GLASS) => {
  const long = hypot(b[0] - a[0], b[1] - a[1]), k = max(1, round(long / wide)), r = max(1, round((y1 - y0) / high)), q = (i) => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k];
  s.quad(m, p3(a, y0), p3(b, y0), p3(b, y1), p3(a, y1));
  for (let i = 0; i <= k; i++) bar(FRAME, q(i), y0, q(i), y1, 0.1); for (let i = 0; i <= r; i++) { const y = y0 + ((y1 - y0) * i) / r; bar(FRAME, a, y, b, y, 0.09); }
};

// ---------- The two long halls ----------
const W = -1.2, X = 48.6, E = 128.7, BANK = 49.7, RIVER = 100.4, TOP = 13, DECK = 11.8, OVER = 10.4;
const L = [[W, 0], [E, 0], [E, BANK], [X, BANK], [X, RIVER], [W, RIVER]];
// The top floor covers everything. Under it, the entrance is cut into the street corner, and the end by the river stands in the air.
const HALL = [[32, 0], [E, 0], [E, BANK], [X, BANK], [X, 88], [W, 88], [W, 28], [8.6, 28], [8.6, 5], [32, 5]], LIFT = 3.5;
walls(DARK, L, OVER, TOP - 0.05); flat("concrete #3a302e", L, OVER, { down: true });
walls(DARK, HALL, -9, OVER);
// The hall by the river, lifted off the bank.
const PIER = [[W, 88], [X, 88], [X, RIVER], [W, RIVER]];
walls(DARK, PIER, LIFT, OVER); flat("concrete #332b2a", PIER, LIFT, { down: true });
clad([W, 0], [32, 0], OVER, TOP);
// The street front, read from the straightened drone photo.
const w = (a, b, c, d, y0, y1, kind) => ({ top: [a - 32, b - 32], foot: [c - 32, d - 32], y0, y1, kind }), slit = (t, f = t) => w(t, t + 0.32, f, f + 0.32, 0.3, 12.7, "slot");
clad([32, 0], [E, 0], -1, TOP, [
  slit(34.9, 34.7), slit(37.5, 37.6), slit(39.4, 39.8), w(42.5, 45.3, 42.6, 45.2, -0.5, 10.3, "slot"), w(47.9, 49.8, 47.7, 49.7, 0.5, 12.7), slit(52.6, 53.4), w(58.4, 60.5, 57.3, 59.5, 0.4, 12.7), slit(62, 62.2), w(64.2, 65.6, 64.8, 66.4, 0.4, 12.7), w(70, 71.9, 69.8, 71.2, 7.7, 12.7), { ...w(74, 78.9, 72.1, 79.4, 4.2, 12.7), open: true },
  slit(83, 83.8), w(84.7, 88.6, 87.5, 89, 0.2, 12.7), slit(90, 90.2), slit(91.5, 91.6), w(93, 95.2, 93.2, 95, 0.2, 12.7), slit(96.4, 96.6), w(97.5, 99.4, 97.5, 99.2, 0.2, 12.7), slit(101.7, 101.9), w(104.2, 106.8, 104.7, 106.5, 0.2, 12.7), slit(111, 111.4), w(112.3, 116.4, 111.9, 115.1, 5, 12.7), w(120.2, 121.3, 121.4, 122.8, 0.2, 12.7), slit(125.5, 125.3),
], { slant: 0.35 });
// The gate under the biggest window.
s.quad("concrete #141112", p3([72.2, -0.05], -1), p3([79.3, -0.05], -1), p3([78.4, -0.05], 4.15), p3([72.9, -0.05], 4.15));
clad([E, 0], [E, BANK], -9, TOP, [{ top: [9, 10], foot: [9.4, 10], y0: 1, y1: 11.5 }, { top: [24, 26], foot: [24, 25.4], y0: 4, y1: 12 }, { top: [38, 39.4], foot: [38, 39.6], y0: 1, y1: 12 }], { tones: SHADY });
clad([E, BANK], [X + 4, BANK], -9, TOP, [6, 13, 19, 27.5, 34, 42, 49, 57, 64].map((t, i) => ({ top: [t, t + 1 + (i % 3)], foot: [t + (i % 2) * 0.7, t + 1.2 + (i % 3)], y0: i % 2 ? 0.2 : 4.4, y1: 12.5 })), { tones: [...PANELS, ...SHADY] });
clad([X, BANK], [X, RIVER], LIFT, TOP, [{ top: [8, 9.5], foot: [8.5, 9.6], y0: 4, y1: 12.5 }, { top: [15, 17.5], foot: [15, 17], y0: 6, y1: 12.5 }], { tones: SHADY });
glazed([X + 0.06, BANK + 0.1], [X + 0.06, 71], -0.4, LIFT);
clad([X, BANK], [X, 88], -9, -0.45, [], { tones: SHADY }); clad([X, 71], [X, 88], -0.45, LIFT, [], { tones: SHADY });
const bay = (a, b, c = a, d = b) => ({ top: [a, b], foot: [c, d], y0: 3.75, y1: 12.75, kind: "loggia" });
// Balconies over the river, from the south end to the north.
clad([X, RIVER], [W, RIVER], LIFT, TOP, [bay(1, 2), bay(3.4, 9.2, 3.9, 9.2), bay(10.2, 18.4, 10.2, 18.6), bay(21.6, 26.6, 21, 26.8), bay(27.7, 29.1, 27.8, 29), bay(30.8, 32.4, 31.2, 32.6), bay(34.8, 37.2, 35.2, 37)], { tones: SHADY });
clad([W, RIVER], [W, 88], LIFT, TOP, [], { tones: SHADY });
const door = 88 - 40, side = (t, wide, y0, y1, k = 0) => ({ top: [t, t + wide], foot: [t + k, t + k + wide * 0.8], y0, y1 });
clad([W, 88], [W, 28], -9, TOP, [side(5, 1.3, 2, 9.5), side(14, 1.6, 6, 10), side(20, 0.8, 3, 8.5, 0.3), side(27, 1.8, 4.5, 9.8), side(34, 1.2, 1, 6), { ...side(door - 3, 11, 0, 3.2), foot: [door - 3, door + 8] }], { tones: SHADY });
clad([W, 28], [W, 0], OVER, TOP, [side(6, 1.3, 11, 12.4), side(9.5, 1, 11, 12.4)], { tones: SHADY });

// The entrance: a low wing at the corner, glass behind it, and posts under the top floor.
const WING = [[W, 0], [8.6, 0], [8.6, 28], [W, 28]];
walls(DARK, WING, -2, 7.4); flat("concrete #83796f", WING, 7.4);
clad([W, 0], [8.6, 0], -1, 7.6, [slot(1.6), slot(4), slot(6.4)]); clad([8.6, 0], [8.6, 5], -1, 7.6, [], { tones: SHADY }); clad([W, 28], [W, 0], -3, 7.6, [side(8, 1.2, 1, 6.5)], { tones: SHADY });
function slot(t) { return { top: [t, t + 0.35], foot: [t + 0.2, t + 0.55], y0: 0.2, y1: 7.2, kind: "slot" }; }
glazed([8.7, 4.95], [32, 4.95], -1, OVER, 1.95, 1.9); clad([32, 5], [32, 0], -1, OVER, [], { tones: SHADY });
for (let u = 0; u <= 32; u += 3.2) if (u < 8.6) bar(STEEL, [u - 0.6, 0.5], 7.4, [u - 0.6, 0.5], OVER, 0.18);
for (let v = 4; v < 28; v += 4) bar(STEEL, [W + 0.4, v], 7.4, [W + 0.4, v], OVER, 0.18);
// Under the hall by the river: a glass front set back, a glass stairwell that carries the end, and a dark wall below.
glazed([X, 88.1], [16, 88.1], -0.5, LIFT, 2.6, 2);
glazed([16, 99.6], [W + 0.4, 99.6], -5.5, LIFT, 2, 2); glazed([W + 0.4, 99.6], [W + 0.4, 91], -5.5, LIFT, 2, 2); glazed([16, 91], [16, 99.6], -5.5, LIFT, 2, 2); glazed([W + 0.4, 91], [16, 91], -5.5, LIFT, 2, 2);
const BASE = [[16.2, 88], [X, 88], [X, 98.6], [16.2, 98.6]];
walls(DARK, BASE, -10, -0.55); flat(PATH, BASE, -0.55); for (const [a, b] of [[[X, 88], [X, 98.6]], [[X, 98.6], [16.2, 98.6]], [[16.2, 98.6], [16.2, 88]]]) clad(a, b, -9, -0.5, [], { tones: SHADY, slant: 0.15 });
clad([16.2, 88], [W, 88], -9, LIFT, [], { tones: SHADY });

// ---------- The roof ----------
const parapet = L.map(([u, v], i) => [u + [1.1, -1.1, -1.1, -1.1, -1.1, 1.1][i], v + [1.1, 1.1, -1.1, -1.1, -1.1, -1.1][i]]);
flat(COPING, L, TOP + 0.05, { holes: [parapet] }); walls("concrete #8a6a5e", parapet, DECK, TOP + 0.05, true); walls(COPING, L.map(([u, v], i) => [u + [-0.24, 0.24, 0.24, 0.24, 0.24, -0.24][i], v + [-0.24, -0.24, 0.24, 0.24, 0.24, 0.24][i]]), TOP - 0.2, TOP + 0.05);
flat(COPING, L.map(([u, v], i) => [u + [-0.24, 0.24, 0.24, 0.24, 0.24, -0.24][i], v + [-0.24, -0.24, 0.24, 0.24, 0.24, 0.24][i]]), TOP + 0.05, { holes: [L] });
// Craters: a concrete rim that slopes inward to a glass shaft. `floor` is where the shaft ends.
const CRATERS = [
  { rim: [[14, 4.3], [22, 4], [26, 7.5], [27.3, 11], [25, 17], [23.5, 18], [14.5, 18], [12, 14], [11.3, 8.5]], hole: [[17, 7], [20, 7], [22.8, 10.5], [22.8, 14], [20.5, 14.8], [17.5, 14.5], [16.7, 10]], floor: -1 },
  { rim: [[11.5, 55.5], [26, 54.8], [29.3, 59], [29.3, 68.5], [24, 70], [12, 71.5], [9, 67.5], [9.3, 59]], hole: [[15.2, 59], [23.5, 58.5], [24.3, 61], [24, 67], [16, 67.5], [15, 65]], floor: 0 },
  { rim: [[20.5, 76.5], [27, 76.5], [36, 78.5], [38, 83.5], [36.5, 88], [27, 91], [18.5, 89.5], [16.5, 83], [18, 81]], hole: [[26, 81], [30, 81], [30.7, 84], [29, 88], [26.5, 88], [24.3, 84.5]], floor: 5.2 },
  { rim: [[77, 10.5], [86, 11], [89, 14.5], [89.5, 18.5], [87, 23.5], [78, 24], [74, 20], [73.5, 15]], hole: [[80, 14.5], [82, 13.5], [85, 16], [84, 18.5], [81, 20], [79, 18.5]], floor: 0 },
  { rim: [[102, 5], [112, 5], [114.5, 9], [113, 12.5], [107, 15], [102.5, 14.5], [100.5, 11.5], [101, 7]], hole: [[106, 8], [108, 7], [110, 8.5], [109, 11], [107, 11]], floor: 5.8 },
];
const middle = (r) => r.reduce(([a, b], [u, v]) => [a + u / r.length, b + v / r.length], [0, 0]), toward = (r, k, m = middle(r)) => r.map((q) => q.map((v, i) => m[i] + (v - m[i]) * k));
flat(PATH, parapet, DECK, { holes: CRATERS.map((c) => c.hole) });
for (const { rim, hole, floor } of CRATERS) {
  const lip = toward(rim, 0.93), inner = new Set(hole.map(String));
  walls(CONCRETE, rim, DECK, TOP - 0.05); flat(CONCRETE, rim, TOP - 0.05, { holes: [lip] });
  flat(CONCRETE, lip, 0, { holes: [hole], over: (q) => (inner.has(String(q)) ? DECK + 0.1 : TOP - 0.05) });
  walls("paint #e4e4df", hole, DECK - 0.5, DECK + 0.12, true); walls("glass #38474d", hole, floor, DECK - 0.5, true); flat("concrete #5d5a55", ccw(hole), floor);
  const r = ccw(toward(hole, 0.985)); r.forEach((a, i) => { bar(FRAME, a, floor, a, DECK, 0.16); for (let y = floor + 2.4; y < DECK - 0.6; y += 2.4) bar(FRAME, a, y, r[(i + 1) % r.length], y, 0.1); });
}
// The skylight beside them has a low glass tent instead of a shaft.
{
  const rim = [[12, 22], [25, 21.8], [28.7, 25], [29, 30], [26, 35], [22, 36], [14, 37.5], [11, 33.5], [10.7, 25]], hole = [[16, 24.8], [22.5, 24.6], [25, 27], [25, 30.5], [22.5, 33], [16.5, 33.6], [14.2, 31], [14, 27]], lip = toward(rim, 0.93), inner = new Set(hole.map(String)), top = toward(hole, 0.45);
  walls(CONCRETE, rim, DECK, TOP - 0.05); flat(CONCRETE, rim, TOP - 0.05, { holes: [lip] }); flat(CONCRETE, lip, 0, { holes: [hole], over: (q) => (inner.has(String(q)) ? DECK + 0.25 : TOP - 0.05) });
  s.skin("glass #4c6c86", [hole.map((q) => p3(q, DECK + 0.25)), top.map((q) => p3(q, DECK + 1.1))]);
  hole.forEach((q, i) => { bar(STEEL, q, DECK + 0.28, top[i], DECK + 1.12, 0.1); bar(STEEL, top[i], DECK + 1.12, top[(i + 1) % top.length], DECK + 1.12, 0.1); });
}
// The concrete chimney.
{ const ring = (r, y) => Array.from({ length: 8 }, (_, i) => p3([21 + r * cos((i * PI) / 4 + 0.3), 40.5 + r * sin((i * PI) / 4 + 0.3)], y)); s.skin(CONCRETE, [[4.5, DECK], [3.6, 12.5], [2.4, 13.8], [1.55, 15], [1.1, 16.1]].map(([r, y]) => ring(r, y))); s.skin(LOUVER, [ring(1.2, 16.1), ring(1.2, 16.25)], { base: true }); }
// Garden beds with pale edges, from the scan. Shrubs are the ones that stand higher.
for (const [y, green, out, ...holes] of JSON.parse(readFileSync(new URL("kopernik-garden.json", import.meta.url), "utf8"))) {
  const pairs = (l) => Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2], l[i * 2 + 1]]), ring = pairs(out), gaps = holes.map(pairs), shrub = y > 13;
  walls(shrub ? `plain ${green}` : "paint #b9b9b3", ring, DECK, y); for (const g of gaps) walls("paint #b9b9b3", g, DECK, y, true); flat(`plain ${green}`, ring, y, { holes: gaps });
}
// Long benches of dark metal along the street.
for (const [a, b] of [[28, 47], [54, 66], [67.5, 87], [88, 98], [118, 121.5]]) { [0, 1, 2].forEach((i) => box(LOUVER, a, b, 1.7 + i * 1.05, 5.2, DECK + i * 0.65, DECK + 0.65 * (i + 1))); for (const u of [a, b - 0.12]) box(LOUVER, u, u + 0.12, 1.6, 5.3, DECK, 14); box(LOUVER, a, b, 5.1, 5.3, DECK, 14); }
box("glass #3d525a", 48, 51.6, 3, 33, DECK, 12.4); for (const u of [48, 51.6]) bar(COPING, [u, 3], 12.45, [u, 33], 12.45, 0.35); for (let v = 3; v <= 33; v += 3) bar(COPING, [48, v], 12.45, [51.6, v], 12.45, 0.14);
/** A glass house over a stair. */
function house(u0, u1, v0, v1, y) { const c = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; c.forEach((a, i) => { if (i !== 1) glazed(a, c[(i + 1) % 4], DECK, y, 1.8, 2.6, "glass #9fb8bd"); }); box("glass #9fb8bd", u0 - 0.3, u1 + 0.3, v0 - 0.3, v1 + 0.3, y, y + 0.12); }
house(1, 9, 23.6, 27, 14.6); house(119.5, 126.3, 23.6, 28.4, 14.4);

// ---------- Ramps on the park side, from the roof down to the lawn ----------
function ramp(v0, y0, v1, y1, u, wide) {
  const k = max(1, round(Math.abs(v1 - v0) / 4.4)), q = (i, du = 0) => [[u + du, v0 + ((v1 - v0) * i) / k], y0 + ((y1 - y0) * i) / k], long = Math.sign(v1 - v0);
  bar("concrete #a5a39d", [u, v0], y0 - 0.12, [u, v1], y1 - 0.12, wide, 0.16);
  for (const e of [-wide / 2, wide / 2]) { for (const h of [0.35, 0.65, 0.95, 1.1]) bar(STEEL, [u + e, v0], y0 + h, [u + e, v1], y1 + h, 0.05); bar(STEEL, [u + e, v0], y0 - 0.2, [u + e, v1], y1 - 0.2, 0.12, 0.28); }
  for (let i = 0; i <= k; i++) { const [a, y] = q(i, -wide / 2), [b] = q(i, wide / 2); for (const e of [a, b]) bar(STEEL, e, y, e, y + 1.1, 0.06); if (y > 1.4) bar(STEEL, a, -6, a, y, 0.2); }
  return long;
}
ramp(99, DECK, 9, 6.3, W - 1, 1.5); ramp(9, 6.3, 68, 3, W - 2.7, 1.5); ramp(68, 3, 44, 1.6, W - 1, 1.5); ramp(44, 1.6, 70, -0.6, W - 2.7, 1.5);
box("concrete #a5a39d", W - 3.5, W - 0.25, 6.6, 9, 6.05, 6.3); box("concrete #a5a39d", W - 3.5, W - 0.25, 68, 70, 2.75, 3);

// ---------- Balconies and climbing plants at the south end ----------
{
  const out = E + 3.4, ends = [2, 47];
  for (const y of [3.7, 7.9, 11.4]) { box("metal #8d8f8e", E + 0.25, E + 2.1, ...ends, y - 0.18, y); for (const h of [0.55, 1.1]) bar(STEEL, [E + 2.1, ends[0]], y + h, [E + 2.1, ends[1]], y + h, 0.06); }
  for (let i = 0; i <= 10; i++) { const v = 2 + i * 4.5; bar(STEEL, [out, v], -4, [out, v], TOP + 0.1, 0.22); bar(STEEL, [E + 2.1, v], -4, [E + 2.1, v], 12.5, 0.18); for (const y of [3.6, 7.8, TOP]) bar(STEEL, [E + 0.2, v], y, [out, v], y, 0.16); }
  for (const y of [3.6, 7.8, TOP]) bar(STEEL, [out, 2], y, [out, 47], y, 0.2);
  for (let v = 2.2; v < 47; v += 0.75) { const y = 3 + chance() * 5.5, x = out + 0.06; bar("plain #45542f", [x, v], -4, [x, v + (chance() - 0.5) * 0.5], y, 0.35 + chance() * 0.3, 0.12); }
}

// ---------- The rock by the entrance ----------
{ const foot = [[0, 0.3], [0, 16.1], [-11.4, 16.1], [-15.7, 9.7], [-10.3, 0.4], [-4, 0.3]].reverse().map(([u, v]) => [u - 1.4, v]), top = toward(foot, 0.72); s.skin("stone #a27f77", [foot.map((q) => p3(q, -4)), toward(foot, 0.97).map((q) => p3(q, 2)), top.map(([u, v]) => p3([u, v], 4.6 + (u > -9 ? 0.4 : 0)))]); }

// ---------- The planetarium: a crystal of red glass around a dome ----------
{
  const ring = (list) => list.map(([u, v, y]) => [[u, v], y]);
  // Four rings of corners measured from the scan and photos, from the lower edge up to the roof.
  const rings = [
    ring([[54.5, 71.8, 2.2], [66, 72.6, 1.9], [83, 74.8, 2.3], [84.6, 84, 2.1], [84.2, 94.3, 1.8], [74.5, 95.4, 1.6], [65, 94.8, 1.9], [54, 91.4, 2.3]]),
    ring([[51.9, 69.4, 6.8], [66, 70.2, 6.4], [85.6, 72.9, 7.2], [87.9, 84, 6.6], [87.2, 96.6, 7.4], [74.4, 98.2, 5.8], [64.6, 97.3, 6.8], [51.6, 93.8, 6.2]]),
    ring([[51.6, 69.7, 14.6], [66, 70.6, 14.2], [85.3, 73.2, 13.4], [86.9, 84, 13.6], [86.3, 96, 13.9], [74.2, 97.4, 12.7], [64.8, 96.6, 13.9], [51.8, 93.4, 13.2]]),
    ring([[51.9, 70.6, 16.2], [66, 71.6, 16], [84.2, 74.2, 15.4], [84.9, 84, 15.6], [83.8, 93.8, 16.4], [73.4, 94.4, 15.9], [65.4, 93.9, 16.4], [53.4, 91.4, 16.1]]),
  ], mix = (a, b, t) => a + (b - a) * t, RED = ["glass #7c2b25", "glass #93382d", "glass #a4503f"], SEAM = "metal #3d1f1d", on = ([[u, v], y], [[a, b], z], t) => [[mix(u, a, t), mix(v, b, t)], mix(y, z, t)];
  rings.slice(1).forEach((up, r) => up.forEach((_, i) => {
    const j = (i + 1) % 8, low = rings[r], A = low[i], B = low[j], C = up[j], D = up[i], long = hypot(B[0][0] - A[0][0], B[0][1] - A[0][1]), across = round(long / 2.05), high = [2, 3, 1][r], at4 = (x, y) => on(on(A, B, x), on(D, C, x), y), q = ([a, y]) => p3(a, y);
    for (let x = 0; x < across; x++) for (let y = 0; y < high; y++) s.quad(RED[r], q(at4(x / across, y / high)), q(at4((x + 1) / across, y / high)), q(at4((x + 1) / across, (y + 1) / high)), q(at4(x / across, (y + 1) / high)));
    for (let x = 0; x <= across; x++) { const a = at4(x / across, 0), b = at4(x / across, 1); s.bar(SEAM, q(a), q(b), x ? 0.09 : 0.2); }
    for (let y = 0; y <= high; y++) { const a = at4(0, y / high), b = at4(1, y / high); s.bar(SEAM, q(a), q(b), y ? 0.09 : 0.2); }
  }));
  const edge = rings[3], roof = edge.map(([q]) => q), open = [[66, 74.9], [80.3, 75.8], [80.4, 91.6], [73, 92.3], [67.5, 90.9], [61.4, 88.4], [61.8, 80], [63.4, 77.2]], known = new Map(edge.map(([q, y]) => [String(q), y]));
  flat("glass #97463c", roof, 0, { holes: [open], over: (q) => known.get(String(q)) ?? 16.2 });
  open.forEach((q, i) => { bar(SEAM, q, 16.25, open[(i + 1) % 8], 16.25, 0.25); });
  // Inside the opening: a glass wall, and the dome.
  walls("glass #55636a", open, 12.1, 16.15, true); { const r = ccw(toward(open, 0.99)); r.forEach((a, i) => { const b = r[(i + 1) % 8], k = round(hypot(b[0] - a[0], b[1] - a[1]) / 2); for (let j = 0; j < k; j++) { const q = [mix(a[0], b[0], j / k), mix(a[1], b[1], j / k)]; bar("paint #d8d8d4", q, 12.1, q, 16.15, 0.12); } }); }
  flat("concrete #6d6b69", ccw(open), 12.2);
  const dome = (t) => Array.from({ length: 40 }, (_, i) => p3([71 + 8.3 * cos(t) * cos((i * PI) / 20), 84 + 8.3 * cos(t) * sin((i * PI) / 20)], 12.2 + 4.2 * sin(t)));
  s.skin("metal #b9bdbf", Array.from({ length: 9 }, (_, i) => dome((i / 9) * (PI / 2))));
  // Below the glass: a dark soffit, the ground floor, and the wall down to the riverside path.
  flat("concrete #3b2f2e", rings[0].map(([q]) => q), 0, { down: true, over: (q) => rings[0].find(([p]) => p === q)[1] });
  const low = [[X, 74.5], [82, 76.5], [83.6, 94], [X, 94]]; walls(DARK, low, -10, 2.6);
  clad(low[0], low[1], -7, 2.2, [], { tones: SHADY, slant: 0.1 }); clad(low[1], low[2], -8, 2.2, [], { tones: SHADY, slant: 0.1 }); clad(low[2], low[3], -9, 2.2, [{ top: [14, 20], foot: [14, 20], y0: -2, y1: 0 }, { top: [24, 29.5], foot: [24, 29.5], y0: -5, y1: -3.7, kind: "slot" }], { tones: SHADY, slant: 0.1 });
  // The glass lobby on the lawn side.
  const lobby = [[82, 77], [87, 78.5], [91, 93.5], [83.6, 94]]; lobby.slice(0, 3).forEach((a, i) => glazed(a, lobby[i + 1], -7, -0.4)); flat(COPING, lobby, -0.35); flat(COPING, lobby, -0.6, { down: true }); walls(COPING, lobby, -0.6, -0.35);
  // Its links with the two halls.
  box("concrete #4a3b39", X, 53.6, 74.5, 90.5, 2.4, 12.6);
  const way = [[51.6, BANK], [57, BANK], [59, 56], [65.4, 73], [58.4, 73], [53, 57]]; walls("glass #5b6f74", way, -5, 4.6); flat("concrete #8f8b84", ccw(way), 4.9); walls(COPING, way, 4.5, 4.9);
}

const file = process.argv[2] ?? "kopernik.glb";
writeFileSync(file, glb(s));
console.log(`${file}: ${round([...s.sets.values()].reduce((n, p) => n + p.length / 9, 0)).toLocaleString("en")} triangles. Put it at ${at}`);
