// Rio de Janeiro's landmarks: original shapes, drawn from published sizes, OpenStreetMap outlines, the city's measured heights and openly licensed photos.
// Run with: node site/scripts/art/rio.mjs OUT_FOLDER [name ...]
// Then put each on the map with npm run landmark. The commands are printed.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ShapeUtils, Vector2 } from "three";
import { glb, mix, plus, round, shape, sub, unit, cross } from "./tools.mjs";

const { PI, cos, sin, max, abs, hypot } = Math;

/** Copies a shape into another one. Its front, +z, turns to a compass direction. */
function put(s, part, facing, [x, y, z] = [0, 0, 0]) {
  const a = (facing * PI) / 180, c = -cos(a), d = sin(a);
  for (const [m, p] of part.sets) { if (!s.sets.has(m)) s.sets.set(m, []); const to = s.sets.get(m); for (let i = 0; i < p.length; i += 3) to.push(p[i] * c + p[i + 2] * d + x, p[i + 1] + y, -p[i] * d + p[i + 2] * c + z); }
}

/** A wall from a to b, left to right seen from outside. Gives a spot along it, up it and out from it. */
const wall = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = (u, y, out = 0) => [a[0] + d[0] * u - d[1] * out, y, a[1] + d[1] * u + d[0] * out]; return { at, l }; };

/** A flat panel on a wall, with a round top if asked. `u` is its middle. */
function pane(s, m, w, u, y, wide, tall, { out = 0.06, arch = false } = {}) {
  const r = wide / 2, flat = arch ? tall - r : tall;
  s.quad(m, w.at(u - r, y, out), w.at(u + r, y, out), w.at(u + r, y + flat, out), w.at(u - r, y + flat, out));
  if (arch) for (let i = 0; i < 8; i++) { const p = [i, i + 1].map((k) => w.at(u + r * cos((k / 8) * PI), y + flat + r * sin((k / 8) * PI), out)); s.tri(m, w.at(u, y + flat, out), ...p); }
}
/** A window with a raised frame. */
function opening(s, frame, glass, w, u, y, wide, tall, o = {}) { pane(s, frame, w, u, y - 0.2, wide + 0.55, tall + 0.5, { ...o, out: 0.08 }); pane(s, glass, w, u, y, wide, tall, { ...o, out: 0.14 }); }
/** A block standing out from a wall, such as a pilaster or a ledge. */
function strip(s, m, w, u0, u1, y0, y1, out) {
  const p = (u, y, o) => w.at(u, y, o);
  s.quad(m, p(u0, y0, out), p(u1, y0, out), p(u1, y1, out), p(u0, y1, out)); s.quad(m, p(u0, y1, out), p(u1, y1, out), p(u1, y1, 0), p(u0, y1, 0)); s.quad(m, p(u0, y0, 0), p(u1, y0, 0), p(u1, y0, out), p(u0, y0, out));
  s.quad(m, p(u0, y0, 0), p(u0, y0, out), p(u0, y1, out), p(u0, y1, 0)); s.quad(m, p(u1, y0, out), p(u1, y0, 0), p(u1, y1, 0), p(u1, y1, out));
}
const area = (r) => r.reduce((t, [x, z], i) => { const [a, b] = r[(i + 1) % r.length]; return t + x * b - a * z; }, 0) / 2;
/** Walls and a flat roof on an outline of [x, z] corners. */
function prism(s, m, roof, ring, y0, y1, holes = []) {
  const way = (r, sign) => (area(r) * sign < 0 ? r : [...r].reverse()), outer = way(ring, 1), inner = holes.map((h) => way(h, -1));
  for (const r of [outer, ...inner]) r.forEach(([x, z], i) => { const [a, b] = r[(i + 1) % r.length]; s.quad(m, [x, y0, z], [a, y0, b], [a, y1, b], [x, y1, z]); });
  const v = (r) => r.map(([x, z]) => new Vector2(x, z)), all = [outer, ...inner].flat();
  for (const t of ShapeUtils.triangulateShape(v(outer), inner.map(v))) { const p = t.map((i) => [all[i][0], y1, all[i][1]]), up = cross(sub(p[1], p[0]), sub(p[2], p[0]))[1] > 0; s.tri(roof, ...(up ? p : [p[0], p[2], p[1]])); }
}
/** The walls of an outline, in order, for windows. */
const walls = (ring) => { const r = area(ring) < 0 ? ring : [...ring].reverse(); return r.map((a, i) => wall(a, r[(i + 1) % r.length])); };
/** A turned shape from [radius, height] pairs. */
const lathe = (s, m, x, z, list, n = 24) => s.skin(m, list.map(([r, y]) => round(max(r, 0.02), y, n, x, z)), { base: true });
const octagon = (r, y, x, z) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * 2 * PI; return [x + (r / cos(PI / 8)) * cos(a), y, z - (r / cos(PI / 8)) * sin(a)]; });
/** A gable roof over a box, its ridge along z. */
function gable(s, m, end, x, z, w, d, y0, y1) {
  const l = x - w / 2, r = x + w / 2, f = z + d / 2, b = z - d / 2;
  s.quad(m, [r, y0, f], [r, y0, b], [x, y1, b], [x, y1, f]); s.quad(m, [l, y0, b], [l, y0, f], [x, y1, f], [x, y1, b]);
  s.tri(end, [l, y0, f], [r, y0, f], [x, y1, f]); s.tri(end, [r, y0, b], [l, y0, b], [x, y1, b]);
}
/** Triangles in a wall's plane that must face outward. */
function facing(s, m, w, ...p) { const q = p.map(([u, y, o]) => w.at(u, y, o)), n = cross(sub(q[1], q[0]), sub(q[2], q[0])), o = sub(w.at(0, 0, 1), w.at(0, 0, 0)); s.tri(m, ...(n[0] * o[0] + n[2] * o[2] > 0 ? q : [q[0], q[2], q[1]])); }

// ---- Arcos da Lapa ----
// 17.6 m tall, in two tiers. Its piers stand where OpenStreetMap's outline steps in and out. Tier heights are estimated from photos.
const PIERS = [[34.9, 133.6], [34.3, 131.4], [33.2, 127.5], [32.6, 125.3], [31.5, 121.4], [30.9, 119.2], [29.9, 115.3], [29.3, 113.1], [28.2, 109.2], [27.6, 107], [26.5, 103.1], [25.9, 100.9], [24.9, 97], [24.1, 94.3], [23.1, 90.4], [22.4, 88.2], [21.4, 84.3], [20.8, 82.1], [19.7, 78.2], [19.1, 76], [18, 72.1], [17.3, 69.4], [16.3, 65.6], [15.6, 63.3], [14.6, 59.5], [14, 57.2], [12.9, 53.4], [12.3, 51.1], [11.2, 47.2], [10.5, 44.5], [9.4, 40.6], [8.8, 38.4], [7.8, 34.5], [7.2, 32.3], [6.1, 28.4], [5.5, 26.2], [4.4, 22.3], [3.7, 19.9], [2.7, 16], [2.1, 13.8], [1, 9.9], [0.4, 7.7], [-0.7, 3.8], [-1.3, 1.6], [-2.3, -2.3], [-3.1, -5], [-4.1, -8.9], [-4.7, -11.2], [-5.8, -15], [-6.4, -17.2], [-7.5, -21.1], [-8.1, -23.4], [-9.2, -27.2], [-9.9, -29.9], [-10.9, -33.8], [-11.5, -36], [-12.6, -39.9], [-13.2, -42.1], [-14.3, -46], [-14.9, -48.2], [-15.9, -52.1], [-16.7, -54.8], [-17.8, -58.7], [-18.4, -60.9], [-19.4, -64.8], [-20, -67], [-21.1, -70.9], [-21.7, -73.1], [-22.9, -77.5], [-23.5, -79.7], [-24.6, -83.9], [-25.2, -86.1], [-26.3, -90], [-26.9, -92.2], [-28, -96.1], [-28.6, -98.3], [-29.7, -102.2], [-30.4, -104.9], [-31.5, -108.8], [-32.1, -111], [-33.1, -114.9], [-33.7, -117.1], [-34.8, -121], [-35.4, -123.2], [-36.5, -127.1], [-37.2, -129.8], [-38.3, -133.7]];
function arcos() {
  const s = shape(), LIME = "paint #efece3", UNDER = "paint #dcd7ca", WIRE = "metal #55575a", TOP = 17.6, LEDGE = 6.4, HALF = 1.45, SHIFT = 1.72, n = 10;
  // The list runs down the west side of the wall, so the middle lies half its thickness to the east.
  const spots = [[41.1, 148.8], ...PIERS, [-41.8, -148.9]].map(([e, u]) => [e, -u]), mid = spots.map(([x, z], i) => { const a = spots[max(0, i - 1)], b = spots[i + 1] ?? spots[i], l = hypot(b[0] - a[0], b[1] - a[1]); return [x + ((b[1] - a[1]) / l) * SHIFT, z - ((b[0] - a[0]) / l) * SHIFT]; });
  const both = (draw, a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * HALF, nz = ((b[0] - a[0]) / l) * HALF; draw(wall([a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz])); draw(wall([b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz])); };
  for (let i = 0; i + 1 < mid.length; i++) {
    const a = mid[i], b = mid[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]), end = i === 0 || i === mid.length - 2, open = !end && l > 3.4;
    both((w) => {
      if (!open) {
        // A pier: thicker at the foot of each tier, with a round hole above.
        strip(s, LIME, w, 0, l, -1, 3.1, 0.42); strip(s, LIME, w, 0, l, LEDGE, 11.3, 0.28);
        s.quad(LIME, w.at(0, 3.1), w.at(l, 3.1), w.at(l, LEDGE), w.at(0, LEDGE));
        if (end || l < 1.9) { s.quad(LIME, w.at(0, 11.3), w.at(l, 11.3), w.at(l, TOP), w.at(0, TOP)); return; }
        const y0 = 13.2, y1 = 15.4, c = l / 2, m = (y0 + y1) / 2, r = 0.55, k = 16, h = (y1 - y0) / 2;
        s.quad(LIME, w.at(0, 11.3), w.at(l, 11.3), w.at(l, y0), w.at(0, y0)); s.quad(LIME, w.at(0, y1), w.at(l, y1), w.at(l, TOP), w.at(0, TOP));
        for (let j = 0; j < k; j++) {
          const [p, q] = [j, j + 1].map((v) => { const t = ((v + 0.5) / k) * 2 * PI, x = cos(t), y = sin(t), f = Math.min(c / max(abs(x), 1e-6), h / max(abs(y), 1e-6)); return [[c + x * r, m + y * r], [c + x * f, m + y * f]]; });
          for (const t of [[p[0], p[1], q[1]], [p[0], q[1], q[0]]]) facing(s, LIME, w, ...t.map(([u, y]) => [u, y, 0]));
          s.quad(UNDER, w.at(...p[0], 0), w.at(...q[0], 0), w.at(...q[0], -HALF), w.at(...p[0], -HALF)); s.quad(UNDER, w.at(...p[0], -HALF), w.at(...q[0], -HALF), w.at(...q[0], 0), w.at(...p[0], 0));
        }
        return;
      }
      for (const [spring, top] of [[3.1, LEDGE], [11.3, TOP]]) for (let j = 0; j < n; j++) {
        const [p, q] = [j, j + 1].map((k) => [l / 2 - (l / 2) * cos((k / n) * PI), spring + (l / 2) * sin((k / n) * PI)]);
        s.quad(LIME, w.at(...p), w.at(...q), w.at(q[0], top), w.at(p[0], top)); s.quad(UNDER, w.at(...p, -HALF), w.at(...q, -HALF), w.at(...q), w.at(...p));
      }
      for (const u of [0.2, 0.5, 0.8]) pane(s, UNDER, w, l * u, 16.4, 0.6, 0.75, { arch: true, out: 0.03 });
    }, a, b);
    // The ledge between the tiers and the track bed on top close the wall.
    both((w) => { strip(s, LIME, w, 0, l, LEDGE - 0.35, LEDGE, 0.42); s.quad(LIME, w.at(0, TOP), w.at(l, TOP), w.at(l, TOP, -HALF), w.at(0, TOP, -HALF)); s.quad(LIME, w.at(0, LEDGE), w.at(l, LEDGE), w.at(l, LEDGE, -HALF), w.at(0, LEDGE, -HALF)); }, a, b);
    // The sides of a pier, seen through the arches.
    if (!open) for (const [p, q] of [[a, b], [b, a]]) { const t = unit([p[0] - q[0], 0, p[1] - q[1]]), side = [-t[2], 0, t[0]], at = (o, y) => plus([p[0], y, p[1]], side, o); for (const [y0, y1, o] of [[-1, 3.1, HALF + 0.42], [LEDGE, 11.3, HALF + 0.28]]) { s.quad(UNDER, at(o, y0), at(-o, y0), at(-o, y1), at(o, y1)); s.quad(UNDER, at(-o, y0), at(o, y0), at(o, y1), at(-o, y1)); } }
    if (i % 12 === 6) { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t = unit([-(b[1] - a[1]), 0, b[0] - a[0]]), at = (o, y) => plus([c[0], y, c[1]], t, o); s.bar(WIRE, at(-1.2, TOP), at(-1.2, TOP + 4.6), 0.12); s.bar(WIRE, at(1.2, TOP), at(1.2, TOP + 4.6), 0.12); s.bar(WIRE, at(-1.2, TOP + 4.6), at(1.2, TOP + 4.6), 0.12); }
  }
  return { s, at: [-22.913027, -43.179953] };
}

// ---- Igreja da Candelária ----
// 62.24 m to the top of the dome. The city measured the walls at 23 m, the towers' main stage at 37 m and the drum at 35 m. The rest is estimated from photos.
function candelaria() {
  const s = shape(), L = shape(), GRANITE = "ashlar #93796a", WHITE = "paint #ebe8e0", TILE = "tile #b05a38", PALE = "stone #c9bfb0", DOME = "stone #b8a999", GLASS = "glass #4a5058", DOOR = "paint #4f5f50", GREEN = "copper #4c6a5c", C = 23;
  // Walls and roofs: the nave, the arms and the back.
  const body = [[-18.4, 36], [18.4, 36], [18.4, 3.6], [20.8, 3.6], [20.8, -12.8], [18.3, -12.8], [18.3, -36], [-18.2, -36], [-18.2, -13.4], [-22, -13.4], [-22, 4.2], [-18.4, 4.2]];
  prism(L, WHITE, TILE, body, -1, C - 1.6); prism(L, GRANITE, TILE, body.map(([x, z]) => [x * 1.012, z * 1.006]), C - 1.6, C);
  gable(L, TILE, WHITE, 0, 13.5, 34, 28, C, C + 5); gable(L, TILE, WHITE, 0, -24.5, 34, 22, C, C + 5);
  for (const w of walls(body)) {
    if (w.l < 6) continue;
    strip(L, GRANITE, w, 0, w.l, -1, 1.4, 0.25); strip(L, GRANITE, w, 0, w.l, 10.4, 11.4, 0.45);
    const front = w.l > 36.7 && w.at(0, 0)[2] > 30, bays = front ? 0 : Math.round(w.l / 5.6), step = w.l / max(bays, 1);
    for (let i = 0; i <= bays && bays; i++) strip(L, GRANITE, w, max(0, i * step - 0.5), Math.min(w.l, i * step + 0.5), 1.4, C - 1.6, 0.22);
    for (let i = 0; i < bays; i++) { opening(L, GRANITE, GLASS, w, (i + 0.5) * step, 3.6, 1.6, 3.4); opening(L, GRANITE, GLASS, w, (i + 0.5) * step, 13.2, 1.7, 4.6, { arch: true }); }
  }
  // The front: seven bays, with a tower at each end and a wide pediment over the middle.
  const f = wall([-18.4, 36], [18.4, 36]), bays = [-14.3, -8.6, -4.6, 0, 4.6, 8.6, 14.3].map((x) => x + 18.4);
  for (const x of [-18, -17, -11.6, -10.7, -6.9, -6.2, -2.7, -2, 2, 2.7, 6.2, 6.9, 10.7, 11.6, 17, 18]) strip(L, GRANITE, f, x + 18.4 - 0.4, x + 18.4 + 0.4, 1.4, C - 1.6, 0.4);
  strip(L, GRANITE, f, 0, 36.8, 10.2, 11.6, 0.8); strip(L, GRANITE, f, 0, 36.8, C - 1.7, C, 0.95);
  bays.forEach((u, i) => {
    const mid = i === 3, end = i === 0 || i === 6;
    opening(L, GRANITE, end || i === 1 || i === 5 ? DOOR : "paint #2f2b28", f, u, 0.2, mid ? 2.9 : 2, mid ? 6.4 : 3.8, { arch: mid });
    if (i === 1 || i === 5) opening(L, GRANITE, GLASS, f, u, 14, 1.5, 2.2, { arch: true }); else opening(L, GRANITE, GLASS, f, u, 12.9, mid ? 2.4 : 1.8, mid ? 5.6 : 4.4, { arch: true });
    if (!mid) opening(L, GRANITE, WHITE, f, u, 6.6, 1.5, 1.4);
  });
  const P = [[-10.6, C], [10.6, C], [0, C + 6.4]], g = wall([-18.4, 36.5], [18.4, 36.5]);
  facing(L, WHITE, g, ...P.map(([x, y]) => [x + 18.4, y, 0])); facing(L, WHITE, wall([18.4, 34.6], [-18.4, 34.6]), ...P.map(([x, y]) => [18.4 - x, y, 0]));
  for (const k of [-1, 1]) L.bar(GRANITE, [k * 11.2, C + 0.2, 35.6], [0, C + 6.9, 35.6], 2.4, 1);
  pane(L, GRANITE, g, 18.4, C + 1.3, 2.6, 3.2, { arch: true, out: 0.15 });
  L.box(GRANITE, 0, 35.6, 1.2, 1.2, C + 6.6, C + 8.4); L.bar(GREEN, [0, C + 8.4, 35.6], [0, C + 12.6, 35.6], 0.28); L.bar(GREEN, [-1.1, C + 11.2, 35.6], [1.1, C + 11.2, 35.6], 0.28);
  // Towers.
  for (const x of [-14.3, 14.3]) {
    const z = 32, stage = (w, y0, y1, m = WHITE) => L.box(m, x, z, w, w, y0, y1), sides = (w) => [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]].map(([a, b, c, d]) => wall([x + (a * w) / 2, z + (b * w) / 2], [x + (c * w) / 2, z + (d * w) / 2]));
    stage(7.6, C, 35.6);
    for (const w of sides(7.6)) { for (const u of [0.5, 1.5, 6.1, 7.1]) strip(L, GRANITE, w, u - 0.42, u + 0.42, C, 35.6, 0.25); pane(L, GRANITE, w, 3.8, C + 0.9, 2.9, 2.9, { arch: true, out: 0.1 }); pane(L, PALE, w, 3.8, C + 1.2, 2.2, 2.3, { arch: true, out: 0.16 }); opening(L, GRANITE, "paint #2b2826", w, 3.8, 28, 1.8, 5, { arch: true }); }
    stage(8.9, 35.6, 37, GRANITE); stage(7.2, 37, 38.1, GRANITE);
    for (const a of [-1, 1]) for (const b of [-1, 1]) lathe(L, GRANITE, x + a * 3.8, z + b * 3.8, [[0.35, 37], [0.5, 38.6], [0.2, 39.2], [0.34, 39.7], [0.02, 40.8]], 8);
    stage(4.6, 38.1, 43); for (const w of sides(4.6)) { for (const u of [0.4, 4.2]) strip(L, GRANITE, w, u - 0.4, u + 0.4, 38.1, 43, 0.3); opening(L, GRANITE, "paint #2b2826", w, 2.3, 39.2, 1.2, 2.8, { arch: true }); }
    stage(5.6, 43, 43.9, GRANITE);
    L.skin(WHITE, [[2.4, 43.9], [2.3, 45], [1.75, 46], [1.15, 47], [0.8, 48.2], [0.62, 49.4]].map(([r, y]) => octagon(r, y, x, z)));
    lathe(L, GREEN, x, z, [[0.2, 49.4], [0.62, 50], [0.62, 50.6], [0.12, 51.2], [0.08, 54]], 10); L.bar(GREEN, [x - 0.8, 52.8, z], [x + 0.8, 52.8, z], 0.14);
  }
  // The dome over the crossing: an eight-sided drum, a railing with eight statues, and a lantern.
  const X = 0, Z = -4.6, drum = 9.4;
  L.skin(GRANITE, [octagon(drum, C - 1, X, Z), octagon(drum, 34.2, X, Z)]); L.skin(GRANITE, [octagon(drum + 0.8, 34.2, X, Z), octagon(drum + 0.8, 35.2, X, Z)], { base: true });
  const o = octagon(drum, 0, X, Z);
  o.forEach((p, i) => { const q = o[(i + 1) % 8], w = wall([p[0], p[2]], [q[0], q[2]]); opening(L, PALE, WHITE, w, w.l / 2, 26.4, 2.5, 5.6, { arch: true }); for (const u of [0.5, 1.4, w.l - 1.4, w.l - 0.5]) strip(L, GRANITE, w, u - 0.32, u + 0.32, C, 34.2, 0.22); });
  const rail = octagon(drum + 0.5, 0, X, Z);
  rail.forEach((p, i) => { const q = rail[(i + 1) % 8]; L.bar(PALE, [p[0], 36.4, p[2]], [q[0], 36.4, q[2]], 0.4, 0.22); for (let k = 0; k <= 9; k++) { const t = k / 10; L.bar(PALE, [mix(p[0], q[0], t), 35.2, mix(p[2], q[2], t)], [mix(p[0], q[0], t), 36.3, mix(p[2], q[2], t)], 0.2); } lathe(L, "stone #d8d1c4", p[0], p[2], [[0.5, 35.2], [0.5, 36.6], [0.45, 36.7], [0.52, 37.8], [0.3, 38.6], [0.24, 38.8], [0.26, 39.2], [0.05, 39.5]], 8); });
  lathe(L, PALE, X, Z, [[8.3, 35.2], [8.3, 38.2], [8.7, 38.3], [8.7, 38.8], [8.1, 38.9]], 32);
  for (let i = 0; i < 16; i++) { const a = [i + 0.3, i + 0.7].map((k) => (k / 16) * 2 * PI), w = wall([X + 8.32 * cos(a[0]), Z - 8.32 * sin(a[0])], [X + 8.32 * cos(a[1]), Z - 8.32 * sin(a[1])]); pane(L, GLASS, w, w.l / 2, 36, 1.1, 1.9, { arch: true, out: 0.12 }); }
  const curve = (t) => [8.05 * cos(t * PI * 0.5) ** 0.82, 38.9 + 11.6 * sin(t * PI * 0.5)], rings = Array.from({ length: 13 }, (_, i) => curve((i / 12) * 0.9));
  lathe(L, DOME, X, Z, rings, 40);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI; for (let k = 0; k + 1 < rings.length; k++) L.bar("stone #b3a392", ...[k, k + 1].map((j) => [X + rings[j][0] * cos(a), rings[j][1], Z - rings[j][0] * sin(a)]), 0.3, 0.12); }
  const y = rings.at(-1)[1], r = rings.at(-1)[0];
  lathe(L, "stone #dcd5c8", X, Z, [[r + 0.5, y - 0.2], [r + 0.5, y + 0.4], [1.25, y + 0.5], [1.25, y + 3.6], [1.65, y + 3.7], [1.65, y + 4.1], [1.1, y + 4.6], [0.95, y + 5.4], [0.4, y + 6.4], [0.3, y + 7]], 16);
  for (let i = 0; i < 8; i++) { const a = [i + 0.2, i + 0.8].map((k) => (k / 8) * 2 * PI), w = wall([X + 1.25 * cos(a[0]), Z - 1.25 * sin(a[0])], [X + 1.25 * cos(a[1]), Z - 1.25 * sin(a[1])]); pane(L, GLASS, w, w.l / 2, y + 0.9, 0.5, 2.3, { arch: true, out: 0.1 }); }
  lathe(L, GREEN, X, Z, [[0.3, y + 7], [0.75, y + 7.6], [0.75, y + 8.2], [0.2, y + 8.9]], 12); L.bar(GREEN, [X, y + 8.8, Z], [X, 62.24, Z], 0.16); L.bar(GREEN, [X - 0.6, 61.2, Z], [X + 0.6, 61.2, Z], 0.16);
  put(s, L, 69.6);
  return { s, at: [-22.900846, -43.177794] };
}

// ---- Theatro Municipal ----
// Outline and main heights from OpenStreetMap: body 20.6 m, dome 29.1 m, stage house 32.4 m. The eagle's 6 m wingspan is published. The rest is estimated from photos.
function theatro() {
  const s = shape(), L = shape(), CREAM = "stone #e4dac3", LIGHT = "stone #ddd8cd", FOOT = "ashlar #a8937c", COPPER = "copper #6b9f93", DARK = "copper #55827a", GOLD = "gold #c99a2e", GLASS = "glass #454650", DOOR = "paint #33333b", X = 7.2, TOP = 19.2;
  // The body, wider at each step back from the street.
  const front = [[-9.5, 43], [24, 43], [24, 38.5], [26.6, 38.5], [26.6, 20.7], [-16.8, 20.7], [-13.3, 22.4], [-12.8, 39.8], [-9.5, 39.8]], back = [[29.6, 20.6], [29.6, -4.4], [33.8, -4.4], [34.6, -27], [25.4, -36], [-26, -36], [-29.3, -34], [-22.1, -10.5], [-21.7, -2], [-17.2, -1.8], [-16.8, 20.7], [26.6, 20.7]];
  for (const [ring, tall] of [[front, TOP], [back, 20.6]]) {
    prism(L, CREAM, "copper #7ba79b", ring, 0, tall);
    for (const w of walls(ring)) {
      if (w.l < 3 || (ring === front && w.at(0, 0)[2] > 42 && w.at(w.l, 0)[2] > 42)) continue;
      strip(L, FOOT, w, 0, w.l, -1, 2.4, 0.3); strip(L, CREAM, w, 0, w.l, 8, 8.6, 0.4); strip(L, CREAM, w, 0, w.l, tall - 3.2, tall - 2.5, 0.75); strip(L, CREAM, w, 0, w.l, tall - 0.3, tall + 0.1, 0.35);
      const n = Math.floor(w.l / 3.6), step = w.l / max(n, 1);
      for (let i = 0; i < n; i++) { opening(L, LIGHT, GLASS, w, (i + 0.5) * step, 3.3, 1.4, 3.4, { arch: true }); opening(L, LIGHT, GLASS, w, (i + 0.5) * step, 9.6, 1.5, 4.8); strip(L, LIGHT, w, i * step + 0.1, i * step + 0.6, 8.6, tall - 3.2, 0.35); }
    }
  }
  // Steps, the six giant columns and the three doors.
  for (let i = 0; i < 12; i++) L.box(FOOT, X, 46.4 - i * 0.18 - 0, 19 - i * 0.12, 6.8 - i * 0.36, i ? i * 0.2 : -1, (i + 1) * 0.2);
  const f = wall([-9.5, 43], [24, 43]), u = (x) => x + 9.5, Z = 44.3;
  L.box(FOOT, X, 43.4, 24.6, 1.6, 0, 2.4);
  for (const x of [-10.6, -8.2, -2.7, 2.7, 8.2, 10.6]) {
    L.box(FOOT, X + x, Z, 2.1, 2.4, 0, 4.6);
    L.skin(LIGHT, [[0.98, 4.6], [0.82, 5.1], [0.8, 9], [0.7, 14.2]].map(([r, y]) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 2 * PI, k = r * (i % 2 ? 0.93 : 1); return [X + x + k * cos(a), y, Z - k * sin(a)]; })));
    lathe(L, LIGHT, X + x, Z, [[0.74, 14.2], [0.85, 14.9], [1.02, 15.5], [1.12, 15.8]], 12);
  }
  for (const x of [-5.45, 0, 5.45]) {
    pane(L, FOOT, f, u(X + x), 2.4, 4, 5.6, { arch: true, out: 0.1 }); pane(L, DOOR, f, u(X + x), 2.4, 3, 4.8, { arch: true, out: 0.2 });
    L.box(LIGHT, X + x, 43.7, 3.9, 1.6, 7.9, 8.2); for (let k = -4; k <= 4; k++) L.box(LIGHT, X + x + k * 0.44, 44.3, 0.18, 0.18, 8.2, 9); L.box(LIGHT, X + x, 44.3, 3.9, 0.3, 9, 9.2);
    opening(L, LIGHT, GLASS, f, u(X + x), 8.6, 3, 5.6); for (const k of [-0.75, 0, 0.75]) strip(L, "metal #6a6460", f, u(X + x + k) - 0.05, u(X + x + k) + 0.05, 8.6, 14.2, 0.22);
    strip(L, GOLD, f, u(X + x) - 1.6, u(X + x) + 1.6, 14.8, 15.4, 0.22);
  }
  // The band with the theater's name, the ledge above it, and the parapet with its curved crest.
  L.box(CREAM, X, 44.1, 24.4, 2.8, 15.8, 18); const e = wall([X - 12.2, 45.5], [X + 12.2, 45.5]);
  pane(L, "paint #c5ccd0", e, 12.2, 16.3, 14, 1.2, { out: 0.05 }); for (const k of [2.3, 22.1]) pane(L, GOLD, e, k, 16.4, 3.2, 0.9, { out: 0.08 });
  // Plain gold letters.
  const FONT = { T: "111010010010010", H: "101101111101101", E: "111100110100111", A: "010101111101101", R: "110101110101101", O: "111101101101111", M: "10001110111010110001", U: "101101101101111", N: "10011101101110011001", I: "11111", C: "111100100100111", P: "110101110100100", L: "100100100100111" };
  { const text = "THEATRO MUNICIPAL", wide = (c) => (c === " " ? 2 : (c === "M" ? 5 : c === "N" ? 4 : c === "I" ? 1 : 3) + 1), all = [...text].reduce((t, c) => t + wide(c), -1), d = 0.17; let at = 12.2 - (all * d) / 2;
    for (const c of text) { if (c !== " ") { const n = wide(c) - 1, rows = FONT[c].length / n; [...FONT[c]].forEach((b, i) => { if (b === "1") pane(L, GOLD, e, at + ((i % n) + 0.5) * d, 16.45 + (rows - 1 - Math.floor(i / n)) * (0.9 / rows), d, 0.9 / rows, { out: 0.11 }); }); } at += wide(c) * d; } }
  L.box(CREAM, X, 44.2, 26, 4, 18, 18.8); L.box(CREAM, X, 43.6, 22.6, 1.6, 18.8, 21);
  L.box(CREAM, X, 43.8, 7, 2, 18.8, 21.4); const crest = wall([X - 3.5, 44.8], [X + 3.5, 44.8]), rear = wall([X + 3.5, 42.8], [X - 3.5, 42.8]);
  for (const [w, k] of [[crest, 1], [rear, 1]]) for (let i = 0; i < 12; i++) { const [p, q] = [i, i + 1].map((j) => [3.5 + 3.5 * cos((j / 12) * PI), 21.4 + 2.9 * sin((j / 12) * PI) * k]); facing(L, CREAM, w, [3.5, 21.4, 0], [...p, 0], [...q, 0]); if (w === crest) L.quad(CREAM, w.at(...p, 0), w.at(...p, -2), w.at(...q, -2), w.at(...q, 0)); }
  lathe(L, LIGHT, X, 44.9, [[0.6, 20.6], [1.3, 21.6], [1.4, 22.8], [0.8, 24], [0.3, 24.8]], 12);
  for (const k of [-1, 1]) lathe(L, "stone #8e877b", X + k * 8.8, 43.7, [[0.9, 21], [1.1, 21.8], [0.7, 22.6], [0.45, 23.2], [0.42, 23.8], [0.1, 24.2]], 10);
  // Round corner towers with green and gold domes.
  for (const x of [X - 15.2, X + 15.2]) {
    const z = 40.6, R = 4.9, ring = (k, n) => { const a = (k / n) * 2 * PI; return [x + R * cos(a), z - R * sin(a)]; };
    lathe(L, FOOT, x, z, [[R + 0.35, -1], [R + 0.35, 2.4], [R, 2.5]], 32); lathe(L, CREAM, x, z, [[R, 2.4], [R, 7.8], [R + 0.9, 8], [R + 0.9, 8.4], [R - 0.3, 8.5], [R - 0.3, 15.6], [R + 0.3, 15.7], [R + 0.3, 17.6], [R + 1.2, 18], [R + 1.2, 18.7], [R + 0.2, 18.9], [R + 0.2, 20.2], [R - 0.7, 20.4]], 32);
    for (let i = 0; i < 10; i++) {
      const w = wall(ring(i + 0.1, 10), ring(i + 0.9, 10)), a = ((i + 0.5) / 10) * 2 * PI, b = (i / 10) * 2 * PI;
      pane(L, FOOT, w, w.l / 2, 3, 2, 4, { arch: true, out: 0.36 }); pane(L, GLASS, w, w.l / 2, 3.2, 1.5, 3.6, { arch: true, out: 0.42 }); pane(L, GLASS, w, w.l / 2, 9.2, 1.4, 4.8, { out: 0.12 });
      lathe(L, LIGHT, x + (R + 0.1) * cos(b), z - (R + 0.1) * sin(b), [[0.36, 8.5], [0.3, 9], [0.27, 14.6], [0.4, 15.3]], 10);
      strip(L, GOLD, w, 0, w.l, 14.8, 15.3, 0.12);
      for (let k = 0; k < 4; k++) { const t = b + (k / 4) * (PI / 5); L.bar(LIGHT, [x + (R + 0.75) * cos(t), 8.4, z - (R + 0.75) * sin(t)], [x + (R + 0.75) * cos(t), 9.2, z - (R + 0.75) * sin(t)], 0.18); }
      L.bar(LIGHT, [x + (R + 0.75) * cos(b), 9.25, z - (R + 0.75) * sin(b)], [x + (R + 0.75) * cos(b + PI / 5), 9.25, z - (R + 0.75) * sin(b + PI / 5)], 0.25);
      if (i % 2) lathe(L, GOLD, x + 3.95 * cos(a), z - 3.95 * sin(a), [[0.02, 23], [0.62, 23.4], [0.62, 24.2], [0.02, 24.6]], 8);
    }
    const dome = Array.from({ length: 11 }, (_, i) => { const t = (i / 10) * 0.9 * (PI / 2); return [4.2 * cos(t) ** 0.8, 20.4 + 6.4 * sin(t)]; });
    lathe(L, COPPER, x, z, dome, 30); for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI; for (let k = 0; k < 10; k++) L.bar(GOLD, ...[k, k + 1].map((j) => [x + dome[j][0] * cos(a), dome[j][1], z - dome[j][0] * sin(a)]), 0.16, 0.14); }
    lathe(L, GOLD, x, z, [[1.1, 26.4], [1.2, 26.9], [0.7, 27.3], [0.9, 27.9], [0.5, 28.3]], 12); lathe(L, LIGHT, x, z, [[0.4, 28.3], [0.75, 28.8], [0.75, 29.4], [0.3, 29.9], [0.05, 30]], 12);
  }
  // The great dome over the hall, on a low windowed drum.
  const DX = 6.1, DZ = 7.8, low = 20.6, big = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * 0.86 * (PI / 2); return [12.1 * cos(t), 23.2 + 5.9 * sin(t)]; });
  lathe(L, CREAM, DX, DZ, [[12.2, low - 0.5], [12.2, 22.7], [12.8, 22.8], [12.8, 23.2], [12.1, 23.3]], 40); lathe(L, COPPER, DX, DZ, big, 40);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 2 * PI, w = wall([DX + 12.2 * cos(a), DZ - 12.2 * sin(a)], [DX + 12.2 * cos(a + PI / 10), DZ - 12.2 * sin(a + PI / 10)]); pane(L, GLASS, w, w.l / 2, 21.1, 1.7, 1.2, { out: 0.12 }); for (let k = 0; k < 8; k++) L.bar(DARK, ...[k, k + 1].map((j) => [DX + big[j][0] * cos(a), big[j][1], DZ - big[j][0] * sin(a)]), 0.26, 0.2); }
  lathe(L, "metal #3d4543", DX, DZ, [[2.8, 28.8], [2.8, 29.8], [3.1, 29.9], [2.2, 30.6], [0.8, 31.4]], 20); lathe(L, GOLD, DX, DZ, [[0.5, 31.4], [0.35, 32.2], [0.9, 32.8], [0.9, 33.3], [0.4, 33.9]], 14);
  // The eagle: a body, a head and two raised wings, 6 m from tip to tip.
  lathe(L, GOLD, DX, DZ, [[0.1, 33.7], [0.42, 34.2], [0.46, 35], [0.22, 35.5], [0.26, 35.8], [0.05, 36.1]], 10);
  for (const k of [-1, 1]) { const p = [[k * 0.3, 35.1], [k * 1.6, 36.5], [k * 3, 37.4], [k * 2.7, 36.3], [k * 1.9, 35.3], [k * 0.3, 34.3]].map(([x, y]) => [DX + x, y, DZ - abs(x) * 0.15]); for (let i = 1; i + 1 < p.length; i++) { L.tri(GOLD, p[0], p[i], p[i + 1]); L.tri(GOLD, p[0], p[i + 1], p[i]); } }
  // The stage house, with a copper gable between scrolled end walls.
  const SX = 5.2, stage = [[-12, -4], [22.4, -4], [22.4, -30.6], [-12, -30.6]];
  prism(L, CREAM, COPPER, stage, 20, 26.4); gable(L, COPPER, CREAM, SX, -17.3, 34.4, 26.6, 26.4, 32.4);
  for (const w of walls(stage)) { strip(L, CREAM, w, 0, w.l, 25.7, 26.4, 0.5); const n = Math.floor(w.l / 4.4); for (let i = 0; i < n; i++) opening(L, LIGHT, GLASS, w, ((i + 0.5) * w.l) / n, 22.2, 1.5, 2.4); }
  for (const z of [-3.6, -31]) { for (const k of [-1, 1]) L.bar(CREAM, [SX + k * 17.6, 26.5, z], [SX, 32.7, z], 1, 0.9); lathe(L, CREAM, SX, z, [[1.2, 31.6], [1.9, 32.4], [1.7, 33.6], [0.9, 34.2], [0.1, 34.4]], 14); }
  put(s, L, 151);
  return { s, at: [-22.909008, -43.176689] };
}

// ---- Copacabana Palace ----
// Outlines and heights from OpenStreetMap: 28.7 m to the main ledge, 38.4 m to the top floor. The city measured 34.7 m and 38.4 m. The rest is estimated from photos.
function palace() {
  const s = shape(), L = shape(), WHITE = "paint #f0ede6", SHADE = "paint #dcd8cf", ROOF = "concrete #cfcac0", GLASS = "glass #59646c", TAN = "paint #c9ad84";
  const main = [[1.9, -25], [-11.3, -25.3], [-11.4, -19.3], [-12.2, -19.3], [-12.3, -13.4], [-11.4, -13.3], [-11.6, -3.7], [-12.7, -4.1], [-12.9, 2.6], [-11.8, 2.3], [-11.9, 7.5], [-7.5, 7.6], [-7.5, 8.8], [-1.3, 8.9], [-1.3, 7.7], [6.5, 7.8], [6.5, 8.8], [12.6, 8.9], [12.7, 7.8], [21.7, 8], [21.7, 8.9], [28.4, 9], [28.5, 8], [37.8, 8.2], [37.8, 9.1], [43.4, 9.2], [43.4, 8.4], [51.7, 8.5], [51.7, 9.4], [57.5, 9.5], [57.5, 8.7], [62.3, 8.8], [62.4, 3.6], [63.5, 3.6], [63.7, -3.3], [62.6, -3.4], [62.8, -12.2], [63.9, -12.2], [64, -19.2], [62.9, -19.2], [63, -24.6], [50.4, -24.8], [50.4, -22.3], [28.9, -22.5], [28.7, -18.8], [23.2, -18.8], [23.3, -21.2], [16.4, -21.5], [16.4, -23], [1.9, -23.2]];
  const yards = [[[15.8, -13.8], [5.7, -14], [5.5, -5.4], [14.9, -5.1], [15.7, -6.2]], [[38.6, -13.6], [41.6, -13.5], [41.5, -9.7], [50.5, -9.5], [50.4, -4.8], [38.4, -5]]];
  prism(L, WHITE, ROOF, main, -1, 28.7, yards);
  const ROWS = [[5.6, 3.6, true], [10.7, 2.3], [14.3, 2.3], [17.9, 2.3], [21.5, 2.3], [25, 2.2]];
  for (const w of walls(main)) {
    strip(L, WHITE, w, 0, w.l, 4.3, 4.7, 0.25); strip(L, WHITE, w, 0, w.l, 9.4, 9.8, 0.3); strip(L, WHITE, w, 0, w.l, 28, 28.9, 0.8);
    if (w.l < 3.6) continue;
    const bay = w.l > 5 && w.l < 7 && w.at(0, 0)[2] > 8.4, n = bay ? (w.l > 6.6 ? 2 : 1) : max(1, Math.round(w.l / 2.9)), step = w.l / n;
    if (bay) for (const u of [0.45, w.l - 0.45]) strip(L, TAN, w, u - 0.16, u + 0.16, 10.4, 26.6, 0.06);
    for (let i = 0; i < n; i++) for (const [y, tall, arch] of [[0.6, 3.1], ...ROWS]) { opening(L, SHADE, GLASS, w, (i + 0.5) * step, y, arch ? 1.7 : 1.35, tall, { arch: Boolean(arch) }); if (w.at(0, 0)[2] > 7 && (y === 14.3 || y === 17.9) && !bay) strip(L, SHADE, w, (i + 0.5) * step - 0.95, (i + 0.5) * step + 0.95, y - 0.3, y + 0.55, 0.7); }
  }
  // Above the main ledge: an attic with a railing, a smaller top floor, and a taller middle.
  const attic = [[-10.6, 6.6], [61.2, 7.6], [61.8, -22], [50.6, -22], [50.6, -4.6], [38.2, -4.8], [38.2, -14], [16, -14], [15.6, -5], [5.3, -5], [5.4, -14.2], [-1, -14.4], [-10.4, -14.4]], top = [[-8.8, 4.2], [59.2, 5], [59.8, -20.8], [50.8, -20.8], [50.6, -4.4], [38.1, -4.6], [38, -13.4], [16.2, -13.6], [15.5, -4.9], [5.2, -4.9], [5.2, -13.8], [-1, -14], [-8.6, -8.4]];
  prism(L, WHITE, ROOF, attic, 28.7, 33.8); prism(L, WHITE, ROOF, top, 33.8, 38.4);
  for (const w of walls(attic)) { strip(L, WHITE, w, 0, w.l, 33.8, 34.7, 0.15); const n = Math.floor(w.l / 2.9); for (let i = 0; i < n; i++) opening(L, SHADE, GLASS, w, ((i + 0.5) * w.l) / n, 30, 1.3, 2.3); }
  for (const w of walls(top)) { strip(L, WHITE, w, 0, w.l, 38.1, 38.7, 0.4); const n = Math.floor(w.l / 3.4); for (let i = 0; i < n; i++) opening(L, SHADE, GLASS, w, ((i + 0.5) * w.l) / n, 35.3, 1.5, 1.9); }
  L.box(WHITE, 25.1, 4.6, 15.4, 8.4, 28.7, 40.6); L.box(WHITE, 25.1, 4.6, 16.2, 9.2, 40.6, 41.4);
  const c = wall([17.4, 8.8], [32.8, 8.8]);
  strip(L, WHITE, c, 0, 15.4, 34.1, 34.5, 0.4); for (let i = 0; i < 5; i++) opening(L, SHADE, i === 2 ? WHITE : GLASS, c, 2 + i * 2.85, 36, 1.5, 3, { arch: true });
  pane(L, "paint #4a4642", c, 7.7, 32.2, 11.5, 0.22, { out: 0.05 }); 
  // The hotel's name in plain letters.
  const FONT = { C: "111100100100111", O: "111101101101111", P: "110101110100100", A: "010101111101101", B: "110101110101110", N: "10011101101110011001", L: "100100100100111", E: "111100110100111" };
  { const text = "COPACABANA PALACE", wide = (k) => (k === " " ? 3 : (k === "N" ? 4 : 3) + 1), all = [...text].reduce((t, k) => t + wide(k), -1), d = 0.17; let at = 7.7 - (all * d) / 2; for (const k of text) { if (k !== " ") { const n = wide(k) - 1, rows = FONT[k].length / n; [...FONT[k]].forEach((b, i) => { if (b === "1") pane(L, "paint #2d2b29", c, at + ((i % n) + 0.5) * d, 32.7 + (rows - 1 - Math.floor(i / n)) * 0.22, d, 0.22, { out: 0.07 }); }); } at += wide(k) * d; } }
  L.bar("metal #c8c8c6", [25.1, 41.4, 4.6], [25.1, 48, 4.6], 0.14);
  // The low wings behind, around the pool, and the terrace in front.
  const low = [[-11.8, -67.3], [-12, -51.6], [-10, -51.6], [-11.3, -25.3], [1.9, -25], [1.9, -23.2], [16.4, -23], [16.4, -21.5], [28.9, -21], [28.9, -22.5], [50.4, -22.3], [50.4, -24.8], [61.9, -24.6], [62.3, -51], [64.2, -51], [64.8, -69.4], [35.6, -68.9], [17, -70], [-11.6, -70]], pool = [[58.8, -45.1], [58.5, -29.2], [22.9, -30.1], [23.3, -45.5]];
  prism(L, WHITE, ROOF, low, -1, 11.9, [pool]);
  for (const w of [...walls(low), wall([22.9, -30.1], [58.5, -29.2]), wall([58.8, -45.1], [23.3, -45.5])]) { if (w.l < 4 || abs(w.at(w.l / 2, 0)[2] + 23.6) < 2.8) continue; strip(L, WHITE, w, 0, w.l, 11, 11.9, 0.4); const n = Math.floor(w.l / 3.6); for (let i = 0; i < n; i++) for (const y of [1, 4.8, 8.2]) opening(L, SHADE, GLASS, w, ((i + 0.5) * w.l) / n, y, 1.4, 2.1); }
  L.quad("paint #3f93a8", [30, 0.4, -33.5], [52, 0.4, -33.2], [52, 0.4, -41.4], [30, 0.4, -41.7]);
  L.box(WHITE, 24.7, 11.4, 72, 5, -1, 4.2); const t = wall([-11.3, 13.9], [60.7, 13.9]);
  for (let i = 0; i < 20; i++) opening(L, SHADE, GLASS, t, (i + 0.5) * 3.6, 0.6, 2.4, 2.8); strip(L, WHITE, t, 0, 72, 4, 4.9, 0.2);
  for (const k of [6, 30, 54]) L.quad("paint #f7f5ef", t.at(k, 3.7, 0.1), t.at(k, 3.1, 2.2), t.at(k + 12, 3.1, 2.2), t.at(k + 12, 3.7, 0.1));
  put(s, L, 149.7);
  return { s, at: [-22.96722, -43.17905] };
}

// ---- Sugarloaf cable car ----
// Stations and lines where OpenStreetMap has them. Station roofs follow the city's measured heights. Cabins, cable thickness and sag are estimated from photos.
const HALL = {
  I: { at: [-22.955827, -43.16701], ring: [[19.1, -8.9], [6.9, -14.2], [-6.5, -20.1], [-19.1, 9], [6.5, 20.1]], tall: 8.8 },
  II: { at: [-22.951763, -43.16508], ring: [[-1.8, -12.3], [12, -6.9], [8.5, 1.9], [11.5, 3.1], [7.9, 12.2], [-12, 4.4], [-8.5, -4.6], [-5.3, -3.3]], tall: 12.4 },
  III: { at: [-22.951071, -43.163486], ring: [[-10.5, 8.8], [-12.8, -2.5], [-2.3, -4.6], [-3.2, -8.6], [8.8, -11.1], [12.8, 9], [2.1, 11.1], [1.1, 6.4]], tall: 8.2 },
  IV: { at: [-22.949524, -43.156557], ring: [[-6.8, 9], [2.2, 6.9], [1.4, 3.2], [10.4, 1.1], [8.8, -5.8], [-0.2, -3.7], [-1.4, -8.9], [-10.4, -6.8], [-8.5, 1.6]], tall: 11.4 },
};
/** One line between two halls. `at` is the model's own spot, and `floors` are the grounds of both halls above it, read from the map. */
function cableCar(from, to, at, floors, ends, sag) {
  const s = shape(), CONCRETE = "concrete #c3c0b8", BLUE = "paint #41698f", GLASS = "glass #1e2830", WHITE = "paint #e9e9e5", BLACK = "metal #26282a", ROPE = "metal #3a3c3e";
  const flat = ([la, lo]) => [(lo - at[1]) * 111320 * cos((at[0] * PI) / 180), -(la - at[0]) * 111320];
  [from, to].forEach((h, i) => {
    const [x, z] = flat(h.at), y = floors[i], ring = h.ring.map(([a, b]) => [a + x, b + z]);
    prism(s, CONCRETE, "metal #9ba1a5", ring, y - 12, y + h.tall - 1.2); prism(s, BLUE, "metal #a9aeb1", ring.map(([a, b]) => [x + (a - x) * 1.05, z + (b - z) * 1.05]), y + h.tall - 1.2, y + h.tall);
    for (const w of walls(ring)) if (w.l > 4) { strip(s, "glass #3d4c56", w, 0.7, w.l - 0.7, y + 1.2, y + h.tall - 2, 0.12); for (let u = 0.7; u < w.l; u += 2.4) strip(s, CONCRETE, w, u - 0.12, u + 0.12, y + 1, y + h.tall - 1.6, 0.22); }
  });
  const a = flat(ends[0]), b = flat(ends[1]), A = [a[0], floors[0] + from.tall - 2.6, a[1]], B = [b[0], floors[1] + to.tall - 2.6, b[1]], d = unit([B[0] - A[0], 0, B[2] - A[2]]), side = [-d[2], 0, d[0]];
  const on = (t, o, lift = 0) => { const p = plus(A, sub(B, A), t); return plus([p[0], p[1] - 4 * sag * t * (1 - t) + lift, p[2]], side, o); };
  // Two tracks, each a pair of thick ropes to roll on and a thinner one to pull.
  for (const track of [-3.6, 3.6]) {
    for (const [o, up, w] of [[-0.45, 0, 0.16], [0.45, 0, 0.16], [0, -0.7, 0.1]]) for (let i = 0; i < 24; i++) s.bar(ROPE, on(i / 24, track + o, up), on((i + 1) / 24, track + o, up), w);
    // One cabin goes up while the other comes down.
    const t = track < 0 ? 0.4 : 0.6, top = on(t, track), y = top[1], L = shape();
    L.box(BLACK, 0, 0, 1.2, 4.2, 0, 0.55); for (const z of [-1.7, -0.6, 0.6, 1.7]) for (const x of [-0.45, 0.45]) L.box("metal #8a5a3a", x, z, 0.2, 0.7, -0.05, 0.75);
    for (const x of [-0.5, 0.5]) for (const z of [-1.5, 1.5]) L.bar(BLACK, [x * 0.5, 0, 0], [x * 2, -3.5, z], 0.22);
    const slab = (w, l, h) => { const c = 0.7; return [[-w / 2 + c, l / 2], [w / 2 - c, l / 2], [w / 2, l / 2 - c], [w / 2, -l / 2 + c], [w / 2 - c, -l / 2], [-w / 2 + c, -l / 2], [-w / 2, -l / 2 + c], [-w / 2, l / 2 - c]].map(([p, q]) => [p, h, q]); };
    L.skin(WHITE, [slab(2.7, 4.9, -6.5), slab(3.1, 5.5, -5.7)], { base: true }); L.skin(GLASS, [slab(3.15, 5.6, -5.7), slab(3.25, 5.7, -4.9), slab(3, 5.4, -3.75)]); L.skin(WHITE, [slab(3.1, 5.5, -3.75), slab(2.9, 5.2, -3.45)], { base: true });
    for (const z of [-2.2, 2.2]) L.bar(BLACK, [-1.7, -6.8, z], [1.7, -6.8, z], 0.12);
    put(s, L, (Math.atan2(d[0], -d[2]) * 180) / PI, [top[0], y, top[2]]);
  }
  return { s, at };
}

// Grounds are read from the map: the first line's spot is at the lower station, and the second line's is in the gap between the two hills.
const MAIN = {
  "arcos-da-lapa": arcos, candelaria, "theatro-municipal": theatro, "copacabana-palace": palace,
  "sugarloaf-cable-car-1": () => cableCar(HALL.I, HALL.II, HALL.I.at, [0, 201.1], [[-22.955699, -43.1669426], [-22.9516774, -43.1650278]], 16),
  "sugarloaf-cable-car-2": () => cableCar(HALL.III, HALL.IV, [-22.95033, -43.16011], [106.7, 281.5], [[-22.951118, -43.1635786], [-22.9495381, -43.1566401]], 26),
};

const [out, ...names] = process.argv.slice(2);
if (!out) { console.log("Say where the .glb files go."); process.exit(1); }
mkdirSync(out, { recursive: true });
for (const name of names.length ? names : Object.keys(MAIN)) {
  const { s, at } = MAIN[name]();
  let count = 0, tall = 0; for (const p of s.sets.values()) { count += p.length / 9; for (let i = 1; i < p.length; i += 3) tall = max(tall, p[i]); if (!p.every(Number.isFinite)) throw new Error(`${name} has a broken corner`); }
  writeFileSync(join(out, `${name}.glb`), glb(s));
  console.log(`${name}: ${count} triangles, ${tall.toFixed(1)} m, --at "${at.map((v) => v.toFixed(6)).join(", ")}"`);
}
