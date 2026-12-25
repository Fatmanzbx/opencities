// Piłsudski Square, the Tomb of the Unknown Soldier and the Saxon Garden in Warsaw, drawn in code and put on the map.
// Outlines come from OpenStreetMap (saski.json). Heights of the marquees, the mound and the trees are measured from GUGiK's open surface model, and the two digs are GUGiK's open aerial photo of 27 April 2025.
// Run with: node site/scripts/art/saski.mjs [names]. Paving follows the map's ground, so run it again after the ground changes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { ShapeUtils, Vector2 } from "three";
import { checkModel, outlinesOf } from "../../../packages/opencities/src/check.mjs";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { lightShape, packNear, sheetOf, soup } from "../../../packages/opencities/src/builder/detail.mjs";
import { surfaceOf } from "../../../packages/opencities/src/builder/glb.mjs";
import { addToScene, saveModel } from "../../../packages/opencities/src/builder/landmark.mjs";
import { grow, masonry, sides } from "./masonry.mjs";
import { ball, egg, join, mesh, rod } from "./sculpt.mjs";
import { round } from "./tools.mjs";

const { PI, cos, sin, hypot, max, min, floor, atan2 } = Math;
const root = new URL("../../../", import.meta.url), folder = new URL("places/pl/warsaw/", root).pathname, CENTER = [52.24, 21.011], KY = 111320, KX = KY * cos((CENTER[0] * PI) / 180);
const read = (f) => JSON.parse(readFileSync(f, "utf8")), D = read(new URL("saski.json", import.meta.url)), hills = read(`${folder}scene.json`).hills;
const pairs = (r) => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]);
const middle = (r) => [0, 1].map((k) => r.reduce((n, p) => n + p[k], 0) / r.length);
const spotted = ([x, y]) => [CENTER[0] + y / KY, CENTER[1] + x / KX].map((v) => Math.round(v * 1e6) / 1e6);
let seed = 11;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// The ground as the viewer draws it: two triangles in every cell.
const { half, across } = hills, up = new Float32Array(hills.steps.length), cell = (2 * half) / (across - 1);
hills.steps.reduce((s, v, i) => { up[i] = (s + v) / 10; return s + v; }, 0);
const smooth = groundFrom(hills);
function ground(x, y) {
  const c = (x + half) / cell, r = (half - y) / cell, i = floor(c), j = floor(r), u = c - i, v = r - j, k = j * across + i, [a, b, d, e] = [up[k], up[k + 1], up[k + across], up[k + across + 1]];
  return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
}

/** A model on its own spot, given in meters from the map's center. Everything is drawn in those same meters, with heights above the ground at the spot. */
function model(spot) {
  const at = spotted(spot), [x0, y0] = [(at[1] - CENTER[1]) * KX, (at[0] - CENTER[0]) * KY], foot = Math.round(10 * smooth([x0 * 2, y0 * 2])) / 10, k = masonry(), pictured = [], bodies = [];
  const m = {
    at, k, s: k.s, foot, pictured, bodies,
    /** How high the ground is at a point, counted from the model's own zero. */
    low: (x, y) => ground(x, y) - foot,
    /** A flat shape laid over the ground, cut where the ground bends. `uv` turns a point into a spot on a picture. */
    drape(name, ring, lift, uv, hole = []) {
      lift *= FLAT;
      const flat = ring.map((p) => new Vector2(...p));
      // A picture that repeats is cut a hair inside the edge of every copy. Copies that touch would be joined when the shape is simplified, and the picture would smear.
      const tiles = (piece) => { if (!uv) return [piece]; const q = piece.map(uv), out = [], [a, b] = [0, 1].map((j) => [floor(min(...q.map((p) => p[j])) + 1e-6), floor(max(...q.map((p) => p[j])) - 1e-6)]); for (let i = a[0]; i <= a[1]; i++) for (let j = b[0]; j <= b[1]; j++) { let r = piece; for (const f of [(p) => uv(p)[0] - i - GAP, (p) => i + 1 - GAP - uv(p)[0], (p) => uv(p)[1] - j - GAP, (p) => j + 1 - GAP - uv(p)[1]]) if (r.length) r = cut(r, f); if (r.length > 2) out.push(r); } return out; };
      for (const t of ShapeUtils.triangulateShape(flat, [])) for (const piece of cells(t.map((i) => ring[i])).flatMap((p) => less(p, hole)).flatMap(tiles)) for (let i = 1; i + 1 < piece.length; i++) {
        let three = [piece[0], piece[i], piece[i + 1]];
        const [a, b, c] = three, turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.abs(turn) < 1e-4) continue;
        if (turn < 0) three = [a, c, b];
        const p = three.map(([x, y]) => [x, m.low(x, y) + lift, -y]);
        if (uv) pictured.push({ picture: name, p, uv: three.map(uv) }); else k.s.tri(name, ...p);
      }
    },
    /** A line on the ground with a width, such as a kerb or a band of darker stone. */
    strip(name, a, b, wide, lift) { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [((b[1] - a[1]) / l) * wide / 2, (-(b[0] - a[0]) / l) * wide / 2]; m.drape(name, [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], lift); },
    /** A block over an outline. */
    block(name, ring, y0, y1, { cap = true, base = false, top = name } = {}) { const r = turning(ring) < 0 ? [...ring].reverse() : ring; k.s.skin(name, [y0, y1].map((y) => r.map(([x, n]) => [x, y, -n])), { cap: false }); if (cap) k.lid(top, r, y1); if (base) k.lid(name, r, y0, true); },
    /** A statue made by `figure`, on its own spot, looking toward `facing` (counterclockwise from east). */
    body(name, part, [x, n], y, facing, size = 1) { bodies.push({ name, part, x, n, y, c: cos(facing), d: sin(facing), size }); },
    soup() {
      const out = soup(), push = (three, normals, uv, color, kind, picture = 0, flat = 0) => { three.forEach((p, i) => { out.position.push(p[0] - x0, p[1], p[2] + y0); out.normal.push(...normals[i]); out.uv.push(...(uv ? uv[i] : [0, 0])); out.color.push(color); }); out.kind.push(kind); out.under.push(kind < 10 ? kind : 1); out.picture.push(picture); out.flat.push(flat); };
      const own = ([a, b, c]) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n) || 1; return n.map((v) => v / l); };
      for (const [name, list] of k.s.sets) { const [what, hex] = name.split(" "), kind = surfaceOf({ name: what }), color = parseInt(hex.slice(1), 16); for (let i = 0; i < list.length; i += 9) { const three = [0, 3, 6].map((j) => list.slice(i + j, i + j + 3)), n = own(three); if (Number.isFinite(n[0]) && hypot(...n) > 0.5) push(three, [n, n, n], null, color, kind); } }
      for (const { picture, p, uv } of pictured) { const n = own(p); push(p, [n, n, n], uv, 0xffffff, 11, picture.index, picture.mean); }
      for (const { name, part, x, n, y, c, d, size } of bodies) { const [what, hex] = name.split(" "), kind = surfaceOf({ name: what }), color = parseInt(hex.slice(1), 16), turn = ([a, b, e]) => [a * c + e * d, b, e * c - a * d]; for (let i = 0; i < part.index.length; i += 3) { const at = part.index.slice(i, i + 3), q = (l) => at.map((j) => l.slice(j * 3, j * 3 + 3)); push(q(part.position).map((v) => { const w = turn(v); return [x + w[0] * size, y + w[1] * size, -n + w[2] * size]; }), q(part.normal).map(turn), null, color, kind); } }
      return out;
    },
  };
  return m;
}
const turning = (r) => r.reduce((n, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return n + x * b - a * y; }, 0);
const GAP = 0.0007;
// Layers on the ground lie this close, so that nobody who walks there sinks in to the ankles.
const FLAT = 0.5;
/** The part of a flat shape where `f` is above zero. */
const cut = (ring, f) => { const out = []; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], a = f(p), b = f(q); if (a >= 0) out.push(p); if (a >= 0 !== b >= 0) out.push(p.map((v, k) => v + ((q[k] - v) * a) / (a - b))); }); return out; };
/** Cuts one triangle along the ground's own cells, so what lies on the ground bends where it does. */
/** What is left of a flat shape after taking away an outline, given as triangles that turn left. */
const less = (piece, hole) => hole.reduce((left, t) => left.flatMap((p) => {
  const out = []; let rest = p;
  for (let i = 0; i < 3 && rest.length > 2; i++) { const [a, b] = [t[i], t[(i + 1) % 3]], f = (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), off = cut(rest, (q) => -f(q)); if (off.length > 2) out.push(off); rest = cut(rest, f); }
  return rest.length > 2 ? out : [p];
}), [piece]);
const triangles = (ring) => ShapeUtils.triangulateShape(ring.map((p) => new Vector2(...p)), []).map((t) => { const [a, b, c] = t.map((i) => ring[i]); return (b[0] - a[0]) * (c[1] - a[1]) > (b[1] - a[1]) * (c[0] - a[0]) ? [a, b, c] : [a, c, b]; });
function cells(three) {
  const c = three.map(([x]) => (x + half) / cell), r = three.map(([, y]) => (half - y) / cell), out = [];
  for (let i = floor(min(...c)); i <= floor(max(...c)); i++) for (let j = floor(min(...r)); j <= floor(max(...r)); j++) {
    let ring = three;
    for (const f of [([x]) => (x + half) / cell - i, ([x]) => i + 1 - (x + half) / cell, ([, y]) => (half - y) / cell - j, ([, y]) => j + 1 - (half - y) / cell]) if (ring.length) ring = cut(ring, f);
    if (ring.length < 3) continue;
    const across1 = ([x, y]) => (x + half) / cell - i + (half - y) / cell - j - 1;
    for (const f of [across1, (p) => -across1(p)]) { const piece = cut(ring, f); if (piece.length > 2) out.push(piece); }
  }
  return out;
}

/** Someone standing in long robes or a coat, 1.9 m tall, looking east. */
function figure(kind) {
  const coat = kind === "coat", way = kind === 1 ? -1 : 1;
  const f = (x, y, z) => {
    const fold = 0.018 * sin(atan2(z, x) * 9 + y * 2.2) * min(1, max(0, (1.25 - y) * 2));
    let d = egg(x + 0.02 * sin(y * 3), y - 0.5, z - way * 0.05 * (1 - y), coat ? 0.24 : 0.27, 0.86, coat ? 0.27 : 0.31) + fold;
    d = join(d, egg(x, y - 1.24, z, 0.17, 0.34, 0.23), 0.14);
    d = join(d, rod(x, y, z, [0, 1.5, 0], [0.02, 1.64, 0], 0.07), 0.05);
    d = join(d, egg(x - 0.03, y - 1.76, z, 0.11, 0.145, 0.095), 0.03);
    if (coat) d = join(d, egg(x - 0.05, y - 1.86, z, 0.15, 0.045, 0.13), 0.02);
    // One arm hangs or rests on the hip, and the other holds something in front.
    d = join(d, rod(x, y, z, [0, 1.42, 0.2 * way], [coat ? 0 : -0.06, 1.12, 0.33 * way], 0.075, 0.06), 0.05);
    d = join(d, rod(x, y, z, [coat ? 0 : -0.06, 1.12, 0.33 * way], [0.1, coat ? 0.86 : 0.98, 0.24 * way], 0.06, 0.05), 0.04);
    d = join(d, rod(x, y, z, [0, 1.42, -0.2 * way], [0.06, 1.14, -0.3 * way], 0.075, 0.06), 0.05);
    d = join(d, rod(x, y, z, [0.06, 1.14, -0.3 * way], coat ? [0.02, 0.86, -0.28 * way] : [0.26, kind === 2 ? 1.5 : 1.26, -0.16 * way], 0.06, 0.05), 0.04);
    if (!coat) d = join(d, ball(x - 0.27, y - (kind === 2 ? 1.56 : 1.3), z + 0.14 * way, 0.085), 0.04);
    return max(d, -y);
  };
  return mesh(f, [-0.5, -0.06, -0.55, 0.5, 2, 0.55], 0.055);
}
const SAND = "stone #b9ab8e", OLD = "stone #a69c88", PLASTER = "stone #e4e1d9", GREY = "stone #a09789", BASE = "stone #8f8d88", DARK = "stone #2b2c2e", IRON = "metal #202224", GRANITE = "stone #bab7b0";
const GRASS = "plain #6f8449", PATH = "stone #b7ae9f", GRAVEL = "stone #c9bfa8", HEDGE = "plain #5d2338";

// ---------------------------------------------------------------- the tomb
function tomb() {
  const by = Object.fromEntries(D.tomb.map((p) => [p[0], pairs(p[1])])), roof = by[598519574], m = model(middle(roof)), { k } = m, c = middle(roof);
  // The long sides run almost north. `u` goes north along them and `v` toward the park.
  let long = [0, 0];
  roof.forEach((a, i) => { const b = roof[(i + 1) % roof.length], d = [b[0] - a[0], b[1] - a[1]]; if (hypot(...d) > hypot(...long)) long = d; });
  if (long[1] < 0) long = long.map((v) => -v);
  const L = hypot(...long), e = long.map((v) => v / L), into = ([x, y]) => [(x - c[0]) * e[0] + (y - c[1]) * e[1], -(x - c[0]) * e[1] + (y - c[1]) * e[0]], from = (u, v) => [c[0] + u * e[0] - v * e[1], c[1] + u * e[1] + v * e[0]];
  const own = (id) => { const q = by[id].map(into); return [min(...q.map((p) => p[0])), max(...q.map((p) => p[0])), min(...q.map((p) => p[1])), max(...q.map((p) => p[1]))]; };
  const rect = ([u0, u1, v0, v1], out = 0) => [from(u0 - out, v0 - out), from(u1 + out, v0 - out), from(u1 + out, v1 + out), from(u0 - out, v1 + out)];
  const piers = D.tomb.filter((p) => p[2] === 0.45 && p[3] === 2.87).map((p) => own(p[0])), outer = [min(...piers.map((p) => p[0])), max(...piers.map((p) => p[1])), min(...piers.map((p) => p[2])), max(...piers.map((p) => p[3]))];
  for (const p of piers) {
    m.block(BASE, rect(p, 0.05), -0.5, 0.45); m.block("ashlar #a89f90", rect(p), 0.45, 2.66, { cap: false });
    k.ledge(GREY, rect(p), [[0, 2.62], [0.04, 2.66], [0.1, 2.76], [0.1, 2.85], [0, 2.87]]); k.lid(GREY, rect(p), 2.87);
  }
  // Walls stand on the piers, with an arch from one to the next, in all four sides.
  const plan = rect(outer), thick = piers[0][3] - piers[0][2], TOP = 4.42;
  sides(plan).forEach((f) => {
    const deep = thick * 0.98, along = piers.map((p) => { const q = rect(p).map(([x, y]) => [(x - f.mid[0]) * -f.out[1] + (y - f.mid[1]) * f.out[0], (x - f.mid[0]) * f.out[0] + (y - f.mid[1]) * f.out[1]]); return [min(...q.map((a) => a[0])), max(...q.map((a) => a[0])), max(...q.map((a) => a[1]))]; }).filter((q) => q[2] > -0.6).sort((a, b) => a[0] - b[0]);
    const edge = (u) => { for (let i = 0; i + 1 < along.length; i++) { const a = along[i][1], b = along[i + 1][0]; if (u > a && u < b) { const r = (b - a) / 2, t = (u - (a + b) / 2) / r; return 2.87 + min(r, 1.32) * Math.sqrt(max(0, 1 - t * t)); } } return 2.87; };
    const cuts = [-f.long / 2, f.long / 2];
    for (let i = 0; i + 1 < along.length; i++) for (let j = 0; j <= 20; j++) { const a = along[i][1], b = along[i + 1][0]; cuts.push((a + b) / 2 - ((b - a) / 2) * cos((j / 20) * PI)); }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]]; if (b - a < 1e-4) continue;
      const mid = (a + b) / 2, open = edge(mid) > 2.8701, ya = open ? edge(a) : 2.87, yb = open ? edge(b) : 2.87, q = (m0, d, r0, r1, turn) => { const p = [f.at(a, ya + r0, d), f.at(b, yb + r0, d), f.at(b, r1 ?? yb + 0.3, d), f.at(a, r1 ?? ya + 0.3, d)]; k.s.quad(m0, ...(turn ? p.reverse() : p)); };
      q(PLASTER, 0, 0, TOP, false); q(PLASTER, -deep, 0, TOP, true);
      if (!open) continue;
      k.s.quad(PLASTER, f.at(a, ya, 0), f.at(a, ya, -deep), f.at(b, yb, -deep), f.at(b, yb, 0));
      // The ring of darker stone around each arch.
      const a0 = along.findLast((p) => p[1] <= mid)[1], b0 = along.find((p) => p[0] >= mid)[0], cx = (a0 + b0) / 2, r = (b0 - a0) / 2, h = min(r, 1.32), ring = (u, w) => { const t = Math.acos(max(-1, min(1, (u - cx) / r))); return [cx + (r + w) * cos(t), 2.87 + (h + w) * sin(t)]; };
      for (const [w0, w1, d0, d1] of [[0, 0, 0, 0.07], [0, 0.3, 0.07, 0.07], [0.3, 0.3, 0.07, 0]]) k.s.quad(GREY, f.at(...ring(a, w0), d0), f.at(...ring(b, w0), d0), f.at(...ring(b, w1), d1), f.at(...ring(a, w1), d1));
    }
    for (let i = 0; i + 1 < along.length; i++) { const u = (along[i][1] + along[i + 1][0]) / 2, h = 2.87 + min((along[i + 1][0] - along[i][1]) / 2, 1.32); k.block("stone #b3a98f", f, u - 0.14, u + 0.14, h - 0.02, h + 0.38, 0, 0.12); }
  });
  k.lid("stone #d6d3cb", grow(plan, -0.05), 4.4, true);
  k.ledge(PLASTER, plan, [[0, 4.36], [0.08, 4.4], [0.1, 4.48], [0.3, 4.56], [0.34, 4.66], [0.34, 4.7], [0.05, 4.74]]);
  k.lid("lead #6f7274", grow(plan, 0.06), 4.735);
  for (const [id, r, y0, y1, h, , what] of D.tomb) {
    const ring = pairs(r), name = `${y0},${y1}`, mid = middle(ring);
    if (["0.45,2.87", "0,0.45", "0,0.45", "4.4,4.68", "4.68,4.75", "5.3,5.39"].includes(name) || (y0 === 0 && y1 === 0.45)) continue;
    if (what === "fire") k.s.skin("lamp #ff9a2e", [ring.map(([x, n]) => [x, y0, -n]), ring.map(([x, n]) => [mid[0] + (x - mid[0]) * 0.1, y1 + h, -(mid[1] + (n - mid[1]) * 0.1)])]);
    else if (y0 === 4.68 && ring.length < 9 && what === "concrete") k.square(GREY, ...mid, [[0.1, 4.7], [0.1, 4.79]]);
    else if (y0 === 4.81) k.turned("stone #a79d8c", ...mid, [[0.05, 4.78], [0.06, 4.84], [0.13, 4.94], [0.12, 5.02], [0.05, 5.16], [0.05, 5.24], [0.09, 5.3], [0.09, 5.39]], 8);
    else if (name === "5.52,5.63") k.turned("stone #77705f", ...mid, [[0.72, 5.52], [0.72, 5.6], [0.62, 5.64], [0.68, 5.72], [0.6, 5.8], [0.56, 5.86]], 20);
    else if (name === "5.63,5.86") continue;
    else if (name === "5.86,6.3") {
      // What is left of the colonnade's columns, each broken at its own slant.
      const t = chance() * 2 * PI, lean = chance() * 0.32, high = 6.18 + chance() * 0.25;
      k.s.skin("stone #e9e7e1", [round(0.53, 5.86, 24, mid[0], -mid[1]), round(0.53, high, 24, mid[0], -mid[1]).map((p, i) => [p[0], p[1] + lean * cos((i / 24) * 2 * PI - t), p[2]])]);
    } else if (y1 > y0) m.block(what === "metal" ? IRON : what === "plaster" ? PLASTER : what === "stone" && y0 === 0.75 ? "metal #35332f" : name.startsWith("0") ? DARK : GREY, ring, y0 - (y0 === 0 ? 0.4 : 0), y1, { base: y0 > 0 });
    if (y0 === 4.68 && what === "plaster") { const q = own(id); k.ledge(PLASTER, rect(q), [[0.02, 5.3], [0.1, 5.38], [0.1, 5.5], [0, 5.52]]); }
  }
  // Iron gates between the piers on the park side, a cross in relief on the two piers between them, and the lantern in the middle.
  const west = piers.filter((p) => (p[2] + p[3]) / 2 > 0).sort((a, b) => a[0] - b[0]), v = west[0][3] - thick * 0.45;
  for (let i = 0; i < 3; i++) {
    const [a, b] = [west[i][1], west[i + 1][0]], bar = (u0, y0, u1, y1, w) => { const [p, q] = [from(u0, v), from(u1, v)]; k.s.bar(IRON, [p[0], y0, -p[1]], [q[0], y1, -q[1]], w); };
    for (let u = a + 0.08; u < b; u += 0.15) bar(u, 0.05, u, 2.55 + 0.2 * sin(((u - a) / (b - a)) * PI), 0.025);
    for (const y of [0.15, 1.1, 1.25, 2.45]) bar(a, y, b, y, 0.035);
  }
  for (const p of west.slice(1, 3)) {
    const u = (p[0] + p[1]) / 2, w = p[3], [a, b] = [from(u - 0.55, w), from(u + 0.55, w)], f = sides([a, b])[0], flip = (b[0] - a[0]) * -e[1] + (b[1] - a[1]) * e[0], out = f.out[0] * -e[1] + f.out[1] * e[0] > 0 ? 1 : -1;
    k.slab("stone #aaa08d", { at: (x, y, d) => f.at(x, y, d * out) }, [[-0.5, 0.95], [0, 0.72], [0.5, 0.95], [0.5, 1.95], [0, 2.4], [-0.5, 1.95]], 0, 0.05 + flip * 0);
    for (const [x0, x1, y0, y1] of [[-0.05, 0.05, 1.0, 2.15], [-0.26, 0.26, 1.72, 1.82]]) k.slab("stone #8b8272", { at: (x, y, d) => f.at(x, y, d * out) }, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0.05, 0.09);
  }
  k.turned(IRON, ...c, [[0.02, 4.4], [0.02, 3.75]], 6); k.turned(IRON, ...c, [[0.1, 3.72], [0.3, 3.66], [0.32, 3.6]], 8); k.turned("lamp #f2b45a", ...c, [[0.2, 3.02], [0.27, 3.6]], 8); k.turned(IRON, ...c, [[0.05, 2.9], [0.24, 2.98], [0.24, 3.03]], 8);
  return { m };
}

// ---------------------------------------------------------------- the square
async function square() {
  const m = model([101.66, 126.59]), { k } = m, outline = pairs(D.square), axis = atan2(18, 73), a = [cos(axis), sin(axis)], b = [-a[1], a[0]], O = [101.66, 126.59], from = (u, v) => [O[0] + u * a[0] + v * b[0], O[1] + u * a[1] + v * b[1]], into = ([x, y]) => [(x - O[0]) * a[0] + (y - O[1]) * a[1], (x - O[0]) * b[0] + (y - O[1]) * b[1]];
  const BAY = 10.4, pictures = [];
  const add = async (data) => { const { data: png, info } = await sharp(data).png().toBuffer({ resolveWithObject: true }), stats = await sharp(png).flatten({ background: "#888" }).stats(), p = { index: pictures.length, data: png, w: info.width, h: info.height, mean: stats.channels.slice(0, 3).reduce((c, q) => c * 256 + Math.round(q.mean), 0) }; pictures.push(p); return p; };
  // Two bays by two of the granite paving: slabs in light and medium grey, and a band of darker stone around each bay.
  const N = 1024, px = N / (2 * BAY), shade = (v, w = 0) => { const c = 178 + v * 16; return `rgb(${c},${c - 1 - w},${c - 5 - w * 3})`; };
  let slabs = `<rect width="${N}" height="${N}" fill="#8f8d88"/>`;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x0 = i * BAY, y0 = j * BAY;
    for (let p = 0; p < 9; p++) for (let q = 0; q < 7; q++) { const pale = chance() < 0.12 + 0.3 * ((i + j) % 2), w = 9.2 / 9, h = 9.2 / 7; slabs += `<rect x="${(x0 + 1.2 + p * w) * px + 0.7}" y="${(y0 + 1.2 + q * h) * px + 0.7}" width="${w * px - 1.4}" height="${h * px - 1.4}" fill="${shade(chance() * 1.1 - 0.7 + (pale ? 1.1 : 0), pale ? 3 : 0)}"/>`; }
    for (let p = 0; p < 8; p++) { const w = BAY / 8, f = () => { const c = 150 + chance() * 12; return `rgb(${c},${c},${c - 2})`; }; slabs += `<rect x="${(x0 + p * w) * px + 0.6}" y="${y0 * px + 0.6}" width="${w * px - 1.2}" height="${1.2 * px - 1.2}" fill="${f()}"/><rect x="${x0 * px + 0.6}" y="${(y0 + p * w) * px + 0.6}" width="${1.2 * px - 1.2}" height="${w * px - 1.2}" fill="${f()}"/>`; }
  }
  const paving = await add(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}">${slabs}</svg>`));
  m.drape(paving, outline, 0.1, (p) => into(p).map((v) => v / (2 * BAY)));
  // The line of darker stone from the tomb to the flag and beyond, with its narrow joint in the middle.
  const M = 4, wide = 6.4 / M;
  let dark = `<rect width="512" height="512" fill="#7f7d78"/>`;
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const v = 146 + chance() * 20; dark += `<rect x="${i * 128 + 1.5}" y="${j * 128 + 1.5}" width="125" height="125" fill="rgb(${v},${v - 1},${v - 5})"/>`; }
  const middleBand = await add(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${dark}</svg>`));
  m.drape(middleBand, [from(-74, -3.2), from(72, -3.2), from(72, 3.2), from(-74, 3.2)], 0.125, (p) => { const [u, v] = into(p); return [u / (wide * M), (v + 3.2) / (wide * M)]; });
  m.strip("metal #7d776b", from(-74, 0), from(72, 0), 0.12, 0.14);
  for (const [i, g] of D.grass.entries()) { const r = pairs(g), c = middle(r); if (c[0] > 52 && !insidePark(c)) m.drape(GRASS, r, 0.14); }
  // The digs, as photographed from the air. The map's ground can't be cut open, so they lie flat.
  const { to } = await import("./saski-photo.mjs");
  for (const [i, f] of ["saski-dig-north.webp", "saski-dig-south.webp"].entries()) { const photo = await add(await sharp(readFileSync(new URL(f, import.meta.url))).modulate({ brightness: 0.86, saturation: 1.35 }).toBuffer()); m.drape(photo, pairs(D.digs[i]), 0.15, (p) => to(p, i)); }
  // The fence around the site carries an exhibition: dark prints, with a pale or a violet board now and then.
  for (const ring of D.fence) {
    const line = pairs(ring);
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]], long = hypot(q[0] - p[0], q[1] - p[1]), n = max(1, Math.round(long / 3.4));
      for (let j = 0; j < n; j++) {
        const at = (t) => [p[0] + ((q[0] - p[0]) * (j + t)) / n, p[1] + ((q[1] - p[1]) * (j + t)) / n], [s, e] = [at(0.01), at(0.99)], r = chance(), y = m.low(...at(0.5)) + 0.08;
        const tone = r < 0.1 ? "#e6e4e0" : r < 0.16 ? "#4a3b7c" : ["#2b2d2f", "#3c3d3c", "#55524c", "#33383b", "#6a665d"][floor(chance() * 5)];
        k.s.bar(`paint ${tone}`, [s[0], y + 1.12, -s[1]], [e[0], y + 1.12, -e[1]], 0.04, 1.9);
        k.s.bar("metal #8b8f91", [s[0], y, -s[1]], [s[0], y + 2.2, -s[1]], 0.05); k.square("concrete #8c8a85", ...s, [[0.3, y], [0.3, y + 0.14]]);
      }
    }
  }
  const mast = (x, n, h, light) => { const y = m.low(x, n); k.turned("metal #6d7275", x, n, [[0.16, y], [0.12, y + 1], [0.07, y + h]], 8); if (light) { k.turned("lamp #fff1d2", x, n, [[0.11, y + h - 1.4], [0.11, y + h - 0.1]], 8); k.turned("metal #6d7275", x, n, [[0.14, y + h - 0.1], [0.14, y + h]], 8); } };
  // The map still has a few lamps inside the closed site, where marquees and digs are now.
  const closed = D.fence.map((r) => pairs(r));
  for (const [x, n, h] of D.lamps) if (!insidePark([x, n]) && !closed.some((r) => inRing([x, n], r))) mast(x, n, h || 8.5, true);
  // The flag on its mast, on the line between the tomb and the city.
  const flag = (x, n, h, w) => {
    const y = m.low(x, n); k.turned("paint #e9eaea", x, n, [[0.11, y], [0.05, y + h], [0.1, y + h + 0.05], [0.01, y + h + 0.16]], 10); k.square(GRANITE, x, n, [[0.6, y], [0.6, y + 0.25]]);
    const t = 12, at = (i, v) => { const u = (i / t) * w * 1.6; return [x + 0.08 + u * cos(0.5), y + h - 0.1 - w * v - 0.12 * w * (i / t), -(n + u * sin(0.5) + 0.12 * w * sin(i * 0.9) * (i / t))]; };
    for (let i = 0; i < t; i++) for (const [name, v0, v1] of [["paint #f2f2f0", 0, 0.5], ["paint #cf1f33", 0.5, 1]]) k.s.quad(name, at(i, v1), at(i + 1, v1), at(i + 1, v0), at(i, v0));
  };
  flag(101.66, 126.59, 12, 2);
  m.drape("stone #77756f", pairs(D.plaque), 0.13);
  // The two marshals and presidents across the street, simplified.
  const coat = figure("coat");
  for (const [x, n, face, high] of [[213, 155.39, PI + axis, 1.5], [208.97, 99.91, PI + axis, 1.2]]) { const y = m.low(x, n); k.square(DARK, x, n, [[1.1, y - 0.3], [1.1, y + 0.3]]); k.square(DARK, x, n, [[0.75, y + 0.3], [0.7, y + high]]); m.body("copper #4a4335", coat, [x, n], y + high, face, 1.75); }
  // From far away only the mast shows, and a click on it opens the square's page.
  const light = model([101.66, 126.59]), y = light.low(101.66, 126.59);
  light.k.square("paint #dcdedd", 101.66, 126.59, [[0.12, y], [0.09, y + 12.1]]);
  for (const [name, v0, v1] of [["paint #f2f2f0", 11, 11.9], ["paint #cf1f33", 10, 11]]) { const p = [101.75, 126.6], q = [104.4, 128.1]; light.s.quad(name, [p[0], y + v0, -p[1]], [q[0], y + v0, -q[1]], [q[0], y + v1, -q[1]], [p[0], y + v1, -p[1]]); light.s.quad(name, [q[0], y + v0, -q[1]], [p[0], y + v0, -p[1]], [p[0], y + v1, -p[1]], [q[0], y + v1, -q[1]]); }
  return { m, light, pictures };
}
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = [r[i], r[j]]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const PARK = pairs(D.park), SQUARE = pairs(D.square), insidePark = (p) => inRing(p, PARK);

/** White marquees over the cellars. Each part has a ridge along the middle, measured from the surface model. */
function marquee(list, ridges) {
  const quads = list.map((i) => pairs(D.tents[i])), m = model(middle(quads[0])), { k } = m;
  quads.forEach(([sw, nw, ne, se], i) => {
    const low = 2.6, high = ridges[i], mid = (p, q) => p.map((v, j) => (v + q[j]) / 2), [w, e] = [mid(sw, nw), mid(ne, se)], P = ([x, n], y) => [x, y, -n], WHITE = "paint #eceeed", WALL = "paint #d5d8d8";
    k.s.quad(WHITE, P(sw, low), P(se, low), P(e, high), P(w, high)); k.s.quad(WHITE, P(ne, low), P(nw, low), P(w, high), P(e, high));
    for (const [a, b] of [[sw, se], [se, ne], [ne, nw], [nw, sw]]) k.s.quad(WALL, P(a, -0.6), P(b, -0.6), P(b, low), P(a, low));
    k.s.tri(WALL, P(se, low), P(ne, low), P(e, high)); k.s.tri(WALL, P(nw, low), P(sw, low), P(w, high));
    const n = Math.round(hypot(e[0] - w[0], e[1] - w[1]) / 5), at = (a, b, t) => a.map((v, j) => v + (b[j] - v) * t);
    for (let j = 0; j <= n; j++) for (const [a, b] of [[sw, se], [nw, ne]]) k.s.bar("paint #c3c8ca", P(at(a, b, j / n), low + 0.02), P(at(w, e, j / n), high + 0.02), 0.09, 0.05);
  });
  return { m };
}

function cross() {
  const ring = pairs(D.cross[0][1]), m = model(middle(ring));
  m.block("stone #d3d1ca", ring, -0.4, 10);
  for (const p of D.cross.slice(1)) m.block("stone #d3d1ca", pairs(p[1]), 7, 8, { base: true });
  return { m };
}

function smolensk() {
  const m = model(middle(pairs(D.smolensk[0][1])));
  // Twenty steps of polished black granite, each a quarter of a meter higher, over a floor of dark glass.
  for (const [, r, y0, y1] of D.smolensk) if (y1 > 0.1) m.block("stone #1d1f22", pairs(r), y0 - 0.3, y1, { top: "stone #34373a" });
  for (const g of D.glass) { m.drape("glass #35524f", pairs(g), 0.14); const r = pairs(g); r.forEach((p, i) => m.strip("metal #4c5355", p, r[(i + 1) % r.length], 0.12, 0.15)); }
  return { m };
}

// ---------------------------------------------------------------- the garden
function fountain(m, light) {
  const { k } = m, c = middle(pairs(D.basin)), y = max(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => m.low(c[0] + 9.7 * cos((i * PI) / 4), c[1] + 9.7 * sin((i * PI) / 4)))) - 0.05, turned = (name, steps, n = 48) => k.turned(name, ...c, steps.map(([r, h]) => [r, y + h]), light ? min(n, 20) : n), CREAM = "stone #d8c9a6";
  turned(CREAM, [[9.75, -0.9], [9.75, 0.12], [9.6, 0.16], [9.6, 0.42], [9.72, 0.48], [9.72, 0.58], [9.1, 0.6], [9.05, 0.3]]);
  turned("glass #55706c", [[0.02, 0.34], [9.1, 0.34]].reverse());
  turned(CREAM, [[4.6, 0.3], [4.6, 0.55], [4.25, 0.65], [4.2, 1.35], [4.5, 1.6], [4.6, 1.72], [4.6, 1.86], [4.1, 1.88], [4.05, 1.6]]);
  turned("glass #55706c", [[4.1, 1.66], [0.02, 1.66]]);
  turned(CREAM, [[1.5, 1.5], [1.5, 1.95], [1.2, 2.1], [0.95, 2.4], [0.75, 3.1], [0.62, 4.1], [0.7, 4.5], [0.95, 4.75]], 24);
  turned(CREAM, [[0.9, 4.7], [1.7, 4.95], [2.6, 5.45], [3.05, 5.85], [3.16, 6], [3.16, 6.12], [2.95, 6.14], [2.8, 5.95]]);
  turned("glass #6a8581", [[2.9, 6.03], [0.02, 6.03]]);
  if (light) return;
  turned("paint #e8eff0", [[0.12, 6], [0.2, 6.9], [0.32, 7.6], [0.18, 8], [0.02, 8.15]], 10);
  for (let i = 0; i < 24; i++) { const t = (i / 24) * 2 * PI; k.square(CREAM, c[0] + 4.28 * cos(t), c[1] + 4.28 * sin(t), [[0.1, y + 0.7], [0.14, y + 1.4]], (t * 180) / PI); }
}
function garden() {
  const c = middle(pairs(D.basin)), m = model(c), { k } = m, mid = (r) => middle(pairs(r));
  // Everything inside the fence is path unless it is drawn as lawn, so paths come first and lawns lie a hand higher.
  m.drape(PATH, PARK, 0.03);
  for (const [what, r] of D.foot) if (!inRing(mid(r), SQUARE) || insidePark(mid(r))) m.drape(what === "gravel" ? GRAVEL : what === "fine_gravel" ? "stone #bfb193" : what === "asphalt" ? "stone #96938e" : "stone #aca598", pairs(r), 0.085);
  const lawn = (r) => { m.drape(GRASS, r, 0.12); };
  // Inside the fence of the digs there is bare earth, not a path.
  for (const r of D.fence) { const ring = pairs(r).slice(0, -1); if (insidePark(middle(ring))) m.drape("stone #b5a78c", ring, 0.055, null, triangles(SQUARE)); }
  for (const r of D.grass) if (insidePark(mid(r)) || inRing(mid(r), SQUARE)) lawn(pairs(r));
  const pond = pairs(D.pond), rim = grow(pond, -1.6);
  lawn(pairs(D.moundLawn)); m.drape(PATH, pairs(D.moundPath), 0.13);
  m.drape("stone #cfc8b8", grow(pond, 0.7), 0.13); m.drape("glass #47614f", rim, 0.16);
  // The fountain's lawn, with a ring of low plants at its edge.
  const ring = (name, r0, r1, lift) => { for (let i = 0; i < 72; i++) { const [a, b] = [i, i + 1].map((j) => (j / 72) * 2 * PI), p = (r, t) => [c[0] + r * cos(t), c[1] + r * sin(t)]; m.drape(name, [p(r0, a), p(r1, a), p(r1, b), p(r0, b)], lift); } };
  ring("plain #7a5348", 13.3, 14.2, 0.2); ring(GRASS, 9.6, 13.3, 0.15); fountain(m);
  // Flower beds stand up a little, and every bed has its own colors.
  const flowers = ["#a8324a", "#c9a24b", "#d8d2c4", "#7d2b52", "#b9552f"];
  for (const [color, r] of D.garden) {
    const ring = pairs(r); if (Math.abs(turning(ring)) < 0.8) continue;
    const y = m.low(...middle(ring)); if (hypot(middle(ring)[0] - c[0], middle(ring)[1] - c[1]) > 400) continue;
    m.block(color === "white" ? "stone #d5cdbd" : HEDGE, ring, y - 0.4, y + (color === "white" ? 0.17 : 0.34));
    if (color === "white") continue;
    const box = [0, 1].map((j) => [min(...ring.map((p) => p[j])), max(...ring.map((p) => p[j]))]), n = min(260, floor(Math.abs(turning(ring)) * 1.4));
    for (let i = 0; i < n; i++) { const p = box.map(([a, b]) => a + (b - a) * chance()); if (!inRing(p, ring)) continue; const h = 0.42 + chance() * 0.25; k.square(`plain ${chance() < 0.35 ? "#4d6b35" : flowers[floor(chance() * 5)]}`, ...p, [[0.16, y + 0.3], [0.1, y + h]], chance() * 90); }
  }
  // Baroque figures in sandstone, on their pedestals along the main avenue, looking across it.
  const bodies = [0, 1, 2].map(figure), tomb = middle(pairs(D.tomb.find((p) => p[0] === 598519574)[1])), way = [tomb[0] - c[0], tomb[1] - c[1]].map((v) => v / hypot(tomb[0] - c[0], tomb[1] - c[1])), boy = D.statues.find((q) => q[2] === "Chłopiec z łabędziem");
  D.statues.forEach(([x, n, name], i) => {
    const y = m.low(x, n), side = (x - c[0]) * -way[1] + (n - c[1]) * way[0], face = atan2(way[0], -way[1]) + (side > 0 ? PI : 0);
    if (!name) { if (hypot(x - c[0], n - c[1]) < 9.6) { k.turned("metal #3f4038", x, n, [[0.5, y + 0.2], [0.35, y + 0.6], [0.2, y + 0.95], [0.05, y + 1.2]], 8); } return; }
    if (name === boy[2]) { k.turned(OLD, x, n, [[1.3, y - 0.2], [1.1, y + 0.4], [0.5, y + 0.8]], 10); m.body("metal #46473f", bodies[2], [x, n], y + 0.7, PI, 0.75); return; }
    k.square(OLD, x, n, [[0.62, y - 0.3], [0.62, y + 0.28], [0.5, y + 0.36], [0.48, y + 1.5], [0.6, y + 1.62], [0.6, y + 1.76], [0.5, y + 1.8]], (atan2(way[1], way[0]) * 180) / PI);
    m.body(SAND, bodies[i % 3], [x, n], y + 1.78, face, 1.12);
  });
  // White benches with cast iron ends face the path beside them.
  for (const [x, n, a] of D.benches) {
    const y = m.low(x, n) + 0.12, f = [cos(a), sin(a)], t = [-f[1], f[0]], p = (u, d, h) => [x + t[0] * u + f[0] * d, y + h, -(n + t[1] * u + f[1] * d)], WOOD = "paint #dcd8cc";
    for (const d of [-0.08, 0.1, 0.28]) k.s.bar(WOOD, p(-0.9, d, 0.44), p(0.9, d, 0.44), 0.14, 0.04);
    for (const h of [0.62, 0.8]) k.s.bar(WOOD, p(-0.9, -0.2 - (h - 0.5) * 0.25, h), p(0.9, -0.2 - (h - 0.5) * 0.25, h), 0.03, 0.12);
    for (const u of [-0.72, 0.72]) { k.s.bar(IRON, p(u, -0.12, 0), p(u, -0.3, 0.88), 0.05); k.s.bar(IRON, p(u, 0.3, 0), p(u, 0.3, 0.44), 0.05); }
  }
  for (const [x, n, h] of D.lamps) if (insidePark([x, n]) && !D.fence.some((r) => inRing([x, n], pairs(r)))) { const y = m.low(x, n), t = h || 4; k.turned("metal #2c3531", x, n, [[0.14, y], [0.08, y + 0.6], [0.05, y + t - 0.6], [0.14, y + t - 0.55]], 8); k.turned("lamp #ffe2ad", x, n, [[0.12, y + t - 0.55], [0.2, y + t - 0.1]], 8); k.turned("metal #2c3531", x, n, [[0.24, y + t - 0.1], [0.03, y + t + 0.15]], 8); }
  // The sundial in front of the fountain: a marble disc on a carved foot.
  { const [x, n] = [-70.32, 83.89], y = m.low(x, n); k.turned("stone #c9bb9b", x, n, [[0.45, y], [0.4, y + 0.2], [0.24, y + 0.35], [0.3, y + 0.75], [0.62, y + 0.9], [0.66, y + 1], [0.6, y + 1.02]], 20); k.s.bar("copper #5e8a77", [x, y + 1, -n], [x + 0.05, y + 1.5, -n - 0.3], 0.03); }
  const light = model(c); fountain(light, true);
  return { m, light };
}

/** The old water tower, as a round temple on its mound. */
function rotunda() {
  const c = middle(pairs(D.rotunda.find((p) => p[0] === 598264572)[1])), m = model(c), { k } = m, WHITE = "stone #ebe6d8", ROOF = "copper #8d9b97", H = 4.6;
  const turned = (name, steps, n = 48) => k.turned(name, ...c, steps.map(([r, h]) => [r, h]), n);
  turned(GRASS, [[29, -0.9], [26, 0.15], [22, 0.95], [18, 2.2], [15, 3.3], [12.5, 4.2], [10.4, H]], 40); turned("stone #aba392", [[10.4, H], [7, H + 0.02]], 40);
  turned(WHITE, [[7.25, H], [7.25, H + 0.35], [7.1, H + 0.42], [7.1, H + 1.2], [7.22, H + 1.3], [7.22, H + 1.42], [5, H + 1.44]]);
  turned("ashlar #e2dccd", [[5.15, H + 1.4], [5.15, H + 7]]);
  const at = D.rotunda.filter((p) => p[2] === 3 && p[3] === 9.7 && p[1].length < 60).map((p) => { const q = middle(pairs(p[1])); return atan2(q[1] - c[1], q[0] - c[0]); });
  for (const t of at) { const p = [c[0] + 6.6 * cos(t), c[1] + 6.6 * sin(t)], y = H + 1.42; k.square(WHITE, ...p, [[0.44, y], [0.44, y + 0.12]], (t * 180) / PI); k.turned(WHITE, ...p, [[0.42, y + 0.12], [0.42, y + 0.2], [0.34, y + 0.3], [0.34, y + 1.8], [0.29, y + 4.75], [0.33, y + 4.8], [0.36, y + 5], [0.48, y + 5.35]], 14); k.square(WHITE, ...p, [[0.46, y + 5.35], [0.46, y + 5.5]], (t * 180) / PI); }
  turned("stone #cfc9ba", [[7.1, H + 6.92], [5.1, H + 6.92]].reverse());
  turned(WHITE, [[7.02, H + 6.9], [7.02, H + 7.35], [7.08, H + 7.4], [7.08, H + 8], [7.3, H + 8.1], [7.5, H + 8.35], [7.5, H + 8.5]]);
  for (let i = 0; i < 72; i++) { const t = (i / 72) * 2 * PI; k.square(WHITE, c[0] + 7.2 * cos(t), c[1] + 7.2 * sin(t), [[0.11, H + 8.02], [0.11, H + 8.22]], (t * 180) / PI); }
  turned(ROOF, [[7.52, H + 8.5], [4.65, H + 10.3]]);
  turned(WHITE, [[4.6, H + 8.4], [4.6, H + 11.3], [4.75, H + 11.4], [4.95, H + 11.7], [4.95, H + 11.85]]);
  turned(ROOF, [[5, H + 11.85], [4.2, H + 12.7], [3, H + 13.5], [1.6, H + 14.05], [0.4, H + 14.25]]);
  turned("stone #57564c", [[0.35, H + 14.2], [0.3, H + 14.5], [0.62, H + 14.9], [0.6, H + 15.4], [0.3, H + 15.9], [0.02, H + 16.1]], 14);
  // The door, on the side of the pond.
  k.block("paint #5a4a38", { at: (u, y, d) => { const t = -0.05, r = 5.16 + d; return [c[0] + r * cos(t) - u * sin(t), y, -(c[1] + r * sin(t) + u * cos(t))]; } }, -0.6, 0.6, H + 1.44, H + 4, 0, 0.08);
  return { m };
}

// ---------------------------------------------------------------- on the map
const ODBL = "ODbL-1.0", COLORS = "Colors and small details are estimated from openly licensed photos on Wikimedia Commons.";
// Where the shapes come from is credited in place.json and DATA-LICENSE.md, and each model names its map id.
const SELF = "https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/saski.mjs";
const ALL = {
  "tomb-of-the-unknown-soldier-warsaw": { make: tomb, name: "Tomb of the Unknown Soldier", building: "w72833763", source: SELF, notes: `Piers, balusters, plaques, urns and the flame stand where OpenStreetMap maps them, with its heights, which match the GUGiK surface model. The arches, the reliefs and the slant of the broken columns are estimated. ${COLORS}` },
  "pilsudski-square": { make: square, name: "Piłsudski Square", building: "r4580653", partly: true, source: SELF, notes: `Outlines, lawns, lamps and the fence are from OpenStreetMap in December 2026. The two digs where the Saxon Palace and Brühl Palace stood are GUGiK's open aerial photo of 27 April 2025, laid flat because the map's ground can't be cut open. The size of the slabs, the boards on the fence, the flag's height and the statues of Piłsudski and Kaczyński are simplified and estimated. ${COLORS}` },
  "saxon-palace-marquee-north": { simple: true, make: () => marquee([0, 1], [5.6, 6.6]), name: "Saxon Palace site, north marquee", building: "r14783700", partly: true, source: SELF, notes: `A marquee over the uncovered cellars. Outline and heights measured from the GUGiK surface model. It was still there in photos of April 2026. ${COLORS}` },
  "saxon-palace-marquee-south": { simple: true, make: () => marquee([2, 3], [7.5, 5.6]), name: "Saxon Palace site, south marquee", building: "r14783700", partly: true, source: SELF, notes: `A marquee over the uncovered cellars. Outline and heights measured from the GUGiK surface model. It was still there in photos of April 2026. ${COLORS}` },
  "papal-cross-warsaw": { simple: true, make: cross, name: "Papal Cross", building: "w238663499", source: SELF, notes: `Outline and heights from OpenStreetMap. ${COLORS}` },
  "smolensk-monument-warsaw": { make: smolensk, name: "Monument to the Victims of the Smolensk Tragedy", building: "w598619622", replaces: ["r8388293"], source: SELF, notes: `Steps, heights and the glass floor from OpenStreetMap. ${COLORS}` },
  "saxon-garden": { make: garden, name: "Saxon Garden", building: "w4943389", partly: true, source: SELF, notes: `Paths, lawns, beds, benches, lamps and the places of the statues are from OpenStreetMap. The fountain's outline and heights are too. The figures are three simple shapes, not portraits of each statue, and their height, the profile of the fountain and the plants are estimated. ${COLORS}` },
  "wodozbior-saxon-garden": { make: rotunda, name: "Wodozbiór", building: "w35009306", replaces: D.rotunda.map((p) => `w${p[0]}`).filter((id) => id !== "w35009306"), source: SELF, notes: `Plan and columns from OpenStreetMap. Heights of the roof, the drum and the mound measured from the GUGiK surface model. ${COLORS}` },
};
const chosen = process.argv.slice(2), json = (f) => read(`${folder}${f}`), place = json("place.json");
for (const [id, o] of Object.entries(ALL)) {
  if (chosen.length && !chosen.includes(id)) continue;
  const { m, light = m, pictures = [] } = await o.make(), s = m.soup(), { corners, faces } = await lightShape(light.soup());
  const made = { id, name: o.name, building: o.building, by: "pablo-mano", at: m.at, source: o.source, license: ODBL, ...(!o.simple && { near: true }), ...(o.partly && { partly: true }), replaces: o.replaces ?? [], notes: o.notes, corners, faces };
  const scene = json("scene.json"), outlines = outlinesOf(scene);
  if (!outlines.has(o.building)) outlines.set(o.building, []);
  made.replaces = made.replaces.filter((r) => outlines.has(r));
  const bad = checkModel(made, `${id}.json`, { center: place.center, reach: scene.reach, outlines });
  if (bad.length) throw new Error(bad.join("\n"));
  // Every close-up version takes 5 MB of a phone's memory for its shadow, so simple shapes go without one and leave room for the square and the garden.
  const { full, small, faces: count, smallFaces } = o.simple ? { full: "", small: "", faces: 0, smallFaces: 0 } : await packNear(s, await sheetOf(pictures));
  if (!o.simple) { writeFileSync(`${folder}near/${id}.bin`, full); writeFileSync(`${folder}near/${id}-small.bin`, small); }
  saveModel(folder, made);
  writeFileSync(`${folder}scene.json`, JSON.stringify(addToScene(scene, made, place.center)));
  const facts = json("facts.json"); facts[o.building] = { ...facts[o.building], name: facts[o.building]?.name ?? o.name.replace(/, (north|south) marquee$/, "") };
  writeFileSync(`${folder}facts.json`, `{\n${Object.entries(facts).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  console.log(`${o.name}: ${s.kind.length} triangles drawn, ${count} kept, ${Math.round(full.length / 1024)} KB, on a phone ${smallFaces} and ${Math.round(small.length / 1024)} KB, from far away ${faces.reduce((n, f) => n + (f.length - 2) / 3, 0)}`);
}
// The garden's real trees, each as tall as the surface model says, in place of the few that the map had.
if (!chosen.length || chosen.includes("trees")) {
  const file = `${folder}trees.bin`, b = readFileSync(file), list = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), kept = [];
  for (let i = 0; i < list.length; i += 3) { const p = [list[i] / 2, list[i + 1] / 2]; if (!insidePark(p) && !inRing(p, SQUARE)) kept.push(list[i], list[i + 1], list[i + 2]); }
  const real = D.trees.flatMap(([x, y, h]) => [Math.round(x * 2), Math.round(y * 2), Math.round(h * 10)]);
  writeFileSync(file, Buffer.from(Int16Array.from([...real, ...kept]).buffer));
  console.log(`Trees: ${real.length / 3} in the garden, ${kept.length / 3} elsewhere`);
}
if (!existsSync(`${folder}near`)) throw new Error("near/ is missing");
