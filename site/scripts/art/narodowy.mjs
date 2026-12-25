// The National Stadium in Warsaw, drawn in code and saved as a .glb file for npm run landmark.
// narodowy.json holds what was measured: where the 72 masts stand and the terrace's edge (OpenStreetMap), and the heights of the roof, masts and terrace (GUGiK's open surface model, NMPT, 0.5 m).
// The sizes of the steel are from the engineers' articles listed in places/pl/warsaw/buildings/w316556318.json.
// Run with: node site/scripts/art/narodowy.mjs narodowy.glb, then:
//   npm run landmark -- places/pl/warsaw narodowy.glb --building w316556318 --at "$(node site/scripts/art/narodowy.mjs --at)" ...
import { readFileSync, writeFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { glb, shape } from "./tools.mjs";

const { cos, sin, PI, hypot, max, min, round, floor, atan2 } = Math;
// The pitch's middle, where the spire hangs. Heights are in meters above the sea, and the map's ground at the spot is 86.6 m.
const SPOT = [52.239473, 21.045715], GROUND = 86.6;
if (process.argv[2] === "--at") { console.log(SPOT.join(", ")); process.exit(); }

const D = JSON.parse(readFileSync(new URL("narodowy.json", import.meta.url), "utf8")), N = 72, s = shape(), p3 = ([x, y], z) => [x, z - GROUND, -y];
let seed = 11;
const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mix = (a, b, t) => a + (b - a) * t, mid2 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
// The far-away version keeps 18 colors, so the whole stadium uses fewer than that.
const STEEL = "metal #d3d5d4", CABLE = "metal #9a9ea0", MEMBRANE = "paint #f0efea", UNDER = "paint #dcdad3", CONCRETE = "concrete #a9a69f", DARK = "metal #3a3f43", GLASS = "glass #7d99a3", FRONT = "glass #3a3f43", GRASS = "plain #66803c", PAVING = "concrete #7e7c7a", RED = ["metal #a3202e", "metal #8f1c28", "metal #a3202e"], SILVER = ["metal #c9c5bd", "metal #bdbab3", "metal #c9c5bd"];

/** A flat piece with four corners, turned to face a direction given as [east, north, up]. */
function face(m, pts, [e, n, u]) {
  const [a, b, c] = pts, x = b.map((v, i) => v - a[i]), y = c.map((v, i) => v - a[i]), k = (x[1] * y[2] - x[2] * y[1]) * e + (x[2] * y[0] - x[0] * y[2]) * u + (x[0] * y[1] - x[1] * y[0]) * -n;
  const q = k < 0 ? [...pts].reverse() : pts;
  for (let i = 1; i + 1 < q.length; i++) s.tri(m, q[0], q[i], q[i + 1]);
}
/** A thin sheet seen from both sides. The map draws both sides of every face up close, and a second face in the same place would flicker. */
const both = face;
/** A round bar, which may get thinner toward its end. */
function tube(m, a, b, r0, r1 = r0, n = 8) {
  const d = b.map((v, i) => v - a[i]), l = hypot(...d), t = d.map((v) => v / l), side = Math.abs(t[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  let u = cross(t, side); const lu = hypot(...u); u = u.map((v) => v / lu); const w = cross(t, u);
  const ring = (c, r) => Array.from({ length: n }, (_, i) => { const x = (i / n) * 2 * PI; return c.map((v, j) => v + r * (cos(x) * u[j] + sin(x) * w[j])); }), A = ring(a, r0), B = ring(b, r1);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; s.quad(m, A[i], A[j], B[j], B[i]); }
}
const cable = (a, b, w, m = CABLE) => s.bar(m, a, b, w);

// ---------- The 72 axes ----------
const next = (i) => (i + 1) % N, on = (i, out) => D.axis[i].map((v, k) => v - D.inward[i][k] * out), outward = (i) => D.inward[i].map((v) => -v);
const between = (i, out, t) => mid2(on(i, out), on(next(i), out), t), facing = (i) => { const [a, b] = [outward(i), outward(next(i))]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
// Where the arches stand, in meters out from the axis points, and how high they rise over the cables.
const ROWS = [5, -4.5, -12.3, -20.1, -27.9, -35.7, -43.5, -51.3, -59.1], RISE = [1.25, 1.75, 1.6, 1.5, 1.4, 1.35, 1.3, 1.2, 1.1], FOOT = 1, FLOOR = 99.8, RING = 8.5, TIP = 16.7, NODE = -43.5;
/** Crown heights belong to bays, so an axis takes the middle of its two bays. */
const crown = (i, k) => D.crowns[i][k], valley = (i, k) => (crown(i, k) + crown((i + N - 1) % N, k)) / 2 - RISE[k], edge = (i) => valley(i, 0) - 1.2;
const tie = (i, z) => FOOT + ((TIP - FOOT) * (z - FLOOR)) / (D.tips[i] - FLOOR);

// ---------- Masts, ties, the ring and its cables ----------
for (let i = 0; i < N; i++) {
  const j = next(i), foot = p3(on(i, FOOT), FLOOR), ring = p3(on(i, RING), edge(i) - 0.5), tip = p3(on(i, TIP), D.tips[i]);
  tube(STEEL, foot, ring, 0.51); tube(STEEL, ring, tip, 0.55, 0.3); tube(STEEL, foot, tip, 0.26, 0.26, 6);
  tube(STEEL, ring, p3(on(j, RING), edge(j) - 0.5), 0.91, 0.91, 10);
  // From the tip in to the roof, sagging as measured.
  const low = valley(i, 6) + 0.5, sag = [[0, 0], [0.18, 0.27], [0.36, 0.51], [0.6, 0.76], [0.82, 0.93], [1, 1]].map(([t, f]) => p3(on(i, mix(TIP, NODE, t)), mix(D.tips[i], low, f)));
  for (let k = 0; k + 1 < sag.length; k++) cable(sag[k], sag[k + 1], 0.24);
  cable(tip, p3(on(j, TIP), D.tips[j]), 0.07);
  // Wind bracing: crossed cables between every other pair of masts.
  if (i % 2) { cable(tip, p3(on(j, RING), edge(j) + 0.4), 0.08); cable(p3(on(j, TIP), D.tips[j]), p3(on(i, RING), edge(i) + 0.4), 0.08); }
  // Under the roof: the lower cable, the lower ring and the posts that hold the two rings apart.
  const post = on(i, -D.outer[i]);
  cable(p3(on(i, RING), edge(i) - 0.6), p3(on(i, NODE), valley(i, 6) - 0.5), 0.2); cable(p3(on(i, NODE), valley(i, 6) - 0.5), p3(post, 134), 0.2);
  tube(DARK, p3(post, 134), p3(post, valley(i, 8)), 0.22, 0.22, 6); cable(p3(post, 134), p3(on(j, -D.outer[j]), 134), 0.45, DARK);
}

// ---------- The fixed roof: a membrane over arches, one bay between two cables at a time ----------
const ACROSS = 6;
for (let i = 0; i < N; i++) {
  const j = next(i), end = (k) => -D.outer[k], lines = [];
  // Each line is [how far out on both axes, height over each axis, rise]. Between arches the membrane sinks.
  const row = (k) => ({ a: k === 0 ? ROWS[0] : max(ROWS[k], end(i) + 1.2), b: k === 0 ? ROWS[0] : max(ROWS[k], end(j) + 1.2), za: valley(i, k), zb: valley(j, k), up: crown(i, k) - (valley(i, k) + valley(j, k)) / 2 });
  const halfway = (p, q, t, dip) => ({ a: mix(p.a, q.a, t), b: mix(p.b, q.b, t), za: mix(p.za, q.za, t), zb: mix(p.zb, q.zb, t), up: mix(p.up, q.up, t) - dip });
  lines.push({ a: 10.2, b: 10.2, za: edge(i), zb: edge(j), up: 0.9 }, { a: 7.6, b: 7.6, za: valley(i, 0) - 0.7, zb: valley(j, 0) - 0.7, up: 1 });
  for (let k = 0; k < ROWS.length; k++) {
    const p = row(k); lines.push(p);
    if (k + 1 < ROWS.length) { const q = row(k + 1); for (const [t, dip] of k ? [[0.25, 0.45], [0.5, 0.65], [0.75, 0.45]] : [[0.35, 1.2], [0.62, 2.2], [0.8, 1.1]]) lines.push(halfway(p, q, t, dip)); }
  }
  const last = row(ROWS.length - 1); lines.push({ ...last, a: end(i), b: end(j), up: 0.35 });
  const at = (l, t) => [mid2(on(i, l.a), on(j, l.b), t), mix(l.za, l.zb, t) + l.up * 4 * t * (1 - t)];
  for (let k = 0; k + 1 < lines.length; k++) for (let t = 0; t < ACROSS; t++) {
    const c = [at(lines[k], t / ACROSS), at(lines[k], (t + 1) / ACROSS), at(lines[k + 1], (t + 1) / ACROSS), at(lines[k + 1], t / ACROSS)].map(([q, z]) => p3(q, z));
    for (const f of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]) face(MEMBRANE, f, [0, 0, 1]);
  }
  // Seen from below, the membrane is simpler.
  const under = [lines[0], ...ROWS.map((_, k) => row(k)), lines.at(-1)];
  for (let k = 0; k + 1 < under.length; k++) for (const [t, u] of [[0, 0.25], [0.25, 0.75], [0.75, 1]]) face(UNDER, [at(under[k], t), at(under[k], u), at(under[k + 1], u), at(under[k + 1], t)].map(([q, z]) => p3(q, z - 0.12)), [0, 0, -1]);
  // The arches show through as fine lines, and the cables lie in the valleys.
  for (let k = 0; k < ROWS.length; k++) for (let t = 0; t < ACROSS; t++) { const l = row(k), [p, y] = at(l, t / ACROSS), [q, z] = at(l, (t + 1) / ACROSS); const w = facing(i).map((v) => v * 0.11), shift = (o, e) => o.map((v, c) => v + w[c] * e); face("metal #c9c5bd", [p3(shift(p, -1), y + 0.05), p3(shift(q, -1), z + 0.05), p3(shift(q, 1), z + 0.05), p3(shift(p, 1), y + 0.05)], [0, 0, 1]); }
  for (let k = 1; k + 1 < ROWS.length; k++) cable(p3(on(i, row(k).a), valley(i, k) + 0.05), p3(on(i, row(k + 1).a), valley(i, k + 1) + 0.05), 0.2);
  // The glass band around the opening, with its dark frame.
  const a0 = on(i, end(i)), b0 = on(j, end(j)), a1 = on(i, -D.inner[i]), b1 = on(j, -D.inner[j]), za = valley(i, 8) + 0.1, zb = valley(j, 8) + 0.1, ga = D.glass[i], gb = D.glass[j];
  both(GLASS, [p3(a0, za), p3(b0, zb), p3(b1, gb), p3(a1, ga)], [0, 0, 1]);
  cable(p3(a0, za), p3(a1, ga), 0.3, DARK); cable(p3(a0, za), p3(b0, zb), 0.4, DARK); cable(p3(a1, ga), p3(b1, gb), 0.55, DARK); tube(DARK, p3(a1, ga - 1.4), p3(b1, gb - 1.4), 0.25, 0.25, 6);
  for (const t of [1 / 3, 2 / 3]) { cable(p3(mid2(a0, b0, t), mix(za, zb, t) + 0.05), p3(mid2(a1, b1, t), mix(ga, gb, t) + 0.05), 0.1, DARK); cable(p3(mid2(a0, a1, t), mix(za, ga, t) + 0.05), p3(mid2(b0, b1, t), mix(zb, gb, t) + 0.05), 0.1, DARK); }
}

// ---------- The outside wall: two panels of aluminum mesh across each bay, in eleven rows ----------
// Red at the bottom and silver at the top. The order of the panels is made up, and the share of red in each row is read from photos.
const SHARE = [1, 0.93, 0.86, 0.78, 0.68, 0.55, 0.42, 0.3, 0.2, 0.12, 0.03], HEM = 108;
for (let i = 0; i < N; i++) {
  const j = next(i), n = [...facing(i), 0], top = (k) => edge(k) + 0.7, z = (k, r) => mix(HEM, top(k), r / SHARE.length), wall = (t, r, out) => { const za = z(i, r), zb = z(j, r); return p3(mid2(on(i, tie(i, za) - 0.65 + out), on(j, tie(j, zb) - 0.65 + out), t), mix(za, zb, t)); };
  SHARE.forEach((share, r) => [0, 1].forEach((h) => {
    const list = chance() < share ? RED : SILVER, m = list[floor(chance() * 3)], t0 = h / 2 + 0.004, t1 = (h + 1) / 2 - 0.004;
    // Every panel leans out at its foot, over the head of the one below.
    both(m, [wall(t0, r + 0.02, 0.4), wall(t1, r + 0.02, 0.4), wall(t1, r + 1, 0), wall(t0, r + 1, 0)], n);
    face(m, [wall(t0, r + 0.02, 0.4), wall(t1, r + 0.02, 0.4), wall(t1, r + 0.02, 0), wall(t0, r + 0.02, 0)], [0, 0, -1]);
  }));
  // Loose panels are dropped from the far-away version, so larger patches of the same colors stand just behind them.
  for (let r = 0; r < SHARE.length; r += 2) { const to = Math.min(r + 2, SHARE.length); face(chance() < SHARE[r] * 1.15 - 0.1 ? RED[i % 2] : SILVER[0], [wall(0, r, -0.35), wall(1, r, -0.35), wall(1, to, -0.35), wall(0, to, -0.35)], n); }
  // The railing along the top.
  for (const y of [0.6, 1.2]) cable(p3(on(i, tie(i, top(i)) - 0.4), top(i) + y), p3(on(j, tie(j, top(j)) - 0.4), top(j) + y), 0.06, STEEL);
  for (let t = 0; t < 2; t++) { const q = between(i, tie(i, top(i)) - 0.4, t / 2), y = mix(top(i), top(j), t / 2); cable(p3(q, y - 0.1), p3(q, y + 1.2), 0.07, STEEL); }
}

// ---------- Inside the wall: the halls, seen through the gap at the foot ----------
for (let i = 0; i < N; i++) {
  const j = next(i), n = [...facing(i), 0], strip = (m, out, y0, y1, d = n) => face(m, [p3(on(i, out), y0), p3(on(j, out), y0), p3(on(j, out), y1), p3(on(i, out), y1)], d), slab = (m, a, b, y, d) => face(m, [p3(on(i, a), y), p3(on(j, a), y), p3(on(j, b), y), p3(on(i, b), y)], d);
  strip(FRONT, -9, 100, 114.5); strip(CONCRETE, -9, 114.5, 128.5);
  for (const t of [0, 1 / 3, 2 / 3]) cable(p3(between(i, -8.9, t), 100), p3(between(i, -8.9, t), 114.5), 0.16, DARK);
  for (const y of [105, 110]) { strip(CONCRETE, -6, y - 0.5, y); slab(CONCRETE, -9, -6, y, [0, 0, 1]); slab(CONCRETE, -9, -6, y - 0.5, [0, 0, -1]); }
  slab(PAVING, -9, 11.5, FLOOR, [0, 0, 1]);
  // Eighteen stairs climb to the upper seats. Each fills one bay in four.
  if (i % 4 === 2) { const a = on(i, -4), b = on(j, -4), c = on(i, -1.4), d = on(j, -1.4), h = [100, 107.4], st = CONCRETE; for (const k of [0, 1]) { const y0 = h[0] + k * 7.4, p = k ? [b, a, d, c] : [a, b, c, d]; both(st, [p3(p[0], y0), p3(p[1], y0 + 7.4), p3(p[3], y0 + 7.4), p3(p[2], y0)], [0, 0, 1]); for (const [q, r] of [[p[0], p[1]], [p[2], p[3]]]) both(st, [p3(q, y0 - 0.8), p3(r, y0 + 6.6), p3(r, y0 + 8.4), p3(q, y0 + 1)], n); } }
  // The bank around the foot: grass, with broad concrete stairs between the lawns.
  const stair = i % 4 === 0;
  if (stair) for (let k = 0; k < 10; k++) { const a = 11.5 + k * 1.2, y = FLOOR - k * 0.48; slab("concrete #bdbab3", a, a + 1.2, y, [0, 0, 1]); strip("concrete #a9a69f", a + 1.2, y - 0.48, y); } else face(GRASS, [p3(on(i, 11.5), FLOOR), p3(on(j, 11.5), FLOOR), p3(on(j, 23.5), 95), p3(on(i, 23.5), 95)], [0, 0, 1]);
}

// ---------- The terrace around it, from the map's outline and the measured heights ----------
{
  const rim = D.terrace, spots = rim.map(([x, y]) => [x, y]), hole = Array.from({ length: N }, (_, i) => on(i, 23.5)), all = [...spots, ...hole], z = (k) => (k < rim.length ? rim[k][2] : 95), v2 = (r) => r.map(([x, y]) => new Vector2(x, y));
  for (const t of ShapeUtils.triangulateShape(v2(spots), [v2(hole)])) face(PAVING, t.map((k) => p3(all[k], z(k))), [0, 0, 1]);
  rim.forEach(([x, y, h, soft], k) => {
    const [a, b, g, also] = rim[(k + 1) % rim.length], l = hypot(a - x, b - y), n = [(b - y) / l, -(a - x) / l, 0];
    // On the park side the terrace ends in a grass bank. By the river it ends in walls.
    if (soft && also) { const o = [n[0] * 11, n[1] * 11]; face(GRASS, [p3([x, y], h), p3([a, b], g), p3([a + o[0], b + o[1]], 86), p3([x + o[0], y + o[1]], 86)], [n[0], n[1], 1]); for (const [q, w] of [[[x, y], h], [[a, b], g]]) both(GRASS, [p3(q, w), p3([q[0] + o[0], q[1] + o[1]], 86), p3(q, 80)], [a - x, b - y, 0]); }
    face(CONCRETE, [p3([x, y], 80), p3([a, b], 80), p3([a, b], g), p3([x, y], h)], n);
    // A low rail along the edge.
    if (h > 94 && g > 94) { face("concrete #c9c5bd", [p3([x, y], h), p3([a, b], g), p3([a, b], g + 0.5), p3([x, y], h + 0.5)], n); face("concrete #c9c5bd", [p3([x, y], h), p3([a, b], g), p3([a, b], g + 0.5), p3([x, y], h + 0.5)], n.map((v) => -v)); cable(p3([x, y], h + 1.1), p3([a, b], g + 1.1), 0.07, STEEL); }
  });
}

// ---------- Seats and pitch ----------
{
  const M = 144, turn = (i) => (i / M) * 2 * PI, spot = (i, r) => [r * cos(turn(i)), r * sin(turn(i))];
  /** Distance from the middle in the direction of point i, from a list that holds half a turn in steps of 5 degrees. */
  const half = (list) => (i) => { const t = ((i / 2) % 36 + 36) % 36, k = floor(t); return mix(list[k], list[(k + 1) % 36], t - k); };
  const soft = (f) => (i) => (f(i - 2) + f(i - 1) + f(i) + f(i + 1) + f(i + 2)) / 5, front = soft(half(D.lower[0])), back = soft(half(D.lower[1]));
  // The axis points, read by direction, give the outside of the building.
  const polar = D.axis.map(([x, y]) => [(atan2(y, x) + 2 * PI) % (2 * PI), hypot(x, y)]).sort((a, b) => a[0] - b[0]);
  const shell = (i) => { const a = turn(((i % M) + M) % M), k = polar.findIndex(([t]) => t > a), q = polar[k < 0 ? 0 : k], p = polar[(k <= 0 ? N : k) - 1], span = (q[0] - p[0] + 2 * PI) % (2 * PI); return mix(p[1], q[1], ((a - p[0] + 2 * PI) % (2 * PI)) / span); };
  const ring = (m, ra, za, rb, zb, d, skip = () => false) => { for (let i = 0; i < M; i++) if (!skip(i)) { const [e, n] = spot(i + 0.5, 1); face(typeof m === "function" ? m(i) : m, [p3(spot(i, ra(i)), za), p3(spot(i + 1, ra(i + 1)), za), p3(spot(i + 1, rb(i + 1)), zb), p3(spot(i, rb(i)), zb)], [e * d[0], n * d[0], d[1]]); } };
  const SEATS = [["plain #a3202e", 6], ["plain #8f1c28", 3], ["plain #c9c5bd", 1.6]], HIGH = [["plain #a3202e", 5], ["plain #8f1c28", 3], ["plain #c9c5bd", 4]], pick = (l) => { let t = chance() * l.reduce((n, [, w]) => n + w, 0); for (const [v, w] of l) if ((t -= w) <= 0) return v; return l[0][0]; };
  /** Steps of seats, with an aisle every few meters. */
  const tier = (from, to, z0, z1, rows, seats) => { for (let k = 0; k < rows; k++) { const r = (t) => (i) => mix(from(i), to(i), t / rows), y = mix(z0, z1, k / rows), up = mix(z0, z1, (k + 1) / rows); ring((i) => (i % 8 === 0 ? "concrete #bdbab3" : pick(seats)), r(k), y, r(k + 0.92), y + 0.12, [0, 1]); ring("concrete #a9a69f", r(k + 0.92), y, r(k + 0.92), up, [-1, 0]); } };
  const plus = (f, d) => (i) => f(i) + d, wall = plus(shell, -10);
  tier(front, back, 92.4, 100.6, 13, SEATS); ring(CONCRETE, front, 90.9, front, 92.4, [-1, 0]);
  ring("concrete #c9c5bd", back, 100.6, plus(back, 5), 100.6, [0, 1]); ring(FRONT, plus(back, 5), 100.6, plus(back, 5), 105, [-1, 0]);
  // Boxes in two glazed rows between the tiers.
  for (const y of [104.6, 107.6]) { ring("concrete #dcdad3", plus(back, 1.5), y, plus(back, 1.5), y + 0.9, [-1, 0]); ring(CONCRETE, plus(back, 1.5), y, plus(back, 6), y, [0, -1]); ring(CONCRETE, plus(back, 1.5), y + 0.3, plus(back, 4), y + 0.3, [0, 1]); ring(GLASS, plus(back, 4), y + 0.3, plus(back, 4), y + 3, [-1, 0]); }
  ring("concrete #dcdad3", plus(back, 1.5), 110.4, plus(back, 1.5), 111.6, [-1, 0]); ring(CONCRETE, plus(back, 1.5), 110.4, plus(back, 6), 110.4, [0, -1]);
  tier(plus(back, 1.7), wall, 110.8, 127.5, 16, HIGH); ring(CONCRETE, wall, 127.5, wall, 128.8, [-1, 0]); ring(DARK, wall, 128.8, plus(wall, 1), 128.8, [0, 1]);
  // The field: grass up to the stands, a running strip of paving, and the lines of a 105 by 68 m pitch along the long axis.
  const A = (120 * PI) / 180, field = ([u, v]) => [u * cos(A) - v * sin(A), u * sin(A) + v * cos(A)], mat = (m, u0, u1, v0, v1, y) => face(m, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map((q) => p3(field(q), y)), [0, 0, 1]);
  ring("plain #66803c", () => 0, 90.95, front, 90.95, [0, 1]);
  for (let k = 0; k < 14; k++) mat(k % 2 ? "plain #4f8a3a" : "plain #5a9643", -57 + (k * 114) / 14, -57 + ((k + 1) * 114) / 14, -37, 37, 91.02);
  const LINE = "plain #f0efea", w = 0.16, Y = 91.08, box = (u0, u1, v0, v1) => { mat(LINE, u0 - w, u1 + w, v0 - w, v0 + w, Y); mat(LINE, u0 - w, u1 + w, v1 - w, v1 + w, Y); mat(LINE, u0 - w, u0 + w, v0, v1, Y); mat(LINE, u1 - w, u1 + w, v0, v1, Y); };
  box(-52.5, 52.5, -34, 34); mat(LINE, -w, w, -34, 34, Y); for (const e of [-1, 1]) { const q = (d, v) => box(min(e * 52.5, e * (52.5 - d)), max(e * 52.5, e * (52.5 - d)), -v, v); q(16.5, 20.16); q(5.5, 9.16); }
  for (let k = 0; k < 40; k++) { const c = (r, i) => p3(field([r * cos((i * PI) / 20), r * sin((i * PI) / 20)]), Y); face(LINE, [c(9.15 - w, k), c(9.15 + w, k), c(9.15 + w, k + 1), c(9.15 - w, k + 1)], [0, 0, 1]); }
  for (const e of [-1, 1]) { const g = (v, y) => p3(field([e * 52.5, v]), y); cable(g(-3.66, 91), g(-3.66, 93.44), 0.14, "paint #f0efea"); cable(g(3.66, 91), g(3.66, 93.44), 0.14, "paint #f0efea"); cable(g(-3.66, 93.44), g(3.66, 93.44), 0.14, "paint #f0efea"); }
}

// ---------- The spire: it hangs in the cables, from 30 to 100 m above the pitch ----------
{
  const up = (z) => p3([0, 0], z), disc = (r, z, n = 40) => Array.from({ length: n }, (_, i) => p3([r * cos((i / n) * 2 * PI), r * sin((i / n) * 2 * PI)], z)), WHITE = "paint #f0efea", FOOTING = 121, HUB = 153.3;
  tube(STEEL, up(FOOTING), up(122.5), 0.15, 0.53, 14); tube(STEEL, up(122.5), up(132), 0.53, 0.8, 14); tube(STEEL, up(132), up(157), 0.8, 0.8, 14);
  // The garage for the folded roof: measured from above, and its bowl from photos.
  s.skin(WHITE, [disc(8.2, 149), disc(10.2, 152.2), disc(10.3, 154.2)], { cap: false }); s.skin(WHITE, [disc(10.3, 154.2), disc(5, 155.4), disc(1.2, 156.6)]);
  for (let i = 0; i < 40; i++) { const a = disc(8.2, 149), b = disc(1, 148.6); s.quad(DARK, a[(i + 1) % 40], a[i], b[i], b[(i + 1) % 40]); }
  // The upper part is painted in red and white rings, with the flag at the top.
  for (let k = 0; k < 8; k++) tube(k % 2 ? "paint #f0efea" : "paint #a3202e", up(156.4 + k * 3), up(159.4 + k * 3), mix(0.8, 0.42, k / 8), mix(0.8, 0.42, (k + 1) / 8), 14);
  tube(STEEL, up(180.4), up(191), 0.2, 0.12);
  const wave = (t) => [0.2 + t * 9.6, sin(t * 5) * 0.7 * t];
  for (let k = 0; k < 8; k++) for (const [m, a, b] of [["paint #f0efea", 187.7, 190.7], ["paint #a3202e", 184.7, 187.7]]) both(m, [p3(wave(k / 8), a), p3(wave((k + 1) / 8), a), p3(wave((k + 1) / 8), b), p3(wave(k / 8), b)], [0, 1, 0]);
  // Four big screens.
  for (const a of [30, 120, 210, 300].map((d) => (d * PI) / 180)) { const o = [cos(a), sin(a)], q = (out, side) => [o[0] * out - o[1] * side, o[1] * out + o[0] * side], pane = (m, out, wide, y0, y1, d) => face(m, [p3(q(out, -wide), y0), p3(q(out, wide), y0), p3(q(out + (y1 - y0) * 0.12, wide), y1), p3(q(out + (y1 - y0) * 0.12, -wide), y1)], [...o.map((v) => v * d), 0]); pane(DARK, 5.2, 4.7, 128.8, 135.2, 1); pane(DARK, 5.1, 4.7, 128.8, 135.2, -1); pane("glass #3a3f43", 5.25, 4.45, 129, 135, 1); for (const y of [129.5, 134.5]) cable(up(y), p3(q(5.2, 0), y), 0.35, DARK); }
  // 72 cables come in. Sixty carry the moving roof, and twelve dive to the spire's foot from the four corners of the opening.
  const inner = D.axis.map((_, i) => on(i, -D.inner[i])), CORNERS = [153, 90, 333, 270], angle = (q) => ((atan2(q[1], q[0]) * 180) / PI + 360) % 360, low = new Set(CORNERS.flatMap((c) => inner.map((q, i) => [Math.abs(((angle(q) - c + 540) % 360) - 180), i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, i]) => i)));
  inner.forEach((q, i) => { const l = hypot(...q); if (low.has(i)) cable(p3(on(i, -D.outer[i]), 134), up(FOOTING + 1), 0.24); else cable(p3(q, D.glass[i]), p3(q.map((v) => (v / l) * 1.6), HUB), 0.14); });
}

const file = process.argv[2] ?? "narodowy.glb";
writeFileSync(file, glb(s));
let high = -Infinity, bad = 0; for (const p of s.sets.values()) p.forEach((v, i) => { if (!Number.isFinite(v)) bad++; if (i % 3 === 1) high = max(high, v); });
if (bad) throw new Error(`${bad} corners have no position.`);
console.log(`${file}: ${round([...s.sets.values()].reduce((n, p) => n + p.length / 9, 0)).toLocaleString("en")} triangles, ${high.toFixed(1)} m above the map's ground. Put it at ${SPOT.join(", ")}`);
