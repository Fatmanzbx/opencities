// Three Dallas landmarks: Reunion Tower, Dallas City Hall and Fountain Place. All drawn in code.
// Their outlines, slopes and heights are measured from the 2018 USGS laser scan (3D Elevation Program). Window rows, small parts and colors are estimated.
// Run with: node site/scripts/art/dallas.mjs places/us/dallas [name ...]
// Or save one as a file: node site/scripts/art/dallas.mjs --save reunion-tower out.glb
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { project } from "../../../packages/opencities/src/builder/geo.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { cross, dot, glb, round, shape, sub, unit } from "./tools.mjs";

const { PI, cos, sin, hypot, sqrt, tan, abs } = Math, rad = (d) => (d * PI) / 180;

/** Solids in a plan turned `turn` degrees counterclockwise from east. Heights are meters above the sea, and `zero` is the ground at the model's spot. */
function onPlan(turn, zero) {
  const g = shape(), c = cos(rad(turn)), s = sin(rad(turn)), p = (u, v, h) => [u * c - v * s, h - zero, -(u * s + v * c)];
  const fan = (mat, list) => { for (let i = 1; i + 1 < list.length; i++) g.tri(mat, list[0], list[i], list[i + 1]); };
  return {
    g, p, fan,
    /** A profile of [v, height] corners, counterclockwise and without dents, drawn out from u0 to u1. */
    run(mat, profile, u0, u1) {
      profile.forEach((a, i) => { const b = profile[(i + 1) % profile.length]; g.quad(mat, p(u0, ...a), p(u0, ...b), p(u1, ...b), p(u1, ...a)); });
      fan(mat, profile.map((q) => p(u1, ...q))); fan(mat, profile.map((q) => p(u0, ...q)).reverse());
    },
    /** Upright walls around a counterclockwise plan, up to a height that can change from corner to corner. */
    walls(mat, plan, base, top) { plan.forEach((a, i) => { const b = plan[(i + 1) % plan.length]; g.quad(mat, p(...a, base), p(...b, base), p(...b, top(...b)), p(...a, top(...a))); }); },
    block(mat, u0, u1, v0, v1, h0, h1) { this.run(mat, [[v0, h0], [v1, h0], [v1, h1], [v0, h1]], u0, u1); },
  };
}

const CONCRETE = "concrete #c8b397", SHADE = "concrete #a8957c", DARK = "metal #3b3a37", TINT = "glass #4b4a44";

/** The front leans out by 34 degrees, so every floor is wider than the one below. Three round stair towers stand in gaps in the front. */
function cityHall(zero) {
  const b = onPlan(15.25, zero), G = 137.4, WEST = -82.1, EAST = 88.6, BACK = -31, FRONT = 28.6, TOP = 32.3, LIP = 27.6, face = (h, inward = 0) => FRONT - (TOP - h) * tan(rad(34)) - inward;
  const at = (list) => list.map(([v, h]) => [v, h + G]), WALL = 5, towers = [-52, -20, 58], gaps = [[-60, -12], [50, 66]];
  // The long mass behind the front, the deep band along the top, and the roof with its raised middle.
  b.run(CONCRETE, at([[BACK, -3], [WALL, -3], [WALL, LIP], [BACK, LIP]]), WEST, EAST);
  b.run(CONCRETE, at([[BACK, LIP], [face(LIP), LIP], [FRONT, TOP], [BACK, TOP]]), WEST, EAST);
  b.block("concrete #b7b0a2", -82, -62, -8.5, 13, G + TOP, G + 35.8); b.block("concrete #b7b0a2", -62, 70, -31, 13, G + TOP, G + 35.8); b.block("concrete #b7b0a2", 70, 88.5, -8.5, 13, G + TOP, G + 35.8);
  b.block("concrete #b7b0a2", -60, -16, 13, 18.5, G + TOP, G + 35.8);
  for (const u of towers) {
    const ring = (h) => Array.from({ length: 40 }, (_, i) => b.p(u + 5.3 * cos((i / 20) * PI), 16.7 + 5.3 * sin((i / 20) * PI), h));
    b.g.skin(CONCRETE, [ring(G - 3), ring(G + 35.9)]);
    // Faint joints from the wooden forms.
    for (let h = 3.5; h < 27; h += 3.5) b.g.skin(SHADE, [G + h, G + h + 0.07].map((y) => Array.from({ length: 40 }, (_, i) => b.p(u + 5.33 * cos((i / 20) * PI), 16.7 + 5.33 * sin((i / 20) * PI), y))), { cap: false });
  }
  const fin = (u, w = 1.1) => b.run(CONCRETE, at([[WALL, -3], [face(-3), -3], [face(LIP), LIP], [WALL, LIP]]), u - w / 2, u + w / 2);
  const rows = Array.from({ length: 5 }, (_, i) => LIP - 2.55 - i * 4.35);
  /** One stretch of the leaning front, with five rows of windows between concrete bands. */
  const bays = (from, to, count) => {
    for (let i = 0; i <= count; i++) fin(from + 0.55 + ((to - from - 1.1) * i) / count);
    b.g.quad(TINT, ...[[from, 5.5], [to, 5.5], [to, LIP], [from, LIP]].map(([u, h]) => b.p(u, face(h, 0.9), h + G)));
    rows.forEach((low, i) => { const under = i < 4 ? rows[i + 1] + 2.55 : 4.6; b.run(CONCRETE, at([[face(under, 1.6), under], [face(under, 0.25), under], [face(low, 0.25), low], [face(low, 1.6), low]]), from, to); });
    for (let u = from + 1.6; u < to - 0.8; u += 1.62) b.g.bar(DARK, b.p(u, face(5.6, 0.8), 5.6 + G), b.p(u, face(LIP, 0.8), LIP + G), 0.12);
    b.g.quad("glass #35363a", b.p(from, WALL + 0.1, G - 1), b.p(to, WALL + 0.1, G - 1), b.p(to, WALL + 0.1, G + 4.6), b.p(from, WALL + 0.1, G + 4.6));
    b.g.quad(SHADE, b.p(from, WALL, G + 4.6), b.p(to, WALL, G + 4.6), b.p(to, face(4.6, 0.25), G + 4.6), b.p(from, face(4.6, 0.25), G + 4.6));
  };
  bays(WEST, gaps[0][0], 1); bays(gaps[0][1], gaps[1][0], 4); bays(gaps[1][1], EAST, 1);
  // The open middle, with a balcony over the entrance.
  for (const u of [-44.5, -27.5]) fin(u);
  for (const [low, high] of [[2, 6.5], [15.5, 24]]) b.g.quad(TINT, ...[[-43.9, low], [-28.1, low], [-28.1, high], [-43.9, high]].map(([u, h]) => b.p(u, WALL + 0.1, h + G)));
  b.run(CONCRETE, at([[WALL, 11.2], [13, 11.2], [15.5, 14], [WALL, 14]]), -44, -28);
  // Plain rows of windows along the back and narrow ones at the ends.
  for (let i = 0; i < 6; i++) { const h = 3.4 + i * 4.35; b.g.quad(TINT, ...[[EAST - 4, h], [WEST + 4, h], [WEST + 4, h + 2.2], [EAST - 4, h + 2.2]].map(([u, y]) => b.p(u, BACK - 0.06, y + G))); }
  for (let u = WEST + 4; u <= EAST - 4; u += 7.35) b.block(CONCRETE, u - 0.45, u + 0.45, BACK - 0.35, BACK + 0.1, G - 3, G + LIP);
  return b.g;
}

/** A square block with two slanted cuts, under a leaning slice with a ridge along its middle. Every slope climbs 2 meters for each meter across. */
function fountainPlace(zero) {
  const b = onPlan(45, zero), G = 130, H = 29.6, W = -32, M = -2, E = 28, FOOT = G + 10, GREEN = "glass #55807a", LINE = "metal #7f9d98";
  const roof = (u, v) => G + 223 - 2 * abs(v), south = (u, v) => G + 106.4 + 2 * v, north = (u, v) => G + 107 - 2 * v;
  // Along the slanted sides the ridge crosses the middle.
  const slice = [[M, -H], [E, -H], [(E + M) / 2, 0], [M, H], [W, H], [(W + M) / 2, 0]];
  b.walls(GREEN, slice, FOOT, roof);
  const lid = (plan, top) => b.fan(GREEN, plan.map((q) => b.p(...q, top(...q))));
  lid([slice[0], slice[1], slice[2], slice[5]], roof); lid([slice[5], slice[2], slice[3], slice[4]], roof);
  const cuts = [[[[W, -H], [M, -H], [W, H]], south], [[[E, H], [M, H], [E, -H]], north]];
  for (const [plan, top] of cuts) { b.walls(GREEN, plan, FOOT, top); lid(plan, top); }
  // The edges are what people see of the shape from far away.
  const edge = (p, q) => b.g.bar(LINE, p, q, 0.45), up = (q, top) => b.p(...q, top(...q));
  for (const list of [[0, 1, 2, 5, 0], [2, 3, 4, 5]]) for (let i = 0; i + 1 < list.length; i++) edge(up(slice[list[i]], roof), up(slice[list[i + 1]], roof));
  for (const [plan, top] of cuts) { plan.forEach((q, i) => edge(up(q, top), up(plan[(i + 1) % 3], top))); edge(b.p(...plan[0], FOOT), up(plan[0], top)); }
  edge(b.p(...slice[1], FOOT), up(slice[1], roof)); edge(b.p(...slice[4], FOOT), up(slice[4], roof));
  // The tower stands over the plaza on two corners and a glass lobby.
  b.g.quad("metal #5f6b69", b.p(W, -H, FOOT), b.p(W, H, FOOT), b.p(E, H, FOOT), b.p(E, -H, FOOT));
  for (const k of [1, -1]) { const q = [[W, -H], [W + 10.5, -H + 10.5], [W, -H + 10.5]].map(([u, v]) => (k > 0 ? [u, v] : [W + E - u, -v])); b.walls(GREEN, q, G - 3, () => FOOT); }
  b.walls("glass #3f5854", [[-22, -19], [18, -19], [18, 19], [-22, 19]], G - 3, () => FOOT);
  return b.g;
}

/** The corners and struts of a ball of triangles: 272 corners, close to the 259 lights of Reunion Tower once its shafts pass through the bottom. */
function ball() {
  const t = (1 + sqrt(5)) / 2, base = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit), nodes = [], N = 9;
  const tilt = Math.atan2(1, t), stand = ([x, y, z]) => [x * cos(tilt) + y * sin(tilt), y * cos(tilt) - x * sin(tilt), z];
  const add = (q) => { const v = unit(q); if (!nodes.some((o) => hypot(...o.map((c, i) => c - v[i])) < 0.02)) nodes.push(v); };
  const d = (a, b) => hypot(...a.map((c, i) => c - b[i])), side = 2 / hypot(1, t);
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if ([d(base[i], base[j]), d(base[j], base[k]), d(base[i], base[k])].some((x) => abs(x - side) > 0.01)) continue;
    // Every third corner of a grid of nine makes the pattern whose triangles are turned by 30 degrees.
    for (let a = 0; a <= N; a++) for (let c = 0; a + c <= N; c++) if ((a - c) % 3 === 0 && (a - (N - a - c)) % 3 === 0) add([0, 1, 2].map((m) => base[i][m] * a + base[j][m] * c + base[k][m] * (N - a - c)));
  }
  const struts = [];
  nodes.forEach((a, i) => { const near = nodes.map((q, j) => [d(a, q), j]).filter(([, j]) => j !== i).sort((p, q) => p[0] - q[0]).slice(0, 6), limit = near[2][0] * 1.32; for (const [far, j] of near) if (j > i && far < limit) struts.push([i, j]); });
  return { nodes: nodes.map(stand), struts };
}

/** Four shafts carry three round floors inside an open ball of struts with a light at every joint. */
function reunionTower(zero) {
  const b = onPlan(0, zero), { g } = b, TOP = 294.35, R = 18.8, MID = TOP - R, FOOT = 121, ROUGH = "concrete #b9b0a1", RIM = "metal #a9acae", PANE = "glass #4d5a63", ring = (r, h, n = 48) => round(r, h - zero, n);
  g.skin(ROUGH, [ring(6, FOOT), ring(6, 262)]);
  // The three elevator shafts, where the map has them.
  for (const [x, y] of [[9, -1.8], [-6.8, 5.8], [-5.1, -9.2]]) {
    const far = hypot(x, y), [e, n] = [x / far, y / far], q = (o, s, h) => [x + e * o - n * s, h - zero, -(y + n * o + e * s)], plan = [[1.9, -2.4], [1.9, 2.4], [-1.9, 2.4], [-1.9, -2.4]];
    g.skin(ROUGH, [FOOT, 264].map((h) => plan.map(([o, s]) => q(o, s, h))));
    for (let h = 150; h < 255; h += 26) g.bar(ROUGH, [e * 5, h - zero, -n * 5], [x, h - zero, -y], 1.6, 2.2);
  }
  g.skin("concrete #8e8a83", [ring(6.2, 259.5), ring(14.6, 265.8)], { cap: false });
  for (const [r0, r1, low, high] of [[14.6, 15.8, 265.8, 267], [16.3, 16.3, 271, 272.2], [15.9, 15.9, 276.2, 277.4], [14.9, 14.9, 281.1, 282.1]]) g.skin(RIM, [ring(r0, low), ring(r1, high)], { base: true });
  for (const [r, low, high] of [[14.6, 267, 271], [15.3, 272.2, 276.2], [14.2, 277.4, 281.1], [8.4, 282.1, 288.6]]) {
    g.skin(PANE, [ring(r, low), ring(r, high)], { cap: false });
    for (let i = 0; i < 48; i += 2) { const a = (i / 24) * PI; g.bar(RIM, [r * cos(a), low - zero, r * sin(a)], [r * cos(a), high - zero, r * sin(a)], 0.14); }
  }
  g.skin(RIM, [ring(8.8, 288.6), ring(8.8, 289.4)], { base: true });
  const { nodes, struts } = ball(), low = [...nodes].sort((p, q) => p[1] - q[1])[12][1] + 1e-6, kept = nodes.map(([, y]) => y > low), spot = ([x, y, z], r = R) => [x * r, y * r + MID - zero, z * r];
  // Struts thinner than this vanish from the light shape, and the ball with them.
  for (const [i, j] of struts) if (kept[i] && kept[j]) g.bar("metal #b4b7b9", spot(nodes[i]), spot(nodes[j]), 0.4);
  nodes.forEach((v, i) => {
    if (!kept[i]) return;
    const side = unit(abs(v[1]) > 0.95 ? [1, 0, 0] : [v[2], 0, -v[0]]), up = [v[1] * side[2] - v[2] * side[1], v[2] * side[0] - v[0] * side[2], v[0] * side[1] - v[1] * side[0]];
    const disc = (r, out) => Array.from({ length: 8 }, (_, k) => spot(v, R + out).map((c, m) => c + r * (cos((k / 4) * PI) * side[m] + sin((k / 4) * PI) * up[m]))).reverse();
    // A round metal plate with its light in the middle.
    const plate = disc(0.62, 0.12), light = disc(0.42, 0.3), mid = spot(v, R + 0.42), back = spot(v, R - 0.15);
    const facing = (mat, way, a, c, e) => (dot(cross(sub(c, a), sub(e, a)), v) * way > 0 ? g.tri(mat, a, c, e) : g.tri(mat, a, e, c));
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8;
      facing("metal #b4b7b9", 1, spot(v, R + 0.12), plate[k], plate[n]); facing("metal #8f9294", -1, back, plate[k], plate[n]); facing("lamp #fff1d6", 1, mid, light[k], light[n]);
    }
  });
  return g;
}

const MODELS = {
  "reunion-tower": { name: "Reunion Tower", building: "w1428779225", at: [32.775344, -96.808944], draw: reunionTower, notes: "The ball, its round floors and roofs are measured from the 2018 USGS laser scan. The scan shows only the tops, so the shafts stand where OpenStreetMap has them, and the floors' undersides, the struts' thickness and all colors are estimated. The ball has 256 lights here, and 259 as published." },
  "dallas-city-hall": { name: "Dallas City Hall", building: "w27129838", at: [32.77626, -96.79695], draw: cityHall, notes: "The outline, the roofs and the three stair towers are measured from the 2018 USGS laser scan. The front leans by the published 34 degrees. The window rows, the balcony and the colors are estimated from an openly licensed photo, and the back is simplified." },
  "fountain-place": { name: "Fountain Place", building: "w73213058", at: [32.78479, -96.802529], draw: fountainPlace, notes: "Every slope and edge is measured from the 2018 USGS laser scan. The open foot with its two corners follows OpenStreetMap, and the lobby and the colors are estimated." },
};

/** A model and its spot, standing on the ground of the finished map. */
export function drawn(id, groundAt) {
  const o = MODELS[id]; if (!o) throw new Error(`${id} isn't one of ${Object.keys(MODELS).join(", ")}.`);
  const at = o.at.map((v) => Math.round(v * 1e6) / 1e6);
  return { ...o, at, shape: o.draw(groundAt(at)) };
}

const [folder, ...names] = process.argv.slice(2);
function groundOf(f) {
  const { center } = JSON.parse(readFileSync(join(f, "place.json"), "utf8")), ground = groundFrom(JSON.parse(readFileSync(join(f, "scene.json"), "utf8")).hills), { to } = project(center);
  return ([lat, lon]) => ground(to({ lat, lon }));
}
if (folder === "--save") writeFileSync(names[1], glb(drawn(names[0], groundOf("places/us/dallas")).shape));
else if (folder) {
  const out = mkdtempSync(join(tmpdir(), "dallas-"));
  try {
    for (const id of names.length ? names : Object.keys(MODELS)) {
      const { name, building, at, shape: g, notes } = drawn(id, groundOf(folder)), file = join(out, `${id}.glb`);
      writeFileSync(file, glb(g));
      await addLandmark(folder, file, { id, name, building, at, by: "ttaegel", source: "https://www.usgs.gov/3d-elevation-program", license: "ODbL-1.0", credit: "US Geological Survey 3D Elevation Program", notes: `Drawn in code by site/scripts/art/dallas.mjs. ${notes}` }, console.log);
    }
  } finally { rmSync(out, { recursive: true }); }
}
