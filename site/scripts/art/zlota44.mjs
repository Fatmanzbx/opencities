// Złota 44 in Warsaw, drawn in code and saved as a .glb file for npm run landmark.
// The crest, the roof, the garden and the foot of the curved side are measured from GUGiK's open surface model (NMPT, 0.5 m).
// The curves in between are worked out from two openly licensed photos, whose cameras were placed with corners known from that model.
// Run with: node site/scripts/art/zlota44.mjs zlota44.glb, then:
//   npm run landmark -- places/pl/warsaw zlota44.glb --building w33068248 --at "$(node site/scripts/art/zlota44.mjs --at)" ...
import { writeFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { along, glb, mix, plus, shape, unit } from "./tools.mjs";

const { cos, sin, PI, hypot, max, min, round, floor } = Math;
// Everything is in meters: along Złota street to the east (u), away from it to the north (v), and above the ground around the building (y), which is 114.7 m above the sea.
const CORNER = [52.2309726, 21.002167], TURN = (18.988 * PI) / 180, SPOT = [28, 19], KY = 111320, KX = KY * cos((CORNER[0] * PI) / 180);
const east = (u, v) => u * cos(TURN) - v * sin(TURN), north = (u, v) => u * sin(TURN) + v * cos(TURN);
if (process.argv[2] === "--at") { console.log([CORNER[0] + north(...SPOT) / KY, CORNER[1] + east(...SPOT) / KX].map((v) => v.toFixed(6)).join(", ")); process.exit(); }

const s = shape(), p3 = ([u, v, y]) => [east(u - SPOT[0], v - SPOT[1]), y, -north(u - SPOT[0], v - SPOT[1])];
let seed = 44;
const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, whole = (a, b) => a + floor(chance() * (b - a + 1)), pick = (list) => list[whole(0, list.length - 1)];

const WHITE = "paint #e6eaec", LINE = "metal #aeb6ba", STEEL = "metal #8f989d", DARK = "metal #5a6267", ROOF = "concrete #8c8b86", DECK = "concrete #6b625a", LAWN = "paint #5f7b3c", HEDGE = "paint #56613a", POOL = "paint #4f9aa6";
const PANES = ["glass #4b626c", "glass #55707a", "glass #5f7d83", "glass #435a68"], SPANDREL = "glass #3d4f57", GREEN = ["glass #6d8a86", "glass #7b9791", "glass #5d7a78"];

// ---------- The curves ----------
// Each is a list of [height, u, v].
const line = (list) => { const l = [...list].sort((a, b) => a[0] - b[0]), U = l.map((p) => [p[0], p[1]]), V = l.map((p) => [p[0], p[2]]); return (y) => { const e = (L) => (y < L[0][0] ? L[0][1] + ((L[1][1] - L[0][1]) * (y - L[0][0])) / (L[1][0] - L[0][0]) : along(L, y)); return [e(U), e(V), y]; }; };
const SE = line([[192.1, 25.8, -2.8], [175, 24.4, -2.2], [160, 22.5, -1.3], [145, 20.9, -0.4], [130, 19.8, 0.7], [115, 19.4, 1.7], [100, 19.9, 2.6], [88, 21, 3.1], [70, 22, 4.3], [55, 24.6, 5.9], [45, 26.8, 7], [37.8, 28.6, 7.9], [31, 30.3, 8.7]]);
const NE = line([[156.4, 32, 40.4], [140, 30.4, 39.7], [125, 29.1, 39.1], [110, 28.4, 38.8], [95, 28.4, 38.5], [82, 29.4, 38.3], [70, 31, 38], [60, 32.6, 37.7], [50, 34.4, 37.4], [40, 36.6, 37], [31, 38.8, 36.6]]);
const FOOT = line([[88, 21, 3.1], [70, 22.6, 1.9], [55, 25, 0.5], [40, 27.9, -0.8], [31, 29.5, -1.7], [13, 30.7, -3.6]]);
const EDGE = line([[173, 3.6, -0.3], [157, 1.6, -0.3], [138, 0.4, 0.2], [114, 0.1, 0.9], [99, 0.6, 1.3], [84, 1.4, 1.3]]);
const GROOVE = line([[90, -3.7, 1.2], [70, -1.9, 0.2], [51, 0.4, -1.2], [36, 2.7, -2.4], [23, 7, -3], [17, 9, -3.2]]);
const NORTH = line([[142, 11, 40.5], [95, 12.5, 39.7], [27, 12.5, 39.1]]);
const SW = line([[181.4, -5.5, 0.5], [165, -5.5, 0.3], [141, -5.5, 0.8], [115, -5.5, 1.5], [88, -5.5, 2.2], [61, -5.5, 0], [28, -5.5, -2.9]]);
const upright = (u, v) => (y) => [u, v, y], shifted = (c, du, dv) => (y) => plus(c(y), [du, dv, 0]);
const crest = ([u, v]) => 0.745 * u - 0.958 * v + 170.4;

// ---------- Walls ----------
const STOREY = 3.43, level = (y) => (y - 1.4) / STOREY, storey = (k) => 1.4 + k * STOREY;
/** A wall between two curves, a on the left and b on the right as seen from outside. It is straight across, and straight from one floor to the next, so its pieces always meet. */
function wall(a, b, { keep = [] } = {}) {
  const at = (t, y, out = 0) => {
    const k = floor(level(y) + 1e-6), f = max(0, level(y) - k), q = (c) => { const [p, r] = [c(storey(k)), c(storey(k + 1))]; return [mix(p[0], r[0], f), mix(p[1], r[1], f)]; }, [p, r] = [q(a), q(b)], n = unit([r[1] - p[1], p[0] - r[0], 0]);
    return [mix(p[0], r[0], t) + n[0] * out, mix(p[1], r[1], t) + n[1] * out, y];
  };
  const cut = (poly) => keep.reduce((list, inside) => {
    const out = [];
    list.forEach((p, i) => { const q = list[(i + 1) % list.length], [m, n] = [inside(p, at(...p)), inside(q, at(...q))]; if (m >= 0) out.push(p); if (m * n < 0) out.push([mix(p[0], q[0], m / (m - n)), mix(p[1], q[1], m / (m - n))]); });
    return out;
  }, poly);
  /** One flat piece, cut where the wall ends. */
  const piece = (m, t0, t1, y0, y1, out = 0) => {
    if (t1 - t0 < 1e-5 || y1 - y0 < 1e-4) return;
    const c = cut([[t0, y0], [t1, y0], [t1, y1], [t0, y1]]);
    for (let i = 1; i + 1 < c.length; i++) s.tri(m, ...[c[0], c[i], c[i + 1]].map(([t, y]) => p3(at(t, y, out))));
  };
  const wide = (y) => { const [p, q] = [at(0, y), at(1, y)]; return hypot(q[0] - p[0], q[1] - p[1]); };
  return { at, piece, wide };
}
const floors = (y0, y1, each) => { for (let k = floor(level(y0) + 1e-6); storey(k) < y1 - 0.01; k++) each(k, max(y0, storey(k)), min(y1, storey(k + 1))); };

/** White panels with a row of windows on every floor, some of them deeper, in runs of a few panels. */
function banded(w, y0, y1, { module = 2.45, tones = PANES } = {}) {
  const n = max(2, round(w.wide((y0 + y1) / 2) / module));
  floors(y0, y1, (k, lo, hi) => {
    const b = storey(k), band = (m, t0, t1, p, q, out) => w.piece(m, t0 / n, t1 / n, max(lo, b + p), min(hi, b + q), out);
    let j = 0;
    while (j < n) {
      const run = min(n - j, whole(2, 4)), kind = chance(), [p, q] = kind < 0.4 ? [0.75, 2.75] : kind < 0.75 ? [1.25, 2.75] : [0.75, 2.2], tone = pick(tones);
      band(WHITE, j, j + run, 0, p); band(WHITE, j, j + run, q, STOREY);
      for (let i = 0; i < run; i++) band(chance() < 0.25 ? pick(tones) : tone, j + i, j + i + 1, p, q);
      const e = 0.05 / module;
      for (let i = 0; i <= run; i++) band(LINE, j + i - (i ? e : 0), j + i + (i < run ? e : 0), p, q, 0.05);
      if (q - p > 1.9) band(LINE, j, j + run, 1.22, 1.3, 0.05);
      j += run;
    }
  });
}
/** Upright stripes of glass and white panels that step sideways every few floors. */
function striped(w, y0, y1, { module = 1.3, tones = PANES, ends = 2 } = {}) {
  const n = max(4, round(w.wide((y0 + y1) / 2) / module)), edges = [ends], next = [];
  while (edges.at(-1) < n - ends - 1) edges.push(min(n - ends, edges.at(-1) + (edges.length % 2 ? whole(1, 2) : whole(1, 3))));
  if (edges.at(-1) < n - ends) edges.push(n - ends);
  // The first stripe at each end is glass, so there is an even number of edges.
  if (edges.length % 2) edges.splice(edges.length - 2, 1);
  edges.forEach((_, i) => (next[i] = whole(1, 8)));
  floors(y0, y1, (k, lo, hi) => {
    const b = storey(k), e = 0.045 / module;
    edges.forEach((x, i) => { if (--next[i] > 0) return; next[i] = whole(4, 9); const to = x + pick([-1, 1]), left = i ? edges[i - 1] : 0, right = i + 1 < edges.length ? edges[i + 1] : n; if (to > left && to < right && to >= 1 && to <= n - 1) edges[i] = to; });
    [0, ...edges].forEach((x, i) => {
      const to = edges[i] ?? n, glass = i % 2 === 0, tone = pick(tones);
      if (!glass) return w.piece(WHITE, x / n, to / n, lo, hi);
      w.piece(SPANDREL, x / n, to / n, lo, min(hi, b + 0.85)); w.piece(tone, x / n, to / n, max(lo, b + 0.85), hi);
      for (let j = x; j <= to; j++) w.piece(LINE, max(0, (j - e) / n), min(1, (j + e) / n), lo, hi, 0.05);
      for (const y of [b, b + 0.85]) w.piece(LINE, x / n, to / n, max(lo, y - 0.04), min(hi, y + 0.04), 0.05);
    });
  });
}
const plain = (m, w, y0, y1, out) => floors(y0, y1, (k, lo, hi) => w.piece(m, 0, 1, lo, hi, out));

/** A flat shape facing up or down. Corners are [u, v], or [u, v, y]. */
function flat(m, ring, y, { down = false } = {}) {
  for (const t of ShapeUtils.triangulateShape(ring.map(([a, b]) => new Vector2(a, b)), [])) {
    const [A, B, C] = t.map((i) => [ring[i][0], ring[i][1], ring[i][2] ?? y]), up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
    s.tri(m, ...(up !== down ? [A, B, C] : [A, C, B]).map(p3));
  }
}
const area = (r) => r.reduce((n, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return n + x * b - a * y; }, 0) / 2, ccw = (r) => (area(r) < 0 ? [...r].reverse() : r);
/** A wall between two spots, facing right of the way from a to b, whose top or foot may slope. */
const side = (m, a, b, y0, y1) => { const [p, q] = [y0, y1].map((y) => (Array.isArray(y) ? y : [y, y])); s.quad(m, p3([...a, p[0]]), p3([...b, p[1]]), p3([...b, q[1]]), p3([...a, q[0]])); };
const block = (m, ring, y0, y1, top = m) => { const r = ccw(ring); r.forEach((a, i) => side(m, a, r[(i + 1) % r.length], y0, y1)); flat(top, r, y1); };
const box = (m, u0, u1, v0, v1, y0, y1, top) => block(m, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], y0, y1, top);
const bar = (m, a, b, w, h) => s.bar(m, p3(a), p3(b), w, h);
/** A thin white frame along a curve. */
const trim = (c, y0, y1, w = 0.35, m = WHITE) => { const ys = [y0]; floors(y0, y1, (k, lo, hi) => ys.push(hi)); for (let i = 0; i + 1 < ys.length; i++) bar(m, c(ys[i]), c(ys[i + 1]), w); };

// ---------- The straight tower ----------
const TOP = { nw: 184.3, sw: 181.4, ne: 183.3, se: 181.6 }, SOFFIT = 28, NWc = upright(-5, 40), NEc = upright(27, 37.4), SEc = upright(24.6, 12);
const under = (l, r) => ([t, y]) => mix(l, r, t) - y;
striped(wall(NWc, SW, { keep: [under(TOP.nw, TOP.sw)] }), SOFFIT, TOP.nw);
striped(wall(NEc, NWc, { keep: [under(TOP.ne, TOP.nw), ([, y], p) => max(p[0] < 13.2 ? 1 : -1, y - crest(p) + 1.5)] }), SOFFIT, TOP.nw);
striped(wall(SEc, NEc, { keep: [under(TOP.se, TOP.ne), ([, y], p) => y - crest(p) + 0.8] }), 150, TOP.ne);
{
  // The south wall shows only beside the curved part.
  const right = (y) => { const [u, v] = y > 89 ? EDGE(y) : GROOVE(y); return [u + 1.4, max(v, SW(y)[1]) + 0.45, y]; };
  striped(wall(SW, right, { keep: [under(TOP.sw, TOP.sw)] }), SOFFIT, 172.5, { ends: 1 });
  striped(wall(upright(-5.5, 0.5), upright(16, 1), { keep: [under(TOP.sw, TOP.se)] }), 172.5, TOP.se, { ends: 2 });
}
trim(SW, SOFFIT, TOP.sw); trim(NWc, SOFFIT, TOP.nw);
flat(DARK, [[-5, 40], [-5.5, -2.9], [6, -2.9], [6, 39]], SOFFIT, { down: true });
{
  const ring = [[-5.5, 0.5, TOP.sw], [16, 1, TOP.se], [24.6, 12, TOP.se], [27, 37.4, TOP.ne], [-5, 40, TOP.nw]], mid = [11, 19], inner = ring.map(([u, v, y]) => { const d = hypot(u - mid[0], v - mid[1]); return [u + ((mid[0] - u) / d) * 0.8, v + ((mid[1] - v) / d) * 0.8, y]; }), FLOOR = 179.2;
  ring.forEach((a, i) => { const j = (i + 1) % ring.length, b = ring[j]; s.quad(WHITE, p3(a), p3(b), p3(inner[j]), p3(inner[i])); side(STEEL, inner[j].slice(0, 2), inner[i].slice(0, 2), FLOOR, [inner[j][2], inner[i][2]]); });
  flat(ROOF, inner.map(([u, v]) => [u, v]), FLOOR);
  // Machinery on the roof, at the heights in the surface model.
  box(STEEL, 6.6, 13.2, 13.5, 31, FLOOR, 184.4, ROOF); box(DARK, 15.6, 22.6, 5.5, 36, FLOOR, 180.9, ROOF); box(DARK, -3.6, 2.6, 1.8, 15.5, FLOOR, 181.6, ROOF); box(STEEL, -3.4, 5.2, 18.5, 31.5, FLOOR, 183.8, ROOF);
}

// ---------- The curved part ----------
const JOINT = 86.6, bottom = (t) => mix(37.8, 31.9, t), below = (p) => crest(p) - p[2];
const EASTW = wall(SE, NE, { keep: [([t, y]) => y - bottom(t), (_, p) => below(p)] }), SOUTHW = wall(EDGE, SE, { keep: [(_, p) => below(p)] }), NORTHW = wall(NE, NORTH, { keep: [(_, p) => below(p)] });
banded(EASTW, 31.9, 192.2); banded(SOUTHW, JOINT, 192.2); banded(NORTHW, 26.5, 157);
/** Where a curve meets the crest. */
const reach = (c) => { let lo = 100, hi = 200; for (let i = 0; i < 40; i++) { const y = (lo + hi) / 2; below(c(y)) > 0 ? (lo = y) : (hi = y); } return c(lo); };
{
  // The sloping top, bent a little where the walls are curved.
  const [a, b, c, d] = [EDGE, SE, NE, NORTH].map(reach), run = (w, n) => Array.from({ length: n }, (_, i) => reach((y) => w.at((i + 1) / (n + 1), y))), ring = [a, ...run(SOUTHW, 7), b, ...run(EASTW, 11), c, ...run(NORTHW, 6), d];
  flat("metal #7d878d", ring);
  const rim = ring.slice(0, ring.length); for (let i = 0; i + 1 < rim.length; i++) bar(WHITE, rim[i], rim[i + 1], 0.4);
  trim(SE, JOINT, b[2] - 0.2); trim(NE, 32, c[2] - 0.2); trim(EDGE, JOINT, a[2]); trim(NORTH, 27, d[2]); trim(SE, 37.8, JOINT);
  plain(STEEL, wall(shifted(EDGE, 1.4, 2.4), EDGE), JOINT, a[2]); plain(STEEL, wall(NORTH, shifted(NORTH, 0.4, -3)), 27, d[2]);
}
// Below the joint, the south side turns into glass and stands out over the pavement.
{
  const foot = ([t, y]) => y - mix(18.8, 13, t), w = wall(GROOVE, FOOT, { keep: [foot] });
  striped(w, 13, JOINT, { ends: 1 }); trim(GROOVE, 18.8, JOINT, 0.3); trim(FOOT, 13, JOINT, 0.3);
  bar(WHITE, GROOVE(JOINT), SE(JOINT), 0.3); bar(WHITE, GROOVE(18.8), FOOT(13), 0.3);
  plain(STEEL, wall(shifted(GROOVE, 1.2, 3), GROOVE), 18.8, JOINT); flat(WHITE, [GROOVE, EDGE, shifted(EDGE, 1.4, 2.4), shifted(GROOVE, 1.2, 3)].map((c) => c(JOINT).slice(0, 2)), JOINT + 0.05);
  flat(DARK, [[...GROOVE(18.8)], [...FOOT(13)], [30.7, 0.3, 13], [9, 0.3, 18.8]], 0, { down: true });
  // The glass between the south side and the white sail.
  const g = wall(FOOT, SE), n = 7;
  floors(30.9, JOINT, (k, lo, hi) => { const b = storey(k); g.piece(SPANDREL, 0, 1, lo, min(hi, b + 0.85)); g.piece(pick(GREEN), 0, 1, max(lo, b + 0.85), hi); for (let j = 0; j <= n; j++) g.piece(LINE, max(0, j / n - 0.006), min(1, j / n + 0.006), lo, hi, 0.05); for (const y of [b, b + 0.85]) g.piece(LINE, 0, 1, max(lo, y - 0.04), min(hi, y + 0.04), 0.05); });
  plain(WHITE, wall(FOOT, (y) => [30.6, 0.2, y]), 13, 30.9);
}
// The rooms behind the garden, set back under the sail.
{
  const a = [28, 8], b = [35.4, 36.8], w = wall(upright(...a), upright(...b), { keep: [([t, y]) => bottom(t) + 0.9 - y] }), n = 20;
  w.piece("glass #4a5f66", 0, 1, 30.9, 38.8); for (let j = 0; j <= n; j++) w.piece(LINE, max(0, j / n - 0.002), min(1, j / n + 0.002), 30.9, 38.8, 0.06);
  const [p, q] = [SE(37.8), NE(31.9)]; flat(WHITE, [p, q, [...b, 32.4], [...a, 38.4]], 0, { down: true });
}

// ---------- The base ----------
const B = { sw: [0, 0], se: [52.2, 0.1], ne: [56.8, 38.8], nw: [0, 38.6] }, GROUND = -1.5, rim = 27.6;
const keepBase = (l, r, f0, f1) => [under(l, r), ([t, y]) => y - mix(f0, f1, t)], up = (p) => upright(...p);
banded(wall(up(B.se), up(B.ne), { keep: keepBase(30.8, rim, 7.9, 5.2) }), 5.2, 30.8, { tones: GREEN });
banded(wall(up(B.sw), up(B.se), { keep: keepBase(28, 30.8, 5, 7.9) }), 5, 30.8, { tones: GREEN });
banded(wall(up(B.ne), up(B.nw), { keep: keepBase(rim, rim, 5.2, 5) }), 5, rim, { tones: GREEN });
banded(wall(up(B.nw), up(B.sw), { keep: keepBase(28, 28, 5, 5) }), 5, 28, { tones: GREEN });
{
  // The ground floor is glass, set back behind slanting columns.
  const r = [[1.4, 1.4], [50.6, 1.5], [55, 37.4], [1.4, 37.2]], out = [B.sw, B.se, B.ne, B.nw], f = [5, 7.9, 5.2, 5];
  r.forEach((a, i) => { const j = (i + 1) % 4, b = r[j], n = round(hypot(b[0] - a[0], b[1] - a[1]) / 2.4); side("glass #4a5a5c", a, b, GROUND, [f[i], f[j]]); for (let k = 0; k <= n; k++) { const q = [0, 1].map((z) => mix(a[z], b[z], k / n)); bar(DARK, [...q, GROUND], [...q, mix(f[i], f[j], k / n)], 0.12); } });
  flat(WHITE, out.map((p, i) => [...p, f[i]]), 0, { down: true });
  const strut = (a, b, t, lean) => { const q = (x) => [0, 1].map((z) => mix(a[z], b[z], x)); bar("metal #b4babd", [...q(t), GROUND], [...q(t + lean), 7], 0.75, 0.5); };
  for (const [t, l] of [[0.08, 0.16], [0.34, -0.12], [0.55, 0.14], [0.86, -0.13]]) strut([52, 0.6], [56.3, 38.2], t, l);
  for (const [t, l] of [[0.98, -0.1], [0.78, 0.09], [0.62, -0.08]]) strut([0.6, 0.5], [51.8, 0.6], t, l);
}
{
  // The garden over the pool terrace.
  const G = [[27, 0.4], [46.2, 0.4], [40, 38.2], [30, 38.4]], T = 26.7, H = 30.9;
  flat(LAWN, G, H); flat(DECK, [[27, 0.4], [32.5, 0.4], [31.5, 9], [37.4, 34], [38.6, 38.2], [30, 38.4]], H + 0.06);
  const edge = (d, y) => [[46.2 - d, 0.4, y], [40 - d, 38.2, y]], w = [[46.2, 0.4], [40, 38.2]];
  block(HEDGE, [[43.9, 0.5], [45.7, 0.5], [39.6, 38], [38.2, 38]], H, H + 0.75);
  side(DARK, ...w, H - 0.7, H + 0.35); side("glass #33434a", ...w, T, H - 0.7); for (let k = 0; k <= 16; k++) { const q = [0, 1].map((z) => mix(w[0][z], w[1][z], k / 16)); bar(DARK, [...q, T], [...q, H - 0.7], 0.12); }
  flat(DECK, [[46.2, 0.4], [51.9, 0.4], [56.5, 38.5], [40, 38.2]], T);
  flat(POOL, [[43.6, 25], [48.4, 26.2], [47.2, 35], [42.2, 34.4]], T + 0.12); block(HEDGE, [[50.6, 22], [53, 21.6], [54.6, 35], [51.6, 35]], T, T + 1.3);
  for (const [u, v, r, h] of [[49.4, 4.5, 1.7, 3.6], [49.2, 16.5, 1, 3.2], [52, 33, 1, 3.4]]) { bar("paint #5b4a38", [u, v, T], [u, v, T + h - r], 0.25); const ring = (k, y) => Array.from({ length: 8 }, (_, i) => p3([u + k * cos((i * PI) / 4), v + k * sin((i * PI) / 4), y])); s.skin(HEDGE, [ring(r * 0.5, T + h - r * 1.6), ring(r, T + h - r * 0.8), ring(r * 0.55, T + h)], { base: true }); }
  // The white walls rise a little above the terrace.
  const back = (a, b, y0, y1, d) => { side(WHITE, [b[0] + d[0], b[1] + d[1]], [a[0] + d[0], a[1] + d[1]], T, [y1, y0]); s.quad(WHITE, p3([...a, y0]), p3([...b, y1]), p3([b[0] + d[0], b[1] + d[1], y1]), p3([a[0] + d[0], a[1] + d[1], y0])); };
  back(B.se, B.ne, 30.8, rim, [-0.35, 0.05]); back([27, 0.05], B.se, 29.45, 30.8, [0, 0.35]); back(B.ne, [38, 38.7], rim, rim, [0, -0.35]);
}

const file = process.argv[2] ?? "zlota44.glb";
writeFileSync(file, glb(s));
let n = 0, high = 0; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) high = max(high, p[i]); }
console.log(`${file}: ${round(n)} triangles, ${high.toFixed(1)} m tall`);
