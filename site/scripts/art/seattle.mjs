// Seattle's landmarks: original shapes, drawn from OpenStreetMap, public aerial photos and openly licensed photos.
// Run with: node site/scripts/art/seattle.mjs OUT_FOLDER
// Then put them on the map with npm run landmark. The commands are printed.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { cross, glb, mix, plus, round, shape, sub, unit } from "./tools.mjs";

const { PI, cos, sin, sqrt, abs, max, min, hypot, SQRT1_2 } = Math;

// ---- The five arches of the Pacific Science Center ----
// Each is an open tower on four legs, under a vault of thin ribs, and stands over one of five square terraces in the pool.
// Where they stand: the middles of the terraces on OpenStreetMap. Fitting two photos from 1962 and 1963 on Wikimedia Commons puts each within 2 m of that, and gives a height of about 31 m.
// In both photos a corner of each tower points north, so they stand diagonally to the halls, with a leg at the middle of each side of the terrace. The size of the ribs is estimated from photos.
const SPOT = [47.61971, -122.35161];
/** Meters east and north of SPOT, from north to south. */
export const TOWERS = [[5.9, 19.5], [12, 7.4], [0.2, 1.3], [-11.9, -4.5], [-6.2, -16.7]];
const HEIGHT = 30.5, SPRING = 17.5, HALF = 4.4, FACE = 28, WHITE = "paint #f4f2ec", NET = "paint #ecebe6";

/** How high the curve of one side of a tower is, from its middle (0) to a leg (1). */
const side = (t) => SPRING + (FACE - SPRING) * sqrt(max(0, 1 - t * t));
/** The same for the ribs that cross from leg to leg. They meet in a point. */
const cross2 = (t) => { const e = 0.16, k = (v) => sqrt(max(0, 1 - ((v + e) / (1 + e)) ** 2)); return SPRING + ((HEIGHT - 0.2 - SPRING) * k(t)) / k(0); };
/** The vault between them. x and y run from -1 to 1. */
const vault = (x, y) => { const m = max(abs(x), abs(y)), n = min(abs(x), abs(y)); return n > 0.999 ? SPRING : mix(cross2(n), side(n), (m - n) / (1 - n)); };

/** A rib with a square section along a path. `flat` points across it. */
function rib(s, m, path, flat, wide, deep) {
  const rings = path.map((p, i) => { const t = unit(sub(path[min(i + 1, path.length - 1)], path[max(i - 1, 0)])), out = unit(cross(flat, t)); return [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => plus(plus(p, flat, (a * wide) / 2), out, (b * deep) / 2)); });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; s.quad(m, rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k]); }
}
/** A straight thin bar of the net. */
const bar = (s, m, a, b, w) => { const d = unit(sub(b, a)); rib(s, m, [a, b], unit(cross(d, abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), w, w); };

function tower(s, east, north) {
  // Turned by 45 degrees, so its corners point north, east, south and west.
  const at = (x, y, up) => [east + (x - y) * HALF * SQRT1_2, up, -(north + (x + y) * HALF * SQRT1_2)], on = (x, y) => at(x, y, vault(x, y) + 0.1), flat = (x, y) => unit(sub(at(x, y, 0), at(0, 0, 0)));
  const curve = 9, steps = Array.from({ length: curve + 1 }, (_, i) => sin((i / curve) * (PI / 2)));
  // Four arches, one on each side, that run down into the legs.
  for (const [a, b, c, d] of [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]]) {
    const path = [[1, -1], ...[...steps].reverse().map((t) => [t, side(t)]), ...[...steps].slice(1).map((t) => [-t, side(t)]), [-1, -1]];
    rib(s, WHITE, path.map(([t, up]) => at(a + c * t, b + d * t, up)), flat(a, b), 0.34, 0.58);
  }
  // Four ribs from the legs to the point in the middle.
  for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) rib(s, WHITE, [[0.94, -1], [0.94, SPRING], ...[0.93, 0.85, 0.72, 0.55, 0.36, 0.18, 0].map((t) => [t, cross2(t)])].map(([t, up]) => at(x * t, y * t, up)), flat(x, -y), 0.42, 0.5);
  // The net of thin ribs: six squares each way, each crossed once.
  for (const k of [-2, -1, 0, 1, 2]) for (let i = -3; i < 3; i++) { bar(s, NET, on(k / 3, i / 3), on(k / 3, (i + 1) / 3), 0.2); bar(s, NET, on(i / 3, k / 3), on((i + 1) / 3, k / 3), 0.2); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) bar(s, NET, on((x * (i + 1)) / 3, (y * j) / 3), on((x * i) / 3, (y * (j + 1)) / 3), 0.2);
}

/** The white lantern that hangs in each tower and is lit at night, on cables from the legs. Its size and height are measured in a recent photo and one from about 1965. */
function lantern(s, east, north) {
  const at = 19;
  s.skin("lamp #fff4dc", [[0.3, -0.75], [0.62, -0.5], [0.75, 0], [0.68, 0.5], [0.42, 0.75]].map(([r, up]) => round(r, at + up, 12, east, -north)), { base: true });
  s.skin(NET, [[0.05, -2.1], [0.16, -1.7], [0.08, -1.3], [0.2, -0.75]].map(([r, up]) => round(r, at + up, 8, east, -north)), { base: true });
  for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) bar(s, "metal #b9b9b4", [east + a * 0.4, at + 0.7, -(north + b * 0.4)], [east + a * HALF * 1.35, at + 0.9, -(north + b * HALF * 1.35)], 0.045);
}

export function arches() { const s = shape(); for (const [e, n] of TOWERS) { tower(s, e, n); lantern(s, e, n); } return s; }

// ---- The walls, terraces and fountains around them ----
// The halls themselves are sections in buildings/w394955903.json. This adds what sections can't draw: ribs and pointed arches on their walls.
// The rhythm is counted in photos: 24 bays on the 36.5 m walls of the two north halls, so a bay is 1.52 m (5 feet), and 12 plain panels and 2 bays on their ends. Heights are measured in the same photos. How far things stand out is estimated.
const BAY = 1.524, PANEL = "paint #f1efe8", TRIM = "paint #f6f5f0", DARK = "paint #5d5a5f", RAIL = "paint #f3f2ee", PATH = "concrete #dcd8cc", CAST = "stone #d9cfba", POOL = "paint #9fc4ba";
/** Sections stand on the middle height of the ground under the whole building, which is lower than the courtyard. */
const SUNK = 0.91, up = (h) => h - SUNK, DECK = 3.6;

/** A wall seen from outside, from its left end to its right. `at` takes meters along it, outward and up. */
function wall(a, b) {
  const long = hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], out = [d[1], -d[0]];
  return { long, out: [out[0], 0, -out[1]], at: (u, o, h) => [a[0] + d[0] * u + out[0] * o, h, -(a[1] + d[1] * u + out[1] * o)] };
}
/** A block against a wall. */
const block = (s, m, w, u0, u1, o0, o1, h0, h1) => s.skin(m, [h0, h1].map((h) => [w.at(u0, o1, h), w.at(u1, o1, h), w.at(u1, o0, h), w.at(u0, o0, h)]), { base: true });
/** One side of a pointed arch: from its point in the middle of a bay (0) down to the rib beside it (1). */
const pointed = (steps) => Array.from({ length: steps + 1 }, (_, i) => [sin(((i / steps) * PI) / 2), i / steps]);
/** A curved bar on a wall. The path holds meters along the wall and up. */
const trace = (s, m, w, path, wide, from, to) => rib(s, m, path.map(([u, h]) => w.at(u, (from + to) / 2, h)), w.out, to - from, wide);

/** The arcade at the foot of a wall: open pointed arches under a beam. */
function arcade(s, w, u, half, point, foot, floor) {
  for (const k of [-1, 1]) trace(s, PANEL, w, [...pointed(5).map(([x, y]) => [u + k * x * half, mix(point, foot, y)]), [u + k * half, floor]], 0.2, -0.22, 0.06);
}
/** Bays between ribs that rise above the roof. `kind` is open (a gallery behind), blind (arches in relief) or low (one storey of open arches). */
function bays(s, w, from, count, bay, top, kind, { lower = true, ends = [true, true] } = {}) {
  const half = bay / 2 - 0.13, high = up(top);
  for (let i = ends[0] ? 0 : 1; i <= count - (ends[1] ? 0 : 1); i++) block(s, TRIM, w, from + i * bay - 0.13, from + i * bay + 0.13, -0.25, 0.4, -0.6, high + 0.65);
  block(s, TRIM, w, from, from + count * bay, 0, 0.28, high - 0.4, high - 0.15);
  if (kind !== "low" && lower) block(s, TRIM, w, from, from + count * bay, -0.3, 0.2, DECK - 0.45, DECK);
  for (let i = 0; i < count; i++) {
    const u = from + (i + 0.5) * bay;
    if (kind === "low") {
      // Only its upper part shows in a photo. The wall below the terraces is left plain.
      const face = [w.at(u - half, 0.04, DECK), w.at(u + half, 0.04, DECK), w.at(u + half, 0.04, high - 0.4), w.at(u - half, 0.04, high - 0.4)];
      s.quad(DARK, ...face);
      for (const k of [-1, 1]) trace(s, PANEL, w, [...pointed(5).map(([x, y]) => [u + k * x * half, mix(high - 0.75, high - 2.9, y)]), [u + k * half, DECK]], 0.2, 0.02, 0.24);
      continue;
    }
    for (const k of [-1, 1]) {
      const curve = (a, b, n = 5) => pointed(n).map(([x, y]) => [u + k * x * half, mix(a, b, y)]);
      trace(s, TRIM, w, [...curve(high - 0.65, high - 3.4), ...pointed(3).slice(0, -1).reverse().map(([x, y]) => [u + k * x * half, mix(high - 4.8, high - 3.4, y)])], 0.13, 0, 0.2);
      trace(s, TRIM, w, curve(high - 4.85, high - 8, 6), 0.13, 0, 0.2);
      // Behind the open arches is a gallery, so the wall ends at their curve.
      if (kind === "open") { const c = curve(high - 4.95, high - 8, 6), side = u + k * (bay / 2), roof = up(11.5) + 0.02; for (const o of [0, -0.3]) for (let j = 0; j + 1 < c.length; j++) { const q = [w.at(c[j][0], o, c[j][1]), w.at(c[j + 1][0], o, c[j + 1][1]), w.at(side, o, c[j + 1][1]), w.at(side, o, c[j][1])]; s.quad(PANEL, ...((k > 0) === (o === 0) ? q : q.reverse())); }
        for (const o of [0, -0.3]) { const q = [w.at(u, o, c[0][1]), w.at(side, o, c[0][1]), w.at(side, o, roof), w.at(u, o, roof)]; s.quad(PANEL, ...((k > 0) === (o === 0) ? q : q.reverse())); } }
    }
    if (kind === "open") railing(s, w.at(u - half, -0.1, 0), w.at(u + half, -0.1, 0), DECK);
    if (lower) arcade(s, w, u, half, 3.1, 1.4, -0.4);
  }
}
/** Plain precast panels, each a shallow hollow between two sharp edges, under a thin white roof edge. */
function panels(s, w, from, to, count, top, foot = -1.5) {
  const high = up(top), wide = (to - from) / count, steps = 4, line = [];
  for (let i = 0; i <= count * steps; i++) { const t = ((i % steps) / steps) * 2 - 1; line.push([from + (i / steps) * wide, 0.06 + 0.2 * t * t]); }
  for (let i = 0; i + 1 < line.length; i++) { const [[a, o], [b, q]] = [line[i], line[i + 1]]; s.quad(PANEL, w.at(a, o, foot), w.at(b, q, foot), w.at(b, q, high - 0.3), w.at(a, o, high - 0.3)); }
  block(s, TRIM, w, from - 0.1, to + 0.1, -0.1, 0.38, high - 0.3, high);
}
/** A white railing: posts, two rails and thin uprights. The real one is a denser lattice. */
function railing(s, a, b, floor) {
  const long = hypot(b[0] - a[0], b[2] - a[2]), n = max(2, Math.round(long / 0.28)), p = (t, h) => [mix(a[0], b[0], t), floor + h, mix(a[2], b[2], t)];
  bar(s, RAIL, p(0, 1.05), p(1, 1.05), 0.08); bar(s, RAIL, p(0, 0.15), p(1, 0.15), 0.06);
  for (let i = 0; i <= n; i++) bar(s, RAIL, p(i / n, 0), p(i / n, 1.05), i % 8 ? 0.045 : 0.09);
}
/** A flat slab from its corners, counterclockwise, as [east, north]. */
function slab(s, m, ring, low, high) {
  const flat = (h) => ring.map(([e, n]) => [e, h, -n]), n = ring.length, a = flat(low), b = flat(high);
  for (let i = 0; i < n; i++) s.quad(m, a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]);
  const turn = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  // Clips one ear at a time.
  const left = ring.map((_, i) => i);
  while (left.length > 2) {
    const k = left.findIndex((i, j) => { const h = left.at(j - 1), l = left[(j + 1) % left.length], [p, q, r] = [ring[h], ring[i], ring[l]]; return turn(p, q, r) > 1e-9 && !left.some((o) => o !== h && o !== i && o !== l && turn(p, q, ring[o]) >= 0 && turn(q, r, ring[o]) >= 0 && turn(r, p, ring[o]) >= 0); });
    if (k < 0) throw new Error("This slab crosses itself");
    const [h, i, l] = [left.at(k - 1), left[k], left[(k + 1) % left.length]];
    s.tri(m, b[h], b[i], b[l]); s.tri(m, a[l], a[i], a[h]); left.splice(k, 1);
  }
}
const rectangle = (w, e, s, n) => [[w, s], [e, s], [e, n], [w, n]];

// From OpenStreetMap, in meters east and north of SPOT: west, east, south and north of each terrace, in the same order as the towers, then the links to the two north halls.
const TERRACES = [[-0.4, 12.1, 13.4, 25.6], [5.95, 18.05, 1.4, 13.4], [-5.9, 6.35, -5.15, 7.8], [-17.95, -5.9, -10.75, 1.7], [-12.05, -0.25, -22.65, -10.85]], LINKS = [[-23.8, -17.95, -7.85, -1.45], [18.05, 23.4, 4.1, 10.65]];
/** The low walkway through the pool, and the edge between its upper and lower part. */
const WALK = [[-5.55, -22.65], [-5.55, -35.85], [-9.95, -40.45], [-1.35, -49.05], [-1.45, -56.95], [3.15, -58.55], [3.15, -44.75], [7.65, -40.35], [-1.25, -31.75], [-1.15, -22.65]];
const FOUNTAINS = [[23.3, -36.4, -0.3], [-18.4, -36.4, -0.6], [-27.4, -45.3, -1.4], [-12.4, -48.3, -0.7], [15.2, -42.7, -0.4]];

/** A shallow bowl of eight petals on a foot, as in the photos. */
function fountain(s, east, north, ground) {
  const n = 48, ring = (r, wave, h) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI, k = r * (1 - wave + wave * sqrt(abs(cos(a * 4)))); return [east + k * cos(a), ground + h, -north - k * sin(a)]; });
  s.skin(CAST, [ring(0.75, 0, -0.5), ring(0.6, 0, 0.35), ring(1.3, 0.05, 0.6), ring(2.3, 0.16, 1), ring(2.45, 0.16, 1.25), ring(2.2, 0.16, 1.25), ring(2.15, 0.16, 1.12)], { cap: false });
  s.skin(POOL, [ring(2.16, 0.16, 1.11), ring(2.15, 0.16, 1.12)]);
}

export function courtyard() {
  const s = shape(), nw = [[-24.05, -17.84], [-23.7, 18.76]], ne = [[23.34, -18.27], [23.52, 18.67]];
  // The wall of the northwest hall is an open arcade with a gallery behind it. The one opposite has the same arches in relief over open ones.
  const west = wall(...nw), east = wall(ne[1], ne[0]);
  bays(s, west, 0, 24, west.long / 24, 16.5, "open");
  bays(s, east, 0, 24, east.long / 24, 16.5, "blind");
  // Their ends have two more bays beside the courtyard, then plain panels.
  for (const [w, kind, first] of [[wall(nw[1], [-55.95, 19.06]), "open", true], [wall([-56.3, -17.53], nw[0]), "open", false], [wall([55, 18.51], ne[1]), "blind", false], [wall(ne[0], [36.4, -18.33]), "blind", true]]) {
    const [a, b] = first ? [2 * BAY + 0.13, w.long - 0.1] : [0.1, w.long - 2 * BAY - 0.13];
    bays(s, w, first ? 0 : w.long - 2 * BAY, 2, BAY, 16.5, kind, { ends: [!first, first] });
    panels(s, w, a, b, Math.round((b - a) / 2.44), 16.5);
  }
  // Behind the arches it is dark.
  for (const [w, high] of [[wall([-26.6, -17.6], [-26.6, 18.5]), up(11.5)], [wall([26.25, 18.4], [26.25, -18]), DECK - 0.45]]) s.quad(DARK, w.at(0, 0, -1), w.at(w.long, 0, -1), w.at(w.long, 0, high), w.at(0, 0, high));
  // The southwest hall: arches in relief toward the pool, plain panels toward the plaza. What its foot looks like isn't in a photo.
  const south = wall([-3.55, -61.19], [-35.58, -60.95]);
  bays(s, south, 0, 21, south.long / 21, 16, "blind", { lower: false });
  const plaza = wall([-3.79, -91.94], [-3.55, -61.19]);
  panels(s, plaza, 0.1, plaza.long - 0.2, 12, 16);
  // An aerial photo from 1963 shows the same plain panels on the outer walls. The ground falls away to the west and south. Walls that no photo shows are left flat.
  for (const [a, b, top] of [[[-55.95, 19.06], [-56.3, -17.53], 16.5], [[-67.98, -17.54], [-68.25, -71.03], 10.5], [[-68.25, -71.03], [-35.65, -71.19], 10.5], [[-35.58, -60.95], [-35.82, -91.68], 16], [[-35.82, -91.68], [-3.79, -91.94], 16], [[-3.83, -99.83], [36.11, -100.02], 11], [[36.56, -18.33], [36.2, -87.05], 10.5], [[36.2, -87.05], [70.59, -87.23], 10.5]]) { const w = wall(a, b); panels(s, w, 0.1, w.long - 0.1, Math.round(w.long / 2.44), top, -8); }
  // The low hall behind the plaza.
  const low = wall([36.28, -76.63], [-3.67, -76.44]);
  bays(s, low, 0.3, 26, (low.long - 0.6) / 26, 11, "low");

  // Terraces on piers, with a tower standing over each. The pier spots are estimated.
  const decks = [...TERRACES, ...LINKS];
  for (const [i, [w, e, a, b]] of decks.entries()) {
    slab(s, TRIM, rectangle(w, e, a, b), DECK - 0.45, DECK);
    if (i < 5) for (const x of [0.25, 0.75]) for (const y of [0.25, 0.75]) { const [cx, cy] = [mix(w, e, x), mix(a, b, y)]; slab(s, PANEL, rectangle(cx - 0.4, cx + 0.4, cy - 0.4, cy + 0.4), -1, DECK - 0.45); }
  }
  // North of them the way meets the street. The map's ground is lower there than in the photos, so it slopes down.
  const [w0, e0, , n0] = TERRACES[0], n1 = 41, end = 1.4, slope = (e, n, h) => [e, mix(DECK, end, (n - n0) / (n1 - n0)) + h, -n];
  for (const [h, turn] of [[0, 0], [-0.45, 1]]) { const q = [slope(w0, n0, h), slope(e0, n0, h), slope(e0, n1, h), slope(w0, n1, h)]; s.quad(TRIM, ...(turn ? q.reverse() : q)); }
  s.quad(TRIM, slope(e0, n0, -0.45), slope(e0, n1, -0.45), slope(e0, n1, 0), slope(e0, n0, 0)); s.quad(TRIM, slope(w0, n1, -0.45), slope(w0, n0, -0.45), slope(w0, n0, 0), slope(w0, n1, 0));
  // A railing wherever a terrace ends over the pool.
  const over = (e, n) => decks.some(([w, x, a, b]) => e > w && e < x && n > a && n < b) || (n > n0 - 0.5 && e > w0 && e < e0) || e < -23.6 || e > 23.3;
  for (const [w, e, a, b] of decks) for (const [p, q, x, y] of [[[w, a], [e, a], 0, -1], [[e, a], [e, b], 1, 0], [[e, b], [w, b], 0, 1], [[w, b], [w, a], -1, 0]]) {
    const n = Math.round(hypot(q[0] - p[0], q[1] - p[1]) / 0.25), spot = (t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)], free = Array.from({ length: n }, (_, i) => { const [u, v] = spot((i + 0.5) / n); return !over(u + x * 0.3, v + y * 0.3); });
    for (let i = 0; i < n; i++) if (free[i] && !free[i - 1]) { let j = i; while (free[j]) j++; const [c, d] = [spot(i / n), spot(j / n)], put = ([u, v]) => [u - x * 0.12, 0, -(v - y * 0.12)]; if (j - i > 3) railing(s, put(c), put(d), DECK); }
  }
  // The low walkway and its railings, the step between the two halves of the pool, and the five fountains that run.
  slab(s, PATH, WALK, -1.5, 0.45);
  for (let i = 0; i < WALK.length; i++) { const p = WALK[i], q = WALK[(i + 1) % WALK.length]; if (abs(p[1] - q[1]) < 2 && abs(p[1]) < 24 || (p[1] < -56 && q[1] < -56)) continue; railing(s, [p[0], 0, -p[1]], [q[0], 0, -q[1]], 0.45); }
  slab(s, CAST, rectangle(-25.7, -5.55, -27.75, -27.25), -1.5, 0.4); slab(s, CAST, rectangle(-1.2, 23.3, -27.75, -27.25), -1.5, 0.4);
  for (const f of FOUNTAINS) fountain(s, ...f);
  return s;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = process.argv[2] ?? "models";
  mkdirSync(out, { recursive: true });
  for (const [name, building, make] of [["Pacific Science Center Arches", "w1464047117", arches], ["Pacific Science Center Courtyard", "w394955860", courtyard]]) {
    const file = join(out, `${name.toLowerCase().replaceAll(" ", "-")}.glb`);
    writeFileSync(file, glb(make()));
    console.log(`npm run landmark -- places/us/seattle ${file} --building ${building} --at="${SPOT.join(", ")}" --name "${name}" --license MIT --source https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/seattle.mjs`);
  }
}
