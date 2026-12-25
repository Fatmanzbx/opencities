import assert from "node:assert/strict";
import { test } from "node:test";
import { groundFrom, knownBridges } from "../src/builder/bridges.mjs";
import { project, simplify } from "../src/builder/geo.mjs";
import { cornersOf, coverOf, heightsAlong, heldBy, isOpen, placeModel, replacedBy, roadsOver } from "../src/builder/models.mjs";
import { layOut, levels } from "../src/builder/roads.mjs";
import { buildScene } from "../src/builder/scene.mjs";
import { clipLine } from "../src/builder/shapes.mjs";
import { checkModel, lowestOf } from "../src/check.mjs";
import { solidsOf } from "../src/engine/pick.ts";

// Points are written in meters east and north of the center.
const center = [40, -75], p = project(center), at = (x, y) => { const q = p.from([x * 2, y * 2]); return [q.lat, q.lon]; };
const ring = (x, y, w) => [[x, y], [x + w, y], [x + w, y + w], [x, y + w], [x, y]].map(([a, b]) => p.from([a * 2, b * 2]));
const block = (id, x, y, w, tags = {}) => ({ type: "way", id, tags: { building: "yes", height: "9", name: `Block ${id}`, ...tags }, geometry: ring(x, y, w) });
// A pyramid 20 m wide and 30 m tall, in decimeters, each corner counted from the one before.
const points = [[-100, 0, -100], [100, 0, -100], [100, 0, 100], [-100, 0, 100], [0, 300, 0]];
const corners = points.flatMap((c, i) => c.map((v, j) => v - (points[i - 1]?.[j] ?? 0)));
const model = { id: "old-hall", name: "Old Hall", building: "w1", by: "someone", at: at(10, 10), source: "https://example.org/shapes/hall", license: "MIT", replaces: ["w2"], notes: "Simplified.", corners, faces: [["#cdc3b1", "stone", 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]] };
const map = () => ({ buildings: [block(1, 0, 0, 20), block(2, 30, 0, 10), block(3, 60, 0, 20)], parts: [], ground: [] });
const build = (models) => buildScene({ center, reach: 1000, kind: "city", map: map(), models });

test("contributed models are checked", () => {
  const about = { center, reach: 1000, outlines: new Map([["w1", []], ["n7", []]]) }, check = (change) => checkModel({ ...model, ...change }, "old-hall.json", about).join("; ");
  assert.equal(check({}), "");
  assert.match(check({ license: "All rights reserved" }), /license/);
  assert.match(check({ source: "https://maps.google.com/x" }), /can't be maps\.google\.com/);
  assert.match(check({ building: "w9" }), /map id on this map/);
  assert.equal(check({ building: "n7" }), "", "a landmark the map counts as a node, not a building");
  assert.match(check({ at: at(5000, 0) }), /outside this map/);
  assert.match(check({ notes: undefined }), /notes/);
  assert.match(check({ faces: [["#cdc3b1", "stone", 0, 1, 9]] }), /in threes/);
  assert.match(check({ faces: [["#cdc3b1", "marble", 0, 1, 4]] }), /must be plain/);
  assert.match(check({ corners: [0, 9000, 0, 1, 0, 0, 0, 0, 1], faces: [["#cdc3b1", "stone", 0, 1, 2]] }), /taller/);
  assert.match(check({ corners: corners.slice(1) }), /three for each/);
  assert.match(check({ road: { height: 12 } }), /road/);
  const road = { height: 12, width: 16, ends: [at(-50, 0), at(50, 0)] };
  assert.equal(check({ road: { ...road, along: [[...at(-50, 0), 12], [...at(50, 0), 13]] } }), "");
  assert.match(check({ road: { ...road, along: [at(-50, 0), at(50, 0)] } }), /along/);
  assert.match(check({ script: "x" }), /isn't a field/);
});

test("a bridge's road is counted from the city's lowest ground, not from the sea", () => {
  assert.equal(lowestOf(undefined), 0);
  assert.equal(lowestOf({ steps: [2200, -52, 300] }), 214.8);
  const check = (h, low) => checkModel({ ...model, road: { height: h, width: 16, ends: [at(-50, 0), at(50, 0)], along: [[...at(-50, 0), h], [...at(50, 0), h]] } }, "old-hall.json", { center, reach: 1000, outlines: new Map([["w1", []]]), low });
  assert.deepEqual(check(235, 214.8), []);
  // Too high over the river, under the ground, and an inland height on a map by the sea.
  for (const [h, low] of [[415, 214.8], [12, 214.8], [235, 0]]) assert.equal(check(h, low).length, 2);
});

test("a model takes the place of its blocks and leaves the rest", () => {
  const ids = ({ scene }) => [...scene.buildings.map((b) => b[0]), ...scene.parts.map((q) => q[9])].filter(Boolean).sort();
  assert.deepEqual(ids(build([])), ["w1", "w2", "w3"]);
  const made = build([model]);
  assert.deepEqual(ids(made), ["w3"]);
  assert.equal(made.scene.models.length, 1);
  assert.equal(made.scene.models[0].id, "w1");
  assert.equal(made.facts.w1.name, "Old Hall");
  assert.equal(made.facts.w1.height, undefined, "9 m is the block's height, not the landmark's");
  assert.equal(made.facts.w3.height, 9);
});

test("a model of one wing keeps the rest of its building's facts and covers only its own ground", () => {
  assert.ok(!replacedBy([{ ...model, partly: true }]).has("w1"));
  const over = coverOf(model, center);
  assert.ok(over([20, 20]) && !over([80, 20]));
});

test("a model stands on the ground", () => {
  const placed = placeModel(model, center, () => 12), up = cornersOf(placed).map((c) => c[1]);
  assert.equal(placed.foot, 120);
  assert.equal(Math.max(...up), 420);
  assert.ok(Math.min(...up) <= 120);
  assert.equal(groundFrom(null)([0, 0]), 0);
});

test("a road runs level through the towers of a contributed bridge", () => {
  const road = { height: 13, width: 16, ends: [at(-160, 0), at(160, 0)] }, known = knownBridges(roadsOver([{ road }]), p);
  const way = (id, tags, ...xs) => ({ id, tags: { highway: "primary", ...tags }, nodes: xs, geometry: xs.map((x) => p.from([x * 2, 0])) });
  const passage = { tunnel: "building_passage" }, over = { bridge: "yes", layer: "1" };
  const ways = [way(1, {}, -900, -150), way(2, over, -150, -45), way(3, passage, -45, -35), way(4, over, -35, 35), way(5, passage, 35, 45), way(6, over, 45, 150), way(7, {}, 150, 900)];
  assert.ok(isOpen(ways[2], known, p) && !isOpen(ways[2], [], p), "only on a contributed bridge");
  assert.ok(!isOpen(way(8, { tunnel: "yes" }, -45, -35), known, p));
  const r = levels(ways.filter((w) => isOpen(w, known, p)), { to: (q) => p.to(q).map((v) => v / 2), ground: ([x]) => (Math.abs(x) < 100 ? 4 : 9), wet: ([x]) => Math.abs(x) < 100, known });
  const middle = r.lines.flatMap((l) => l.path).filter((v) => Math.abs(r.V[v].x) < 45).map((v) => r.h[v]);
  assert.ok(middle.length > 4 && middle.every((v) => Math.abs(v - 13) < 0.5), String(middle));
});

test("people walk through a contributed bridge, and can still tap it", () => {
  const road = { height: 13, width: 16, ends: [at(-160, 0), at(160, 0)] }, solids = (m, all) => solidsOf({ buildings: [], models: [placeModel(m, center, () => 0)] }, () => 0, all).length;
  assert.deepEqual([solids({ ...model, road }, false), solids({ ...model, road }, true)], [1, 0]);
  assert.deepEqual([solids(model, false), solids(model, true)], [1, 1]);
});

test("sections drawn from Google's pictures are left out, with the rest of that building's sections", () => {
  const part = (id, x, tags) => ({ type: "way", id, tags: { "building:part": "yes", height: "12", ...tags }, geometry: ring(x, 0, 10) }), wide = { ...block(1, 0, 0, 20), geometry: [[0, 0], [20, 0], [20, 10], [0, 10], [0, 0]].map(([a, b]) => p.from([a * 2, b * 2])) };
  const made = (tags) => buildScene({ center, reach: 1000, kind: "city", map: { buildings: [wide], parts: [part(8, 0, {}), part(9, 10, tags)], ground: [] }, models: [] }).scene;
  assert.equal(made({ note: "measured on site" }).parts.filter((q) => q[9] === "w1").length, 2);
  for (const tags of [{ note: "lähde googlen kuvat" }, { source: "Google Earth" }]) {
    const scene = made(tags);
    assert.equal(scene.parts.length, 0);
    assert.deepEqual(scene.buildings.map((b) => b[0]), ["w1"]);
  }
});

test("a bridge's measured heights carry the map's road, and its own piers replace the map's posts", () => {
  const road = { height: 20, width: 20, ends: [at(-150, 0), at(150, 0)], along: [[...at(-250, 0), 12], [...at(-150, 0), 18], [...at(0, 0), 20], [...at(150, 0), 18], [...at(250, 0), 12]] }, models = [{ road }];
  // Without measured heights nothing changes, so no other bridge is touched.
  assert.equal(heightsAlong([{ road: { ...road, along: undefined } }, {}], p), undefined);
  assert.deepEqual(roadsOver(models), []);
  const up = heightsAlong(models, p), held = heldBy(models, p);
  assert.ok(Math.abs(up(75, 4) - 19) < 0.05);
  assert.equal(up(75, 14), undefined);
  assert.equal(up(300, 0), undefined);
  assert.ok(held(100, 0) && !held(200, 0) && !held(100, 14));
  const way = (points, tags = {}) => ({ type: "way", tags: { highway: "primary", ...tags }, nodes: points.map(String), geometry: points.map(([x, y]) => p.from([x * 2, y * 2])) });
  const ways = [way([[-900, 0], [-250, 0]]), way([[-250, 0], [250, 0]], { bridge: "yes", layer: "1" }), way([[250, 0], [900, 0]])];
  const solved = levels(ways, { to: (q) => p.to(q).map((v) => v / 2), seen: up }), over = solved.lines.find((l) => l.bridge);
  for (const v of over.path) if (Math.abs(solved.V[v].x) < 150) assert.ok(Math.abs(solved.h[v] - up(solved.V[v].x, 0)) < 0.3);
  const lay = (more) => layOut(solved, { wet: () => false, h: 4200, clip: clipLine, simplify, ...more }).posts.map(([x]) => Math.abs(x / 2));
  assert.ok(lay({}).some((x) => x < 150));
  assert.ok(lay({ held }).length > 0 && lay({ held }).every((x) => x >= 149));
});
