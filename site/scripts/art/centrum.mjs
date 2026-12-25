// Warszawa Centralna station and the sunken square at Centrum metro station, called Patelnia, drawn in code and put on the map.
// Outlines, columns, steps and lamps come from OpenStreetMap. Heights are measured from GUGiK's open surface model.
// Run with: node site/scripts/art/centrum.mjs [names]. The square is cut into the map's ground, so run it again after the ground changes.
import { readFileSync, writeFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { checkModel, outlinesOf } from "../../../packages/opencities/src/check.mjs";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { lightShape, packNear, sheetOf, soup } from "../../../packages/opencities/src/builder/detail.mjs";
import { surfaceOf } from "../../../packages/opencities/src/builder/glb.mjs";
import { addToScene, saveModel } from "../../../packages/opencities/src/builder/landmark.mjs";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { grow, masonry } from "./masonry.mjs";

const { PI, cos, sin, hypot, max, min, abs, sqrt } = Math;
const folder = new URL("../../../places/pl/warsaw/", import.meta.url).pathname, CENTER = [52.24, 21.011], KY = 111320, KX = KY * cos((CENTER[0] * PI) / 180);
const read = (f) => JSON.parse(readFileSync(f, "utf8")), hills = read(`${folder}scene.json`).hills, viewed = groundOf(hills), smooth = groundFrom(hills);
/** The ground as the viewer draws it, before anything is cut into it. Points are [east, north] in meters from the map's center. */
const ground = (x, y) => viewed(x, -y);
const spotted = ([x, y]) => [CENTER[0] + y / KY, CENTER[1] + x / KX].map((v) => Math.round(v * 1e7) / 1e7);

/** Strokes of the capital letters on the signs, on a grid 4 wide and 6 high. */
const LETTERS = {
  A: "00 26 40|12 32", C: "45 36 16 05 01 10 30 41", D: "00 06 26 45 41 20 00", E: "40 00 06 46|03 33", H: "00 06|40 46|03 43", L: "06 00 40", M: "00 06 23 46 40", N: "00 06 40 46", O: "10 01 05 16 36 45 41 30 10",
  P: "00 06 36 45 44 33 03", R: "00 06 36 45 44 33 03|23 40", S: "01 10 30 41 42 33 13 04 05 16 36 45", T: "20 26|06 46", U: "06 01 10 30 41 46", W: "06 10 24 30 46", Y: "06 23 46|23 20", Z: "06 46 00 40", Ż: "06 46 00 40|17 37",
};

/** A model on its own spot, drawn in meters from the map's center, with heights above the ground at the spot. */
function model(spot) {
  const at = spotted(spot).map((v) => Math.round(v * 1e6) / 1e6), x0 = (at[1] - CENTER[1]) * KX, y0 = (at[0] - CENTER[0]) * KY, foot = Math.round(10 * smooth([x0 * 2, y0 * 2])) / 10, k = masonry(), { s } = k;
  const m = {
    at, k, s, foot,
    low: (x, y) => ground(x, y) - foot,
    /** A block over an outline. */
    block(name, ring, y0, y1, { cap = true, base = false, top = name } = {}) { const r = turning(ring) < 0 ? [...ring].reverse() : ring; s.skin(name, [y0, y1].map((y) => r.map(([x, n]) => [x, y, -n])), { cap: false }); if (cap) k.lid(top, r, y1); if (base) k.lid(name, r, y0, true); },
    /** A flat piece with a height at every corner, drawn a little above itself. */
    sheet(name, piece, lift) { for (const t of ShapeUtils.triangulateShape(piece.map(([x, y]) => new Vector2(x, y)), [])) { const [a, b, c] = t.map((i) => piece[i]), left = (b[0] - a[0]) * (c[1] - a[1]) > (b[1] - a[1]) * (c[0] - a[0]); s.tri(name, ...(left ? [a, b, c] : [a, c, b]).map(([x, y, h]) => [x, h - foot + lift, -y])); } },
    /** A sign made of bars. `f(u, y)` is a point on the wall, u meters right of the middle. */
    sign(name, text, f, tall, thick) {
      const e = tall / 6, step = e * 5.4;
      [...text].forEach((c, i) => (LETTERS[c] ?? "").split("|").forEach((line) => { const p = line.split(" ").filter(Boolean).map(([a, b]) => f((i - text.length / 2) * step + a * e, b * e)); for (let j = 1; j < p.length; j++) s.bar(name, p[j - 1], p[j], thick); }));
    },
    soup() {
      const out = soup();
      for (const [name, list] of s.sets) {
        const [what, hex] = name.split(" "), kind = surfaceOf({ name: what }), color = parseInt(hex.slice(1), 16);
        for (let i = 0; i < list.length; i += 9) {
          const [a, b, c] = [0, 3, 6].map((j) => list.slice(i + j, i + j + 3)), u = b.map((v, j) => v - a[j]), w = c.map((v, j) => v - a[j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n);
          if (l < 1e-7) continue;
          for (const p of [a, b, c]) { out.position.push(p[0] - x0, p[1], p[2] + y0); out.normal.push(...n.map((v) => v / l)); out.uv.push(0, 0); out.color.push(color); }
          out.kind.push(kind); out.under.push(kind < 10 ? kind : 1); out.picture.push(0); out.flat.push(0);
        }
      }
      return out;
    },
  };
  return m;
}
const turning = (r) => r.reduce((n, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return n + x * b - a * y; }, 0);
const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---------------------------------------------------------------- the square below the street
// The scan has the square at 110.05 m and the street around it at 113.5 m. The map's ground is up to 4 m too low here and slopes, so the square keeps its depth and not its height above the sea.
const FLOOR = 34.1;
const RAMP = { left: [[-67.7, -1049], [-55, -1075.4]], right: [[-62.9, -1046.7], [-50.2, -1073.1]] };
const STEPS = { top: [[-65.5, -1092.7], [-63.4, -1098.5]], foot: [[-53.2, -1088.3], [-51.1, -1094.3]], count: 28 };
const NORTH = { top: [[-8.4, -1038.6], [-5, -1037.9]], foot: [[-6.6, -1047.1], [-3.1, -1046.6]], count: 21 };
const EAST = { top: [[-0.6, -1072.7], [3.9, -1072.1]], foot: [[0.8, -1080.3], [5.2, -1079.3]], count: 23 };
const SOUTH = { top: [[7.1, -1105.1], [1.6, -1104.6]], foot: [[8, -1095.8], [2.5, -1095.5]], count: 26 };
const BAR = [[-52.8, -1056.7], [-48.2, -1066.1], [-10.8, -1048.2], [-15.3, -1038.8]];
const EASTWALL = [[-5, -1037.9], [-3.1, -1046.6], [0.8, -1063.8], [-2, -1072.1], [0.2, -1080.7], [1.4, -1086.8], [2.5, -1092.9], [2.2, -1095.1]];
/** The low wall in front of the garden on the south side: east, north and how high it is above the square. */
const WAVE = [[0.1, -1094.9, 1.9], [-8.6, -1095.7, 1.65], [-14, -1096.9, 1.7], [-19.9, -1097.6, 1.9], [-24.4, -1097.2, 2.1], [-29.6, -1095.8, 2.3], [-37.3, -1093.6, 2.35], [-45.1, -1093, 2.3], [-51.1, -1094.3, 2.1]];
const LAWN = [[-0.4, -1101.5], [-8.6, -1101.8], [-14, -1102], [-19.9, -1102.2], [-24.4, -1102], [-29.6, -1101.8], [-37.3, -1101.2], [-45.1, -1100.8], [-54, -1100.6]];
const CORNER = [[-55, -1075.4, 1], [-51.8, -1081.9, 1], [-51, -1084.3, 1.1], [-51.2, -1086.2, 1.1], [-53.2, -1088.3, 1.1]];
const WEST = [[-68.3, -1049.3], [-68.3, -1070], [-68.3, -1092]];
const up = ([x, y]) => [x, y, ground(x, y)], down = ([x, y], h = 0) => [x, y, FLOOR + h];
const flight = ({ top: [a, b], foot: [c, d] }) => [[up(a), up(b), down(d)], [up(a), down(d), down(c)]];
function square() {
  const plaza = [...EASTWALL.slice(1), ...WAVE, STEPS.foot[0], ...CORNER.slice(0, 4).reverse(), RAMP.right[1], [-52.3, -1068.3], [-48, -1066.3], BAR[1], BAR[0], BAR[3], BAR[2], NORTH.foot[0]].map(([x, y]) => down([x, y]));
  // The strip of the square beside the lower end of the ramp belongs to the ramp.
  plaza.splice(plaza.findIndex((p) => p[0] === -52.3), 0, down([-50.21, -1073.05]));
  const ramp = flight({ top: [RAMP.left[0], RAMP.right[0]], foot: [RAMP.left[1], RAMP.right[1]] }), wave = WAVE.map(([x, y, h]) => down([x, y], h)), end = up(STEPS.top[1]);
  const bank = [...wave.slice(1).flatMap((b, i) => { const a = wave[i], c = up(LAWN[i]), d = up(LAWN[i + 1]); return [[a, b, d], [a, d, c]]; }), [wave.at(-1), end, up(LAWN.at(-1))]];
  const rim = CORNER.map(([x, y, h]) => down([x, y], h)), [n, w, s] = WEST.map(up), first = up(RAMP.left[0]), last = up(STEPS.top[0]);
  const garden = [[first, n, w], [first, w, rim[0]], [rim[0], w, rim[1]], [rim[1], w, s], [rim[1], s, rim[2]], [rim[2], s, rim[3]], [rim[3], s, rim[4]], [rim[4], s, last]];
  const edge = [...NORTH.top, ...EASTWALL.slice(1), WAVE[0], ...LAWN, STEPS.top[1], STEPS.top[0], WEST[2], WEST[0], RAMP.left[0], RAMP.right[0], [-52.3, -1068.3], [-48, -1066.3], BAR[1], BAR[0], BAR[3], BAR[2], NORTH.foot[0]].map(([x, y]) => [x, y]);
  return { edge, plaza, ramp, steps: flight(STEPS), north: flight(NORTH), bank, garden };
}
const SQUARE = square(), PITS = [
  { name: "Patelnia", edge: SQUARE.edge, floor: [SQUARE.plaza, ...SQUARE.ramp, ...SQUARE.steps, ...SQUARE.north, ...SQUARE.bank, ...SQUARE.garden] },
  ...[["Patelnia, stairs in the east", EAST], ["Patelnia, stairs in the south-east", SOUTH]].map(([name, f]) => ({ name, edge: [f.top[0], f.top[1], f.foot[1], f.foot[0]], floor: flight(f) })),
];

const PAVING = "stone #b3aa9d", PINK = "stone #b0918a", CONCRETE = "concrete #b4b2ac", MURAL = "paint #9c2f33", BLUE = "paint #2673a8", NAVY = "paint #1d3f6b", FRAME = "metal #1f6da3", PANE = "glass #8fb2c4", DARK = "glass #26323b", TAR = "concrete #57525a", WHITE = "paint #e9e8e4", IRON = "metal #2a2c2f", LAWNS = "plain #5f7a41";
function patelnia(light) {
  const m = model([-28, -1062]), { k, s } = m, F = FLOOR - m.foot, p = (x, y, h) => [x, h, -y];
  // Along the pavilion and away from its street side.
  const e = between(BAR[0], BAR[3], 1 / hypot(37.5, 17.9)).map((v, i) => v - BAR[0][i]), q = [e[1], -e[0]], P = (a, b) => [BAR[0][0] + e[0] * a + q[0] * b, BAR[0][1] + e[1] * a + q[1] * b], at = (a, b, h) => p(...P(a, b), F + h), rect = (a0, a1, b0, b1) => [P(a0, b0), P(a0, b1), P(a1, b1), P(a1, b0)];
  const long = 41.55, deep = 10.4, lift = light ? 0.1 : 0.03;
  m.sheet(PAVING, SQUARE.plaza, lift);
  for (const t of SQUARE.ramp) m.sheet(PINK, t, lift);
  for (const t of [...SQUARE.bank, ...SQUARE.garden]) m.sheet(LAWNS, t, lift);
  // Walls stand a hand in front of the cut ground, up to the street or the garden above.
  const wall = (name, [ax, ay], [bx, by], y0, y1, thick = 0.25) => {
    const a = [ax, ay], b = [bx, by];
    const l = hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * thick, (b[0] - a[0]) / l * thick], c = [a[0] + n[0], a[1] + n[1]], d = [b[0] + n[0], b[1] + n[1]], [u, v] = y0, [w, z] = y1;
    s.quad(name, p(...c, u), p(...c, w), p(...d, z), p(...d, v)); s.quad(name, p(...d, v), p(...d, z), p(...c, w), p(...c, u)); s.quad(name, p(...a, w), p(...b, z), p(...d, z), p(...c, w)); s.quad(name, p(...c, w), p(...d, z), p(...b, z), p(...a, w));
    for (const [g, h, i, j] of [[a, c, u, w], [b, d, v, z]]) { s.quad(name, p(...g, i), p(...h, i), p(...h, j), p(...g, j)); s.quad(name, p(...g, j), p(...h, j), p(...h, i), p(...g, i)); }
  };
  const railing = (a, b, y, z = y) => { if (light) return; const n = max(1, Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 0.16)), h = (t) => y + (z - y) * t; for (const r of [0.12, 1.08]) s.bar(IRON, p(...a, y + r), p(...b, z + r), 0.05); for (let i = 0; i <= n; i++) { const t = i / n; s.bar(IRON, p(...between(a, b, t), h(t)), p(...between(a, b, t), h(t) + 1.08), i % 12 ? 0.018 : 0.05); } };
  for (let i = 1; i < EASTWALL.length; i++) {
    const [a, b] = [EASTWALL[i - 1], EASTWALL[i]], [g, h] = [m.low(...a), m.low(...b)], portal = i > 5;
    // Walls are drawn from north to south, so their thickness goes toward the square.
    wall(portal ? WHITE : MURAL, b, a, i === 1 ? [F, g - 0.2] : [F, F], [h - 0.35, g - 0.35], 0.2);
    wall(CONCRETE, b, a, [h - 0.4, g - 0.4], [h + 0.3, g + 0.3], 0.35);
    railing(a, b, g + 0.3, h + 0.3);
  }
  for (let i = 1; i < WAVE.length; i++) { const [a, b] = [WAVE[i - 1], WAVE[i]]; wall(MURAL, b, a, [F, F], [F + b[2] + 0.1, F + a[2] + 0.1], 0.2); wall(CONCRETE, b, a, [F + b[2] + 0.08, F + a[2] + 0.08], [F + b[2] + 0.2, F + a[2] + 0.2], 0.28); }
  { const [a, b] = [WAVE.at(-1), STEPS.top[1]], y = m.low(...b); wall(CONCRETE, b, a, [y - 0.2, F], [y + 0.25, F + 2.2], 0.25); }
  for (let i = 1; i < CORNER.length; i++) { const [a, b] = [CORNER[i - 1], CORNER[i]]; wall(CONCRETE, b, a, [F, F], [F + b[2] + 0.12, F + a[2] + 0.12], -0.2); }
  { const [a, b] = [CORNER.at(-1), STEPS.top[0]], y = m.low(...b); wall(CONCRETE, b, a, [y - 0.2, F], [y + 0.2, F + 1.25], -0.2); }
  { const [a, b] = [RAMP.left[0], CORNER[0]], y = m.low(...a); wall(CONCRETE, b, a, [F, y - 0.3], [F + 1.15, y + 0.2], -0.2); }
  { const b = [-52.3, -1068.3], y = m.low(...RAMP.right[0]), z = m.low(...b); wall(CONCRETE, b, RAMP.right[0], [F, y - 0.3], [z + 0.2, y + 0.2]); railing(RAMP.right[0], b, y + 0.2, z + 0.2); }
  { const [a, b] = [[-52.3, -1068.3], [-48, -1066.3]]; wall(CONCRETE, a, b, [F, F], [m.low(...a) + 0.2, m.low(...b) + 0.2], -0.2); railing(a, b, m.low(...a) + 0.2, m.low(...b) + 0.2); }
  { const [a, b, c] = [BAR[2], NORTH.foot[0], NORTH.top[0]]; wall(CONCRETE, a, b, [F, F], [m.low(...a) + 0.2, m.low(...b) + 0.2], -0.2); wall(CONCRETE, b, c, [F, m.low(...c) - 0.3], [m.low(...b) + 0.2, m.low(...c) + 0.2], -0.2); railing(a, b, m.low(...a) + 0.2, m.low(...b) + 0.2); railing(b, c, m.low(...b) + 0.2, m.low(...c) + 0.2); }
  // Every flight of steps lies on its slope, so people who walk there stand on it.
  for (const f of [STEPS, NORTH, EAST, SOUTH]) {
    const n = light ? 1 : f.count, [a, b] = f.top.map((c) => p(...c, m.low(...c) + lift)), [c, d] = f.foot.map((c) => p(...c, F + lift)), GREY = "stone #a7a39b", mid = (u, v, t) => between(u, v, t);
    if (light) { for (const t of flight(f)) m.sheet(GREY, t, lift); }
    else for (let i = 0; i < n; i++) {
      const [u, v, w, z] = [mid(a, c, i / n), mid(b, d, i / n), mid(a, c, (i + 1) / n), mid(b, d, (i + 1) / n)], w1 = [w[0], u[1], w[2]], z1 = [z[0], v[1], z[2]];
      for (const l of [[u, v, z1, w1], [w1, z1, z, w]]) { s.quad(GREY, ...l); s.quad(GREY, ...[...l].reverse()); }
    }
    // Handrails on both sides.
    if (!light) for (const [x, y] of [[a, c], [b, d]]) { const inward = (r, o) => between(r, o, 0.05), [o1, o2] = x === a ? [b, d] : [a, c], g = inward(x, o1), h = inward(y, o2); s.bar(IRON, [g[0], g[1] + 0.95, g[2]], [h[0], h[1] + 0.95, h[2]], 0.05); for (let i = 0; i <= 5; i++) { const r = mid(g, h, i / 5); s.bar(IRON, r, [r[0], r[1] + 0.95, r[2]], 0.04); } }
  }
  // Walls and railings around the two stairs beside the avenue. A passage under the street begins at the foot of each.
  for (const f of [EAST, SOUTH]) {
    const [a, b] = f.top, [c, d] = f.foot, way = f === EAST ? 1 : -1;
    for (const [x, y, side] of [[a, c, -way], [b, d, way]]) { const [g, h] = [m.low(...x), m.low(...y)]; wall(CONCRETE, x, y, [g - 0.3, F], [g + 0.25, h + 0.25], -0.15 * side); railing(x, y, g + 0.25, h + 0.25); }
    const [g, h] = [m.low(...c), m.low(...d)], n = f === EAST ? [0.25, 0.97] : [0.05, -1], o = (r, k) => [r[0] + n[0] * k, r[1] + n[1] * k];
    wall(CONCRETE, c, d, [F, F], [g + 0.25, h + 0.25], (d[0] - c[0]) * n[1] - (d[1] - c[1]) * n[0] > 0 ? 0.12 : -0.12); railing(c, d, g + 0.25, h + 0.25);
    const [i, j] = [o(between(c, d, 0.1), 0.14), o(between(c, d, 0.9), 0.14)]; for (const l of [[p(...i, F), p(...j, F), p(...j, F + 2.5), p(...i, F + 2.5)]]) { s.quad("stone #1c1d1f", ...l); s.quad("stone #1c1d1f", ...[...l].reverse()); }
  }
  // The white front of the passage in the south-east corner, with two openings.
  {
    const [a, b] = [EASTWALL[5], EASTWALL[6]], l = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [t[1], -t[0]], f = (u, y, d) => p(a[0] + t[0] * u + n[0] * d, a[1] + t[1] * u + n[1] * d, F + y), pane = (name, u0, u1, y0, y1, d) => s.quad(name, f(u1, y0, d), f(u0, y0, d), f(u0, y1, d), f(u1, y1, d));
    pane("stone #17181a", 0.3, 2.8, 0.05, 2.45, 0.24); pane("stone #17181a", 3.3, 5.9, 0.05, 2.45, 0.24);
    if (!light) { for (const u of [0.6, 1.9, 3.5, 4.8]) { pane("metal #17191c", u, u + 1.1, 2.62, 3.05, 0.3); pane("lamp #d9b45c", u + 0.1, u + 1, 2.72, 2.76, 0.32); pane("lamp #d9b45c", u + 0.1, u + 0.8, 2.86, 2.9, 0.32); } }
  }
  // The glass lift beside it.
  { const r = [[0.1, -1095.2], [2.1, -1095.3], [2, -1097.3], [0, -1097.2]], y = m.low(1, -1096.2); m.block("glass #9db4bd", r, y, y + 2.7, { top: WHITE }); if (!light) for (const [x, n] of r) s.bar("metal #8c9296", p(x, n, y), p(x, n, y + 2.75), 0.12); }

  // The long pavilion under the edge of the street.
  const ROOF = 3.72, front = (a, h, d) => at(a, deep + d, h);
  const face = (name, a0, a1, h0, h1, d) => { s.quad(name, front(a0, h0, d), front(a1, h0, d), front(a1, h1, d), front(a0, h1, d)); };
  m.block("paint #d8d9d8", rect(0, long, 0, deep), F, F + ROOF, { top: TAR });
  for (const r of [rect(0, long, deep - 0.25, deep + 0.2), rect(0, long, -0.05, 0.2), rect(-0.05, 0.2, 0, deep), rect(long - 0.2, long + 0.05, 0, deep)]) m.block(CONCRETE, r, F + ROOF - 0.05, F + ROOF + 0.28);
  m.block(BLUE, rect(0, long, deep + 0.1, deep + 0.45), F + 3.05, F + ROOF + 0.32, { base: true });
  // Shops look out between the glass vaults and the passage in the middle.
  const VAULTS = [[0.55, 8.75], [33.2, 41.2]], MID = [16.7, 25.6];
  for (const [a0, a1] of [[8.9, 16.4], [26, 33]]) {
    if (light) { face(DARK, a0, a1, 0.3, 2.9, 0.05); continue; }
    const n = 5, w = (a1 - a0) / n;
    for (let i = 0; i < n; i++) { face(DARK, a0 + i * w + 0.08, a0 + (i + 1) * w - 0.08, 0.35, 2.35, 0.03); face(NAVY, a0 + i * w + 0.08, a0 + (i + 1) * w - 0.08, 2.45, 2.98, 0.04); }
    for (let i = 0; i <= n; i++) s.bar(FRAME, front(a0 + i * w, 0, 0.08), front(a0 + i * w, 3.05, 0.08), 0.14);
    for (const h of [0.3, 2.4]) s.bar(FRAME, front(a0, h, 0.08), front(a1, h, 0.08), 0.1);
  }
  // The passage in the middle: glass below, and a broad white board for signs that stands out above it.
  {
    const [a0, a1] = MID, b1 = deep + 14.7, body = rect(a0 + 0.5, a1 - 0.5, deep, b1 - 1.2), board = rect(a0 - 0.3, a1 + 0.3, deep + 0.4, b1 + 0.35);
    m.block(DARK, body, F, F + 2.8, { cap: false }); m.block(TAR, rect(a0, a1, deep - 0.2, b1), F + 2.75, F + ROOF, { base: true });
    m.block(WHITE, board, F + 2.7, F + 4.75, { cap: false });
    // The board seen from behind, over the roof.
    m.block("metal #9a9c9d", [...rect(a0 - 0.1, a1 + 0.1, deep + 0.4, b1 + 0.15)], F + ROOF - 0.1, F + 4.7, { cap: false });
    { const r = rect(a0 - 0.1, a1 + 0.1, deep + 0.4, b1 + 0.15).map(([x, y]) => p(x, y, 0)); for (let i = 0; i < 4; i++) { const [c, d] = [r[i], r[(i + 1) % 4]]; s.quad("metal #9a9c9d", [d[0], F + ROOF - 0.05, d[2]], [c[0], F + ROOF - 0.05, c[2]], [c[0], F + 4.72, c[2]], [d[0], F + 4.72, d[2]]); } }
    k.lid(WHITE, board, F + 4.72); m.block(TAR, rect(a0 + 0.1, a1 - 0.1, deep + 0.5, b1 - 0.05), F + ROOF, F + 4.76);
    if (!light) {
      const f = (u, y) => at((a0 + a1) / 2 + u, b1 + 0.4, 3.7 + y); m.sign("paint #b3262c", "PASAŻ HANDLOWY", f, 0.6, 0.09);
      for (let i = 0; i < 9; i++) { const a = a0 + 0.35 + i * 0.98; s.quad(i % 2 ? "paint #c9ccd2" : "paint #d7c9a6", at(a, b1 + 0.38, 2.9), at(a + 0.8, b1 + 0.38, 2.9), at(a + 0.8, b1 + 0.38, 3.4), at(a, b1 + 0.38, 3.4)); }
      for (let i = 0; i <= 6; i++) s.bar(FRAME, at(a0 + 0.5 + (i * (a1 - a0 - 1)) / 6, b1 - 1.15, 0), at(a0 + 0.5 + (i * (a1 - a0 - 1)) / 6, b1 - 1.15, 2.75), 0.12);
      for (const a of [a0 + 0.45, a1 - 0.45]) for (let i = 0; i <= 8; i++) s.bar(FRAME, at(a, deep + 0.4 + i * 1.6, 0), at(a, deep + 0.4 + i * 1.6, 2.75), 0.12);
      for (const a of [a0, a1 - 0.25]) m.block(WHITE, rect(a, a + 0.25, b1 - 0.4, b1 - 0.1), F, F + 2.75, { cap: false });
    }
  }
  // Two glass vaults over the ways down to the metro.
  for (const [a0, a1] of VAULTS) {
    const c = (a0 + a1) / 2, r = (a1 - a0) / 2, b0 = deep + 0.1, b1 = deep + 15.6, H = 4.72, n = light ? 8 : 24, arch = (t, b, k = 1) => at(c - r * k * cos(t), b, H * k * sin(t) ** 0.9), T = (i) => (i / n) * PI;
    for (let i = 0; i < n; i++) s.quad(PANE, arch(T(i), b1), arch(T(i + 1), b1), arch(T(i + 1), b0), arch(T(i), b0));
    for (let i = 0; i < n; i++) s.tri(DARK, at(c, b1 - 0.3, 0), arch(T(i + 1), b1 - 0.3, 0.98), arch(T(i), b1 - 0.3, 0.98));
    // Above the pavilion's roof the vault ends in a glass wall of its own.
    for (let i = 0; i < n; i++) s.tri(PANE, at(c, b0, 0), arch(T(i), b0), arch(T(i + 1), b0));
    s.quad(BLUE, at(a0 + 0.9, b1 + 0.02, 2.35), at(a1 - 0.9, b1 + 0.02, 2.35), at(a1 - 0.9, b1 + 0.02, 2.95), at(a0 + 0.9, b1 + 0.02, 2.95));
    if (light) continue;
    for (let j = 0; j <= 11; j++) { const b = b0 + ((b1 - b0) * j) / 11, w = j === 11 ? 0.26 : 0.12; for (let i = 0; i < 16; i++) s.bar(FRAME, arch((i / 16) * PI, b, 1.008), arch(((i + 1) / 16) * PI, b, 1.008), w); }
    for (let i = 0; i <= 10; i++) s.bar(FRAME, arch((i / 10) * PI, b0, 1.006), arch((i / 10) * PI, b1, 1.006), i % 10 ? 0.06 : 0.2);
    m.sign("lamp #eef4f8", "CENTRUM", (u, y) => at(c + u, b1 + 0.05, 2.5 + y), 0.3, 0.05);
    // The metro's round sign, and the posts of the doors.
    const disc = (R, name, d) => { for (let i = 0; i < 28; i++) { const [t, v] = [i, i + 1].map((j) => (j / 28) * 2 * PI); s.tri(name, at(c, b1 + d, 3.68), at(c + R * cos(t), b1 + d, 3.68 + R * sin(t)), at(c + R * cos(v), b1 + d, 3.68 + R * sin(v))); } };
    disc(0.55, "lamp #f0e6d2", 0.03); disc(0.48, "lamp #d9772e", 0.05); m.sign("lamp #ffffff", "M", (u, y) => at(c + u + 0.04, b1 + 0.08, 3.4 + y), 0.52, 0.09);
    for (const u of [-3, -1.5, 0, 1.5, 3]) s.bar(FRAME, at(c + u, b1 - 0.15, 0), at(c + u, b1 - 0.15, 2.35), 0.11);
    for (const [u, name] of [[-3.3, "paint #c8252b"], [3.2, "paint #e2b13a"]]) m.block(name, rect(c + u - 0.35, c + u + 0.35, b1 + 0.1, b1 + 0.6), F, F + 1.9);
  }
  // Two lifts up to the tram stops' level, a round skylight and a row of boards on the roof.
  for (const a of [10.4, 31.3]) {
    m.block("stone #c9b3a4", rect(a - 1.1, a + 1.1, 1.6, 4.9), F + ROOF, F + 7.45, { top: "metal #a9adb0" }); m.block("glass #7ba3bb", rect(a - 1.1, a + 1.1, -1.6, 1.6), F + 2.9, F + 6, { top: FRAME });
    if (!light) { for (const [x, y] of [...rect(a - 1.15, a + 1.15, 1.6, 4.95), ...rect(a - 1.15, a + 1.15, -1.65, 1.6)]) s.bar(FRAME, p(x, y, F + 3.2), p(x, y, F + 6.1), 0.13); const r = rect(a - 1.15, a + 1.15, 1.55, 4.95); r.forEach((c, i) => s.bar(FRAME, p(...c, F + 7.45), p(...r[(i + 1) % 4], F + 7.45), 0.16)); }
  }
  { const c = 21.6, r = 1.55, n = light ? 4 : 12, arch = (t, b, z = 1) => at(c - r * cos(t) * z, b, ROOF + 1.2 * sin(t) * z); for (let i = 0; i < n; i++) { const [t, v] = [i, i + 1].map((j) => (j / n) * PI); s.quad("glass #b7ccd6", arch(t, 10.1), arch(v, 10.1), arch(v, 1.6), arch(t, 1.6)); s.tri("glass #b7ccd6", at(c, 10.1, ROOF), arch(v, 10.1), arch(t, 10.1)); s.tri("glass #b7ccd6", at(c, 1.6, ROOF), arch(t, 1.6), arch(v, 1.6)); } if (!light) for (let j = 0; j <= 6; j++) for (let i = 0; i < 8; i++) s.bar(FRAME, arch((i / 8) * PI, 1.6 + j * 1.41, 1.01), arch(((i + 1) / 8) * PI, 1.6 + j * 1.41, 1.01), 0.06); }
  for (const [i, tint] of ["#cfd3d6", "#8fa3b5", "#d9d6cf"].entries()) { const a = 13.2 + i * 4.95; m.block(`paint ${tint}`, rect(a, a + 4.75, 0.35, 0.65), F + ROOF + 1.7, F + ROOF + 4.85, { base: true }); if (!light) for (const u of [0.6, 2.4, 4.2]) s.bar(IRON, at(a + u, 0.75, ROOF), at(a + u, 0.75, ROOF + 4.6), 0.1); }
  if (!light) for (const [a, b, w, d, h] of [[13.5, 3, 1.6, 1, 0.9], [15.6, 3.2, 1.2, 1, 0.8], [17.4, 3, 1.4, 1.1, 1], [25, 3, 1.6, 1, 0.9], [27, 3.1, 1.5, 1, 0.8], [29, 3.4, 1.2, 1.2, 1], [12.5, 5.5, 1, 1.4, 0.8]]) m.block("metal #a7abad", rect(a, a + w, b, b + d), F + ROOF, F + ROOF + h);

  // Round columns for posters, lamps with a white globe, and litter bins.
  for (const [x, y, z, name] of [[-39.2, -1092.2, F, WHITE], [-9.1, -1094.2, F, WHITE], [4.2, -1090.6, m.low(4.2, -1090.6), "paint #7a9a45"]]) { k.turned(CONCRETE, x, y, [[0.75, z], [0.75, z + 0.35]], light ? 8 : 20); k.turned(name, x, y, [[0.68, z + 0.35], [0.68, z + 3]], light ? 8 : 20); k.turned("metal #c9cbca", x, y, [[0.85, z + 3], [0.88, z + 3.2], [0.5, z + 3.55], [0.02, z + 3.7]], light ? 8 : 20); }
  if (light) return m;
  const on = (x, y) => { for (const [list, lifted] of [[[...SQUARE.garden, ...SQUARE.bank, ...SQUARE.ramp, ...SQUARE.steps], true]]) for (const t of list) { const [a, b, c] = t, d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (lifted && u >= 0 && v >= 0 && u + v <= 1) return a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v - m.foot; } return m.low(x, y); };
  for (const [x, y] of LAMPS) { const z = on(x, y) - 0.1; k.turned(IRON, x, y, [[0.09, z], [0.05, z + 0.5], [0.04, z + 3.3]], 8); k.turned("lamp #f6efdd", x, y, [[0.08, z + 3.3], [0.2, z + 3.42], [0.25, z + 3.6], [0.2, z + 3.78], [0.02, z + 3.86]], 12); }
  for (const [x, y] of [[-48.3, -1075], [-4.2, -1063.3], [-6.3, -1094.2], [-12.6, -1066.9], [-31.6, -1075.9], [-42.8, -1080.4], [-28.4, -1075], [-37, -1092], [-20, -1095.9]]) k.turned("concrete #8f8c85", x, y, [[0.27, F], [0.36, F + 0.8], [0.3, F + 0.8], [0.26, F + 0.6]], 12);
  return m;
}
const LAMPS = [[-66.9, -1052.4], [-67.9, -1057.7], [-62.9, -1061.2], [-60.5, -1066], [-58.6, -1070.2], [-56.6, -1074.3], [-54.7, -1078.5], [-52.7, -1082.7], [-52, -1086.4], [-55.9, -1089.8], [-60.5, -1091.4], [-60.9, -1048.8], [-58.4, -1054.4], [-56.3, -1058.9], [-54.2, -1063.1], [-61.4, -1098.9], [-56.6, -1097.4], [-35.7, -1095.8], [-31.2, -1097.2], [-26.3, -1098.8], [-21.7, -1099.5], [-16.3, -1099], [-11, -1097.8], [-6.4, -1097], [-1.6, -1096.5]];

/** Pines beside the square: east, north and height. */
const PINES = [[-47.5, -1097, 4.5], [-43, -1095.5, 4.5], [-39.5, -1098, 4.8], [-33.5, -1097.5, 4], [-18, -1099.5, 4], [-13.5, -1099, 4.2], [-10.5, -1099.5, 5], [-4.5, -1098.5, 4.5], [-64, -1070, 5], [-65.5, -1078, 4], [-66, -1055, 4.5]];

// ---------------------------------------------------------------- the station
const SKIN = "paint #8d929a", FRONT = "paint #bcbcb7", SOFFIT = "paint #c6c6c1", CLAD = "metal #565d62", GLAZED = "glass #56737f", SHOP = "glass #33434d", COLUMN = "concrete #b9b7b0", MULLION = "metal #3a4146";
function station(light) {
  const C = [-533.4, -1244.5], E = [0.94444, 0.3287], m = model(C), { k, s } = m;
  // `u` runs east along the hall, and `v` south across it.
  const at = (u, v, h) => [C[0] + E[0] * u + E[1] * v, h, -(C[1] + E[1] * u - E[0] * v)], rect = (u0, u1, v0, v1) => [[u0, v0], [u0, v1], [u1, v1], [u1, v0]].map(([u, v]) => { const [x, , z] = at(u, v, 0); return [x, -z]; });
  /** A flat piece that looks toward `out`, given as [along, across]. */
  const face = (name, [du, dv], a, b, c, d) => { const g = b.map((v, i) => v - a[i]), h = c.map((v, i) => v - a[i]), n = [g[1] * h[2] - g[2] * h[1], 0, g[0] * h[1] - g[1] * h[0]], o = [E[0] * du + E[1] * dv, -(E[1] * du - E[0] * dv)]; if (n[0] * o[0] + n[2] * o[1] > 0) s.quad(name, a, b, c, d); else s.quad(name, d, c, b, a); }, line = (list, v) => { v = abs(v); for (let i = 1; i < list.length; i++) if (v <= list[i][0]) { const [a, b] = [list[i - 1], list[i]]; return a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0]); } return list.at(-1)[1]; };
  // Measured: the roof is folded along the hall. It is highest over the middle and at the eaves, and lowest over the two rows of columns.
  const top = (v) => line([[0, 20.65], [21, 19.82], [43.2, 20.85]], v), end = (v) => line([[0, 68.6], [21, 70.1], [24.5, 69.5], [29, 68.6], [36, 67.3], [43.2, 66]], v);
  // Estimated from photos: the underside is a vault over the hall and rises outside like a wing.
  const under = (v) => { v = abs(v); return v < 21 ? 15.1 + 2.6 * (1 - (v / 21) ** 2.6) : 15.1 + 3.2 * ((v - 21) / 21.4) ** 0.72; };
  const EDGE = 42.4, cuts = light ? [-EDGE, -32, -21, -14, 0, 14, 21, 32, EDGE] : [...Array.from({ length: 13 }, (_, i) => -EDGE + (i * (EDGE - 21)) / 12), ...Array.from({ length: 20 }, (_, i) => -21 + ((i + 1) * 42) / 20), ...Array.from({ length: 12 }, (_, i) => 21 + ((i + 1) * (EDGE - 21)) / 12)], inner = (v) => end(v) - 2.2;
  const folds = [-43.2, -21, 0, 21, 43.2];
  const tops = light ? folds : [-43.2, -36, -29, -24.5, -21, -10.5, 0, 10.5, 21, 24.5, 29, 36, 43.2];
  for (let i = 1; i < tops.length; i++) { const [a, b] = [tops[i - 1], tops[i]]; s.quad(SKIN, at(-end(a), a, top(a)), at(-end(b), b, top(b)), at(end(b), b, top(b)), at(end(a), a, top(a))); }
  for (let i = 1; i < cuts.length; i++) {
    const [a, b] = [cuts[i - 1], cuts[i]];
    s.quad(SOFFIT, at(-inner(a), a, under(a)), at(inner(a), a, under(a)), at(inner(b), b, under(b)), at(-inner(b), b, under(b)));
    // The two ends lean out, from the edge of the vault up to the edge of the roof.
    for (const w of [1, -1]) { const q = [at(w * inner(a), a, under(a)), at(w * inner(b), b, under(b)), at(w * end(b), b, top(b)), at(w * end(a), a, top(a))]; face(FRONT, [w, 0], ...q); }
  }
  for (const w of [1, -1]) {
    const L = end(43.2), v = w * 43.2, z = w * EDGE, l = inner(EDGE);
    face(FRONT, [0, w], at(-L, v, 19.75), at(L, v, 19.75), at(L, v, 20.85), at(-L, v, 20.85)); face("stone #3d4043", [0, w], at(-L, w * 42.5, 19.35), at(L, w * 42.5, 19.35), at(L, w * 42.5, 19.85), at(-L, w * 42.5, 19.85));
    face("paint #dededa", [0, w], at(-l, z, 18.3), at(l, z, 18.3), at(l, z, 19.4), at(-l, z, 19.4)); { const q = [at(-L, v, 19.75), at(L, v, 19.75), at(L, w * 42.5, 19.8), at(-L, w * 42.5, 19.8)]; s.quad(FRONT, ...(w > 0 ? q.reverse() : q)); }
  }
  // Twenty-eight columns in two rows, wider at the top.
  for (const row of [-20.9, 21.1]) for (let i = 0; i < 14; i++) { const u = -65.5 + i * 10, sq = (r, h) => [[-r, -r], [-r, r], [r, r], [r, -r]].map(([a, b]) => at(u + a * 0.8, row + b, h)); s.skin(COLUMN, light ? [sq(0.6, -2.6), sq(0.6, 15.2)] : [sq(0.68, -2.6), sq(0.58, 9), sq(0.55, 12.4), sq(0.85, 14.4), sq(1.15, 15.3)], { cap: false }); }
  /** A wall of glass or panels along one side, from one end to the other. */
  const wall = (name, out, [u0, v0], [u1, v1], h0, h1) => { const f = (t, h) => at(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, h), n = typeof h1 === "function" ? (light ? 4 : 16) : 1; for (let i = 0; i < n; i++) face(name, out, f(i / n, h0), f((i + 1) / n, h0), f((i + 1) / n, n > 1 ? h1(v0 + ((v1 - v0) * (i + 1)) / n) : h1), f(i / n, n > 1 ? h1(v0 + ((v1 - v0) * i) / n) : h1)); };
  const bars = ([u0, v0], [u1, v1], h0, h1, step, rows, w = 0.12) => { if (light) return; const n = Math.round(hypot(u1 - u0, v1 - v0) / step), f = (t, h) => at(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, h), hi = (t) => (typeof h1 === "function" ? h1(v0 + (v1 - v0) * t) : h1); for (let i = 0; i <= n; i++) s.bar(MULLION, f(i / n, h0), f(i / n, hi(i / n)), w); for (const h of rows) { if (typeof h1 === "function") { const ok = Array.from({ length: 41 }, (_, i) => i / 40).filter((t) => h1(v0 + (v1 - v0) * t) >= h); if (ok.length > 1) s.bar(MULLION, f(ok[0], h), f(ok.at(-1), h), w); } else s.bar(MULLION, f(0, h), f(1, h), w); } };
  // The glass hall.
  for (const v of [-25.4, 25.6]) { const hall = under(25.4) - 0.02, out = Math.sign(v) * 0.08; wall(GLAZED, [0, Math.sign(v)], [-37.6, v], [33.4, v], 3.3, hall); wall(SHOP, [0, Math.sign(v)], [-37.6, v], [33.4, v], 0, 3.3); bars([-37.6, v + out], [33.4, v + out], 0, hall, 2.45, [3.3, 6.2, 9.1, 12, 14.4]); if (!light) for (let i = 0; i < 9; i++) { const u = -33 + i * 7.7; s.bar("metal #6b7378", at(u, v + out, 2.6), at(u + 3.2, v + out, 2.6), 0.35, 0.16); } }
  // Offices and shops in dark metal at both ends, over a glass ground floor.
  const boxes = [[-57.5, -37.5, -25.5, 25.9, [-53.2, -37.5, -25.4, 25.7], [-55, -45.9, -15.2, 16.5]], [33.3, 58.8, -29.5, 29.9, [33.3, 58, -24.5, 25], [44.3, 54.8, -15.9, 15.7]]];
  for (const [u0, u1, v0, v1, g, t] of boxes) {
    m.block(SHOP, rect(...g), -0.2, 3.3, { cap: false }); m.block(CLAD, rect(u0, u1, v0, v1), 3.3, 11.5, { base: true });
    const sides = [[[u0, v0], [u1, v0], [0, -1]], [[u1, v1], [u0, v1], [0, 1]], [[u1, v0], [u1, v1], [1, 0]], [[u0, v1], [u0, v0], [-1, 0]]].filter((_, i) => i < 2 || (u0 > 0 ? i === 2 : i === 3));
    for (const [a, b, n] of sides) {
      const o = (p, d) => [p[0] + n[0] * d, p[1] + n[1] * d], l = hypot(b[0] - a[0], b[1] - a[1]), count = Math.round(l / 6.6), f = (t) => between(a, b, t);
      for (let i = 0; i < count; i++) {
        const c = f((i + 0.08) / count), d = f((i + 0.92) / count);
        wall("glass #7895a5", n, o(c, 0.05), o(d, 0.05), 5.5, 8.4);
        bars(o(c, 0.1), o(d, 0.1), 5.5, 8.4, 1.4, [5.5, 7.4, 8.4], 0.1);
      }
      if (!light) { for (let h = 3.6; h < 11.4; h += 0.6) if (h < 5.4 || h > 8.5) { const [c, d] = [o(a, 0.03), o(b, 0.03)]; s.bar("metal #4b5156", at(...c, h), at(...d, h), 0.05); } s.bar("metal #70777b", at(...o(a, 0.05), 11.5), at(...o(b, 0.05), 11.5), 0.22); s.bar("metal #70777b", at(...o(a, 0.05), 3.35), at(...o(b, 0.05), 3.35), 0.2); }
    }
    // Glass below, between thin posts.
    if (!light) { const [a0, a1, b0, b1] = g, e = u0 > 0 ? a1 + 0.06 : a0 - 0.06; bars([e, b0], [e, b1], -0.2, 3.3, 2.2, [2.5]); for (const v of [b0 - 0.06, b1 + 0.06]) bars([a0, v], [a1, v], -0.2, 3.3, 2.4, [2.5]); for (const v of [-24, -12, 0, 12, 24]) { const [x, , z] = at(u0 > 0 ? u1 - 0.4 : u0 + 0.4, v, 0); k.square(COLUMN, x, -z, [[0.25, -2.6], [0.25, 3.3]], 19.2); } }
    // Dark glass fills the vault above the offices.
    const glassAt = u0 > 0 ? t[1] : t[0], out = u0 > 0 ? 0.08 : -0.08;
    wall(GLAZED, [out, 0], [glassAt, -21], [glassAt, 21], 11.4, (v) => under(v) + 0.02); bars([glassAt + out, -20.4], [glassAt + out, 20.4], 11.4, under, 2.4, [14.2], 0.14);
    for (const v of [-21, 21]) wall(GLAZED, [0, v], [u0, v], [u1, v], 11.4, 15.1);
  }
  // The name stands on the offices at both ends, and is lit at night.
  if (!light) for (const w of [1, -1]) { const u = w > 0 ? 58.6 : -57.3; m.sign("lamp #ffffff", "WARSZAWA CENTRALNA", (a, h) => at(u, -w * a, 11.95 + h), 1.75, 0.3); for (const h of [12.1, 13.5]) s.bar(MULLION, at(u - w * 0.25, -14.5, h), at(u - w * 0.25, 14.5, h), 0.07); }
  else for (const w of [1, -1]) { const u = w > 0 ? 58.6 : -57.3; face("lamp #c9ced1", [w, 0], at(u, -13.5, 12.2), at(u, 13.5, 12.2), at(u, 13.5, 13.4), at(u, -13.5, 13.4)); }
  // The stone the station stands on reaches down to the ground, which slopes on this map.
  m.block("stone #8d8981", rect(-57.6, 58.9, -29.6, 30), -2.6, 0.02);
  if (light) return m;
  // Seams on the roof, ribs under the wings, bolts and floodlights over the outer columns.
  for (let i = 0; i <= 44; i++) { const u = -66 + i * 3; for (let j = 1; j < folds.length; j++) { const e = (v) => max(-end(v) + 0.1, min(end(v) - 0.1, u)); s.bar("paint #7d828a", at(e(folds[j - 1]), folds[j - 1], top(folds[j - 1]) + 0.03), at(e(folds[j]), folds[j], top(folds[j]) + 0.03), 0.09, 0.12); } }
  for (const v of [-32, -10.5, 10.5, 32]) s.bar("paint #7d828a", at(-end(v) + 0.1, v, top(v) + 0.02), at(end(v) - 0.1, v, top(v) + 0.02), 0.09, 0.1);
  for (let i = 0; i <= 26; i++) for (const w of [1, -1]) for (let j = 0; j < 6; j++) { const [a, b] = [j, j + 1].map((q) => w * (25.8 + (q * 16.4) / 6)), u = -65 + i * 5, e = (v) => max(-inner(v), min(inner(v), u)); s.bar("paint #adada8", at(e(a), a, under(a) - 0.05), at(e(b), b, under(b) - 0.05), 0.16, 0.2); }
  for (const w of [1, -1]) for (const v of [-21, 21]) for (let i = 0; i < 5; i++) for (const d of [-0.45, 0.45]) { const t = 0.12 + i * 0.17, h = under(v) + (top(v) - under(v)) * t, u = inner(v) + (end(v) - inner(v)) * t + 0.06, r = 0.15; s.quad("lamp #fff3dc", ...[[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => at(w * (u + (b * 2.2) / 4.7), v + d - w * a, h + b))); }
  return m;
}

// ---------------------------------------------------------------- on the map
const COLORS = "Colors and small details are estimated from openly licensed photos on Wikimedia Commons.", SELF = "https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/centrum.mjs";
const ALL = {
  "metro-centrum-patelnia": { make: patelnia, name: "Metro Centrum", building: "w159298023", notes: `The sunken square called Patelnia, with the pavilion of Centrum metro station. Outlines, steps and litter bins are from OpenStreetMap. Heights are measured from the GUGiK surface model, where the square lies 3.5 m below the street. The map's ground is rough here, so the depth is right on average and not at every wall. The murals change often, so the walls are one plain color, and shop signs and posters are left out. The passages under the street are closed. ${COLORS}` },
  "warszawa-centralna": { make: station, name: "Warszawa Centralna", building: "w367491792", notes: `Outline, columns, glass hall and offices are from OpenStreetMap. The folds of the roof and its height are measured from the GUGiK surface model. The underside of the roof is estimated from photos. Shop signs are left out, and the inside and the platforms aren't shown. ${COLORS}` },
};
const chosen = process.argv.slice(2), json = (f) => read(`${folder}${f}`);
if (!chosen.length || chosen.includes("metro-centrum-patelnia")) {
  const low = hills.low, high = ([x, y, h]) => [...spotted([x, y]), Math.round((h + low) * 100) / 100];
  const pits = PITS.map(({ name, edge, floor }) => ({ name, edge: edge.map(spotted), floor: floor.map((f) => f.map(high)) }));
  // Written into the text as it is, one piece of floor to a line, so nothing else in the file changes.
  const lines = `  "pits": [\n${pits.map((p) => `    {\n      "name": ${JSON.stringify(p.name)},\n      "edge": ${JSON.stringify(p.edge)},\n      "floor": [\n${p.floor.map((f) => `        ${JSON.stringify(f)}`).join(",\n")}\n      ]\n    }`).join(",\n")}\n  ],\n`;
  const text = readFileSync(`${folder}place.json`, "utf8").replace(/ {2}"pits": \[\n[^]*?\n {2}\],\n/, "");
  writeFileSync(`${folder}place.json`, text.replace('  "sources": [', () => `${lines}  "sources": [`));
  console.log(`Pits: ${pits.reduce((n, p) => n + p.edge.length, 0)} corners, the square is ${(ground(-40, -1052) - FLOOR).toFixed(1)} to ${(ground(1.4, -1086.8) - FLOOR).toFixed(1)} m deep`);
}
for (const [id, o] of Object.entries(ALL)) {
  if (chosen.length && !chosen.includes(id)) continue;
  const m = o.make(false), full = m.soup(), { corners, faces } = await lightShape(o.make(true).soup()), scene = json("scene.json"), place = json("place.json"), outlines = outlinesOf(scene);
  if (!outlines.has(o.building)) outlines.set(o.building, []);
  const made = { id, name: o.name, building: o.building, by: "pablo-mano", at: m.at, source: SELF, license: "ODbL-1.0", near: true, replaces: [], notes: o.notes, corners, faces };
  const bad = checkModel(made, `${id}.json`, { center: place.center, reach: scene.reach, outlines });
  if (bad.length) throw new Error(bad.join("\n"));
  const near = await packNear(full, await sheetOf([]));
  writeFileSync(`${folder}near/${id}.bin`, near.full); writeFileSync(`${folder}near/${id}-small.bin`, near.small);
  saveModel(folder, made);
  writeFileSync(`${folder}scene.json`, JSON.stringify(addToScene(scene, made, place.center)));
  console.log(`${o.name}: ${full.kind.length} triangles drawn, ${near.faces} kept, ${Math.round(near.full.length / 1024)} KB, on a phone ${near.smallFaces} and ${Math.round(near.small.length / 1024)} KB, from far away ${faces.reduce((n, f) => n + (f.length - 2) / 3, 0)}`);
}
// The pines on the garden's slope south of the square, read from the surface model and the aerial photo of 2025. Every tree stands on the ground with the square cut into it.
if (!chosen.length || chosen.includes("trees")) {
  const file = `${folder}trees.bin`, b = readFileSync(file), list = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), kept = [], inside = ([x, y]) => PITS.some(({ edge }) => edge.reduce((is, [ax, ay], i) => { const [bx, by] = edge[(i + 1) % edge.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !is : is; }, false));
  for (let i = 0; i < list.length; i += 3) if (!inside([list[i] / 2, list[i + 1] / 2])) kept.push(list[i], list[i + 1], list[i + 2]);
  const pines = PINES.flatMap(([x, y, h]) => [Math.round(x * 2), Math.round(y * 2), Math.round(h * 10)]);
  writeFileSync(file, Buffer.from(Int16Array.from([...pines, ...kept]).buffer));
  console.log(`Trees: ${pines.length / 3} beside the square, ${(list.length - kept.length) / 3} taken away, ${kept.length / 3} elsewhere`);
}
