// The Rocky Steps in front of the Philadelphia Museum of Art, drawn in code and put on the map.
// Heights, landings, walls and basins are measured from the 2015 USGS laser scan, and the number of steps is from OpenStreetMap.
// Run with: node site/scripts/art/rocky-steps.mjs. The foot of the steps is cut into the map's ground, so run it again after the ground changes.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ShapeUtils, Vector2 } from "three";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { project } from "../../../packages/opencities/src/builder/geo.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { glb, shape } from "./tools.mjs";

const { PI, cos, sin, hypot } = Math, folder = new URL("../../../places/us/philadelphia/", import.meta.url).pathname;
const read = (f) => JSON.parse(readFileSync(folder + f, "utf8")), { center } = read("place.json"), { hills } = read("scene.json"), round = (v, n) => Math.round(v * 10 ** n) / 10 ** n;

// ---------------------------------------------------------------- where things are
/** Every spot is [u, v] in meters: u runs from the museum down toward the Parkway, v across the steps from their middle, northeast. */
const TURN = (46.386 * PI) / 180, FROM = [39.9656, -75.181], MIDDLE = 0.9, KY = 111320, KX = KY * cos((FROM[0] * PI) / 180);
const spot = ([u, v]) => { const w = v + MIDDLE; return [FROM[0] + (w * sin(TURN) - u * cos(TURN)) / KY, FROM[1] + (u * sin(TURN) + w * cos(TURN)) / KX]; };
/** A spot on the plaza at the foot, below everything else. */
const at = spot([146, 0]).map((v) => round(v, 6)), { to } = project(center), zero = groundFrom(hills)(to({ lat: at[0], lon: at[1] })), KC = KY * cos((center[0] * PI) / 180);
/** Where a spot is in the model: meters east, up and south of `at`. Heights are above the sea. */
const place = (q, z) => { const [lat, lon] = spot(q); return [(lon - at[1]) * KC, z - zero, (at[0] - lat) * KY]; };

/** Six flights, from the top: where the first and the last riser are, the heights above and below, and how many steps. 72 in all. */
const FLIGHTS = [[80.8, 83.15, 26.19, 25.13, 7], [91.6, 96.5, 25.11, 23.2, 13], [100.1, 105, 23.17, 21.28, 13], [113.45, 118.35, 21.23, 19.33, 13], [121.8, 126.7, 19.31, 17.42, 13], [130.2, 135.1, 17.39, 15.51, 13]];
/** Half the width of the steps, the walls beside them, and the walls beyond the basins. */
const HALF = 17.9, WALL = 19.7, FAR = 26.3, END = 29.1, WALK = 30.5;
const FOOT = [15.5, 15.36], MEET = 143.4;
/** The round basins: middle of each, as u and meters from the middle of the steps, and the inside and outside of the rim. */
const HIGH = { u: 80.5, w: 23.1, inside: 4.5, outside: 5.5 }, LOW = { u: 134.5, w: 23.1, inside: 3.5, outside: 4.4 };
const arc = ({ u, w }, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [u + r * cos(a), w + r * sin(a)]; });

/** The ground as the viewer draws it, before anything is cut into it. */
const drawn = groundOf(hills), ground = (q) => { const [lat, lon] = spot(q); return drawn((lon - center[1]) * KC, (center[0] - lat) * KY); };

// ---------------------------------------------------------------- the shape
const STEP = "stone #998f7f", RISER = "stone #716859", STONE = "ashlar #8f8573", CAP = "stone #b0a489", PAVING = "stone #958b79", WATER = "paint #6d8a90", POLE = "metal #6e4336", IRON = "metal #30352f", GLOBE = "lamp #fff0cf", RAIL = "stone #9c917d";
function draw() {
  const s = shape(), turning = (r) => r.reduce((t, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return t + x * b - a * y; }, 0), left = (r) => (turning(r) < 0 ? [...r].reverse() : r);
  const b = {
    s,
    /** A level or sloping surface over an outline. `z` is a height, or gives one for each spot. */
    top(m, ring, z, holes = []) {
      const h = typeof z === "function" ? z : () => z, r = left(ring), all = [...r, ...holes.flat()];
      for (const t of ShapeUtils.triangulateShape(r.map((q) => new Vector2(...q)), holes.map((o) => o.map((q) => new Vector2(...q))))) s.tri(m, ...left(t.map((i) => all[i])).map((q) => place(q, h(q))));
    },
    /** Upright sides under an outline, or facing into it with `hole`. */
    sides(m, ring, z0, z1, hole = false) { const h = typeof z1 === "function" ? z1 : () => z1, r = hole ? left(ring).reverse() : left(ring); r.forEach((p, i) => { const q = r[(i + 1) % r.length]; s.quad(m, place(p, z0), place(q, z0), place(q, h(q)), place(p, h(p))); }); },
    block(m, ring, z0, z1, { cap = m, holes = [] } = {}) { b.sides(m, ring, z0, z1); for (const o of holes) b.sides(m, o, z0, z1, true); b.top(cap, ring, z1, holes); },
    bar(m, p, zp, q, zq, w, h) { s.bar(m, place(p, zp), place(q, zq), w, h); },
    /** An upright round post, thinner at the top when asked. */
    post(m, p, z0, z1, r0, r1 = r0, n = 8) { const ring = (r, z) => Array.from({ length: n }, (_, i) => place([p[0] + r * cos((i / n) * 2 * PI), p[1] + r * sin((i / n) * 2 * PI)], z)); s.skin(m, [ring(r0, z0), ring(r1, z1)]); },
    ball(m, p, z, r, n = 8) { const ring = (a) => Array.from({ length: n }, (_, i) => place([p[0] + r * cos(a) * cos((i / n) * 2 * PI), p[1] + r * cos(a) * sin((i / n) * 2 * PI)], z + r * sin(a))); s.skin(m, [-1.3, -0.65, 0, 0.65, 1.3].map(ring), { base: true }); },
  };
  return b;
}
function steps() {
  const b = draw(), across = (u0, u1, w = HALF) => [[u0, -w], [u1, -w], [u1, w], [u0, w]];
  FLIGHTS.forEach(([u0, u1, high, low, n], i) => {
    const deep = (u1 - u0) / (n - 1), rise = (high - low) / n;
    for (let k = 0; k < n; k++) {
      const u = u0 + k * deep, z = high - k * rise;
      b.s.quad(RISER, place([u, -HALF], z - rise), place([u, HALF], z - rise), place([u, HALF], z), place([u, -HALF], z));
      if (k < n - 1) b.top(STEP, across(u, u + deep), z - rise);
    }
    // The landing below, unless a walk crosses there.
    const next = FLIGHTS[i + 1];
    if (next && i !== 0 && i !== 2) b.top(PAVING, across(u1, next[0]), ([u]) => low + ((next[2] - low) * (u - u1)) / (next[0] - u1));
  });
  // Two walks cross the steps. At each end a short ramp meets the map's ground.
  for (const [u0, u1, z] of [[83.15, 91.6, 25.12], [105, 113.45, 21.255]]) {
    b.block(STONE, across(u0, u1, WALK), z - 1.6, z, { cap: PAVING });
    for (const k of [1, -1]) {
      const far = [[u1 - 1.2, k * 38], [u0 + 1.2, k * 38]], ramp = [[u0 + 1.2, k * WALK], [u1 - 1.2, k * WALK], ...far], h = (q) => (far.includes(q) ? ground(q) - 0.03 : z);
      b.sides(STONE, ramp, z - 3, h); b.top(PAVING, ramp, h);
    }
  }
  // The plaza at the foot, down to where the map's ground is right again.
  const pool = (k) => arc(LOW, LOW.outside, -1.2, 1.2, 10).map(([u, w]) => [u, k * w]), rim = LOW.w - LOW.outside * sin(1.2), out = LOW.w + LOW.outside * sin(1.2), edge = 135.9;
  const near = arc(LOW, LOW.outside, -1.2, 1.2, 10).filter(([u]) => u > edge), fall = ([u]) => FOOT[0] + ((FOOT[1] - FOOT[0]) * (u - 135.1)) / (MEET - 135.1), notch = Math.sqrt(LOW.outside ** 2 - (edge - LOW.u) ** 2);
  b.top(PAVING, [[135.1, -HALF], [edge, -HALF], [edge, -LOW.w + notch], ...near.map(([u, w]) => [u, -w]).reverse(), [edge, -LOW.w - notch], [edge, -WALK], [MEET, -WALK], [MEET, WALK], [edge, WALK], [edge, LOW.w + notch], ...[...near].reverse(), [edge, LOW.w - notch], [edge, HALF], [135.1, HALF]], fall);
  // The upper plaza stands a little above the map's ground.
  const basin = (k, r) => arc(HIGH, r, 0, 2 * PI, 32).slice(0, 32).map(([u, w]) => [u, k * w]);
  b.block(STONE, [[71, -WALK], [79.3, -WALK], [79.3, -END], [80.8, -END], [80.8, END], [79.3, END], [79.3, WALK], [71, WALK]], 25, 26.19, { cap: PAVING, holes: [1, -1].map((k) => arc(HIGH, HIGH.outside - 0.1, PI / 2 + 0.06, (3 * PI) / 2 - 0.06, 20).map(([u, w]) => [Math.min(u, 80.7), k * w])) });
  for (const k of [1, -1]) {
    const box = (u0, u1, w0, w1) => [[u0, k * w0], [u1, k * w0], [u1, k * w1], [u0, k * w1]], block = (u0, u1, w0, w1, z0, z1, cap = CAP) => b.block(STONE, box(u0, u1, w0, w1), z0, z1, { cap });
    /** A long wall whose top follows [u, height] pairs. */
    const wall = (list, w0, w1, z0) => list.slice(1).forEach(([u1, z1], i) => { const [u, z] = list[i], h = ([x]) => z + ((z1 - z) * (x - u)) / (u1 - u), r = box(u, u1, w0, w1); b.sides(STONE, r, z0, h); b.top(CAP, r, h); });
    // Beside the steps, low walls slope down with them between square blocks.
    block(79.2, 81.8, 17.5, 20.2, 24.5, 28.5); block(81.8, 84.2, HALF, WALL, 24.5, 26.42);
    block(90.6, 93, HALF, WALL, 22, 26.42); wall([[93, 25], [97.2, 23.6], [100, 23.58], [104.1, 22.35]], HALF, WALL, 20.6); block(104.1, 105.9, HALF, WALL, 20.6, 22.6);
    block(112.1, 114.4, HALF, WALL, 18, 22.6); wall([[114.4, 21.2], [118.7, 19.72], [121.7, 19.7], [127.2, 17.82], [132.8, 17.8]], HALF, WALL, 14.8); block(132.8, 135.9, 17.7, 19.95, 14.8, 18.25);
    // Beyond the basins, higher walls hold the hillside in steps.
    for (const [u0, u1, z0, z1, wide = END] of [[79.2, 82, 24, 28.2], [82, 84.2, 24, 26.4], [90.3, 92.9, 21, 26.42], [92.9, 97, 21, 25.68], [97, 105.9, 19, 23.63], [112.1, 114.5, 17, 23.63], [114.5, 122, 17, 22.35], [122, 127.3, 16, 20.5], [127.3, 132.9, 14.8, 19.22], [132.9, 135.9, 14.8, 21, 30.3]]) block(u0, u1, FAR, wide, z0, z1);
    // The round basin at the top, open toward the walk with a low curb.
    const half = (r, a) => arc(HIGH, r, PI / 2 - a, (3 * PI) / 2 + a, 24), ring = [...half(HIGH.outside, 0.1), ...half(HIGH.inside, 0.3).reverse()].map(([u, w]) => [u, k * w]);
    b.block(STONE, ring, 24, 27.13, { cap: CAP });
    b.top(WATER, [...arc(HIGH, HIGH.inside + 0.3, PI / 2, (3 * PI) / 2, 16), [82.4, 18.6], [82.4, 27.6]].map(([u, w]) => [u, k * w]), 24.76);
    block(82.2, 83.2, WALL, FAR, 24, 25.58);
    // Water steps down in four long basins. Each ends at a weir.
    const water = (u0, u1, z) => b.top(WATER, box(u0, u1, WALL, FAR), z);
    block(91.5, 92.9, WALL, FAR, 21, 25.12, PAVING); block(92.9, 93.6, 22.3, 24, 21, 24.2); water(92.9, 99.8, 22.22); block(99.8, 100.9, WALL, FAR, 19, 22.45); water(100.9, 104.1, 20.89); block(104.1, 105.1, WALL, FAR, 19, 21.8);
    block(112.4, 114, WALL, FAR, 17, 21.25, PAVING); water(114, 121.2, 18.49); block(121.2, 122.3, WALL, FAR, 15.5, 18.85); water(122.3, 130.3, 16.6); block(130.3, 131.6, WALL, FAR, 14.8, 17);
    // The round pool at the foot, where they end.
    const round32 = (r) => arc(LOW, r, 0, 2 * PI, 32).slice(0, 32).map(([u, w]) => [u, k * w]), front = [...arc(LOW, LOW.outside, -1.25, 1.25, 16)].filter(([u]) => u > edge);
    b.block(STONE, [[edge, k * WALL], [131.5, k * WALL], [131.5, k * FAR], [edge, k * FAR], [edge, k * (LOW.w + notch)], ...[...front].reverse().map(([u, w]) => [u, k * w]), [edge, k * (LOW.w - notch)]], 14.8, 15.9, { cap: CAP, holes: [round32(LOW.inside - 0.1)] });
    b.top(WATER, round32(LOW.inside), 15.06);
    // Stone railings with open panels, where the walks look down on the water.
    for (const [u, z] of [[92.3, 25.12], [113.3, 21.25]]) {
      const n = 5, w = (i) => k * (WALL + ((FAR - WALL) * i) / n);
      b.bar(RAIL, [u, w(0)], z + 0.12, [u, w(n)], z + 0.12, 0.35, 0.24); b.bar(CAP, [u, w(0)], z + 0.95, [u, w(n)], z + 0.95, 0.42, 0.2);
      for (let i = 0; i < n; i++) { if (i) b.bar(RAIL, [u, w(i)], z, [u, w(i)], z + 0.9, 0.3, 0.36); b.bar(RAIL, [u, w(i)], z + 0.24, [u, w(i + 1)], z + 0.85, 0.14, 0.16); b.bar(RAIL, [u, w(i)], z + 0.85, [u, w(i + 1)], z + 0.24, 0.14, 0.16); }
    }
    // Flagpoles on the top blocks, and lamps on the others.
    const mast = [80.6, k * 18.85];
    b.post(POLE, mast, 28.5, 29.5, 0.75, 0.32, 12); b.post(POLE, mast, 29.5, 53, 0.24, 0.09); b.ball("gold #b8963e", mast, 53.2, 0.2);
    for (const [u, z, tip] of [[91.7, 26.42, 31.1], [105, 22.6, 27.25], [113.3, 22.6, 27.25], [134.2, 18.25, 22.9]]) {
      const p = [u, k * 18.8];
      b.post(IRON, p, z, z + 0.7, 0.3, 0.16); b.post(IRON, p, z + 0.7, tip - 0.75, 0.09, 0.07, 6); b.bar(IRON, [u, p[1] - 0.6], tip - 0.9, [u, p[1] + 0.6], tip - 0.9, 0.08); b.bar(IRON, [u - 0.6, p[1]], tip - 0.9, [u + 0.6, p[1]], tip - 0.9, 0.08);
      for (const [x, y, up] of [[0, 0, 0], [0.6, 0, -0.35], [-0.6, 0, -0.35], [0, 0.6, -0.35], [0, -0.6, -0.35]]) b.ball(GLOBE, [u + x, p[1] + y], tip - 0.27 + up, 0.25, 6);
    }
  }
  return b.s;
}

// ---------------------------------------------------------------- the ground under it
/** The ground is cut open where it stands above the real steps and basins. Floors lie 5 cm under the model, so the two never flicker. */
function pits() {
  const UNDER = 0.05, BACK = 0.06, IN = 27.2, SIDE = 18.8, START = 92.4;
  const floor = [], strip = (u0, u1, z0, z1, w0, w1) => floor.push([[u0, w0, z0], [u1, w0, z1], [u1, w1, z1], [u0, w1, z0]]);
  const edge = 135.9, toe = [[edge, LOW.w - 3.6], [137.6, LOW.w - 2.4], [137.6, LOW.w + 2.4], [edge, LOW.w + 3.6]], fall = (u) => FOOT[0] - UNDER + ((FOOT[1] - FOOT[0]) * (u - 135.1)) / (MEET - 135.1), z = ([u, w]) => [u, w, fall(u)];
  // The plaza at the foot goes first, because it also fills any gap.
  floor.push([[edge, -30.4], [MEET, -30.4], [MEET, 30.4], [edge, 30.4], ...[...toe].reverse(), [edge, SIDE], [135.04, SIDE], [135.04, -SIDE], [edge, -SIDE], ...toe.map(([u, w]) => [u, -w])].map(z));
  FLIGHTS.slice(1).forEach(([u0, u1, high, low, n], i) => {
    const rise = (high - low) / n, slope = (high - rise - low) / (u1 - u0), from = Math.max(u0 - BACK, START), next = FLIGHTS[i + 2];
    strip(from, u1 - BACK, high - rise - UNDER - slope * (from - u0 + BACK), low - UNDER, -SIDE, SIDE);
    if (next) strip(u1 - BACK, next[0] - BACK, low - UNDER, next[2] - UNDER, -SIDE, SIDE);
  });
  for (const k of [1, -1]) {
    for (const [u0, u1, h] of [[START, 100.4, 22.1], [100.4, 104.6, 20.77], [104.6, 113.2, 21.2], [113.2, 121.8, 18.37], [121.8, 131, 16.48], [131, edge, 14.94]]) strip(u0, u1, h, h, k * SIDE, k * IN);
    floor.push(toe.map(([u, w]) => [u, k * w, 14.94]));
    // Beside the plaza the ground slopes back up to where the map draws it.
    const far = [edge, k * 40];
    floor.push([[edge, k * 30.4, fall(edge)], [MEET, k * 30.4, fall(MEET)], [...far, ground(far)]]);
  }
  const main = [[START, -IN], [edge, -IN], [edge, -40], [MEET, -30.4], [MEET, 30.4], [edge, 40], [edge, IN], [START, IN]];
  const basins = [1, -1].map((k) => { const ring = [...arc(HIGH, 5, PI / 2, (3 * PI) / 2, 8), [82.7, HIGH.w - 5], [82.7, HIGH.w + 5]].map(([u, w]) => [u, k * w]); return { name: `Basin at the top of the Rocky Steps, ${k > 0 ? "north" : "south"}`, edge: ring, floor: [ring.map((q) => [...q, 24.64])] }; });
  return [{ name: "Rocky Steps", edge: main, floor }, ...basins].map((p) => ({ name: p.name, edge: p.edge.map((q) => spot(q).map((v) => round(v, 7))), floor: p.floor.map((f) => f.map(([u, w, h]) => [...spot([u, w]).map((v) => round(v, 7)), round(h, 2)])) }));
}

// ---------------------------------------------------------------- on the map
const SELF = "https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/rocky-steps.mjs";
const cut = pits(), lines = `  "pits": [\n${cut.map((p) => `    {\n      "name": ${JSON.stringify(p.name)},\n      "edge": ${JSON.stringify(p.edge)},\n      "floor": [\n${p.floor.map((f) => `        ${JSON.stringify(f)}`).join(",\n")}\n      ]\n    }`).join(",\n")}\n  ],\n`;
const kept = readFileSync(`${folder}place.json`, "utf8"), out = mkdtempSync(join(tmpdir(), "rocky-steps-")), file = join(out, "rocky-steps.glb");
try {
  writeFileSync(file, glb(steps()));
  await addLandmark(folder, file, { id: "rocky-steps", name: "Rocky Steps", building: "w1387913459", at, by: "trxphxle", source: SELF, license: "ODbL-1.0", notes: "Drawn in code. The 72 steps in six flights are from OpenStreetMap. Their heights and landings, the walls, basins, lamps and flagpoles are measured from the 2015 USGS laser scan. The railings' pattern, the shape of the lamps and all colors are estimated from openly licensed photos. Flags and the two bronze riders at the foot are left out. At the sides, short slopes that aren't there in real life meet the map's own ground." }, console.log);
} finally { rmSync(out, { recursive: true }); }
// Written into the text as it was, one piece of floor to a line, so nothing else in the file changes.
const text = kept.replace(/ {2}"pits": \[\n[^]*?\n {2}\],\n/, "").replace('  "sources": [', () => `${lines}  "sources": [`), credit = read("place.json").sources.find((q) => q.url === SELF);
writeFileSync(`${folder}place.json`, text.includes(SELF) ? text : text.replace(/\n {2}\](,?)\n(?![^]*\n {2}\],?\n)/, (_, more) => `,\n${JSON.stringify([credit], null, 2).slice(2, -2).replace(/^/gm, "  ")}\n  ]${more}\n`));
console.log(`The ground is cut open in ${cut.length} places, with ${cut.reduce((n, p) => n + p.edge.length, 0)} corners.`);
