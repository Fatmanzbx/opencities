import assert from "node:assert/strict";
import test from "node:test";
import { bareGround, levelWater, tallSpots, wideWater } from "../src/builder/bare.mjs";
import { needsBare } from "../src/builder/records.mjs";
import { fewLawns, leaveOut } from "../src/builder/scene.mjs";
import { roofColor, rowOf, underside } from "../src/builder/sections.mjs";

const across = 61, half = 960, cell = 32, center = [1.3, 103.8], kx = 111320 * Math.cos((1.3 * Math.PI) / 180);
const at = (x, y) => Math.round((half - y) / cell) * across + Math.round((x + half) / cell);
const grid = (f) => Array.from({ length: across * across }, (_, k) => f((k % across) * cell - half, half - Math.floor(k / across) * cell));
const spot = (x, y, m) => [center[1] + x / kx, center[0] + y / 111320, m];

test("a false hill under towers goes, and a real hill without towers stays as it was", () => {
  const up = grid((x, y) => 5 + 60 * Math.exp(-((x + 500) ** 2 + y ** 2) / 90 ** 2) + 80 * Math.exp(-((x - 500) ** 2 + y ** 2) / 150 ** 2));
  const bare = bareGround(up, across, half, center, [spot(-500, 0, 200), spot(-440, 40, 150)]);
  assert.ok(up[at(-500, 0)] > 55);
  assert.ok(bare[at(-500, 0)] < 12, `the false hill is still ${bare[at(-500, 0)]} m`);
  assert.equal(bare[at(500, 0)], up[at(500, 0)]);
  assert.ok(bare.every(Number.isFinite));
});

test("a tower counts by its sections too, and low houses never do", () => {
  const geometry = [{ lat: 1, lon: 2 }, { lat: 1, lon: 2.002 }];
  assert.equal(tallSpots([{ tags: { height: "4" }, geometry }, { tags: { "building:levels": "2" }, geometry }]).length, 0);
  assert.deepEqual(tallSpots([{ tags: { height: "0", "building:levels": "50" }, geometry }])[0], [2.001, 1, 170]);
});

test("in Warsaw only towers are taken out of the ground, so the Old Town keeps its slope", () => {
  const geometry = [{ lat: 1, lon: 2 }, { lat: 1, lon: 2.002 }], house = { tags: { height: "18" }, geometry }, tower = { tags: { height: "60" }, geometry };
  const least = needsBare([52.24, 21.011]);
  assert.equal(least, 40);
  assert.ok(tallSpots([house]).length > 0);
  assert.equal(tallSpots([house], least).length, 0);
  assert.ok(tallSpots([tower], least).length > 0);
  assert.equal(needsBare([1.3, 103.8]), true);
  assert.equal(needsBare([48.8566, 2.3522]), false);
});

test("a deck across tower tops starts where the map says it does", () => {
  assert.equal(underside({ min_height: "193" }, 207), 193);
  assert.equal(underside({ "building:min_level": "3" }, 40).toFixed(1), "10.2");
  assert.equal(underside({}, 30), 0);
  // A mistake on the map must not turn a building upside down.
  assert.equal(underside({ min_height: "36" }, 13), 0);
});

test("pure red roofs are clay tiles, and other colors stay", () => {
  assert.equal(roofColor("#ff3333"), "#a5654c");
  assert.equal(roofColor("#ae5852"), "#ae5852");
  assert.equal(roofColor(undefined), "");
});

test("an unfinished tower leaves with the sections inside it", () => {
  const box = (x, y, w) => [[0, 0], [w, 0], [w, w], [0, w], [0, 0]].map(([a, b]) => ({ lon: x + a, lat: y + b }));
  const map = { buildings: [{ type: "way", id: 1, geometry: box(0, 0, 4) }, { type: "way", id: 2, geometry: box(9, 0, 4) }], parts: [{ geometry: box(1, 1, 1) }, { geometry: box(10, 1, 1) }] };
  leaveOut(map, ["w1"]);
  assert.deepEqual(map.buildings.map((b) => b.id), [2]);
  assert.equal(map.parts.length, 1);
});

test("a metal tower with floors has windows, and a metal spire has none", () => {
  const ring = [[0, 0], [60, 0], [60, 60], [0, 60]];
  assert.equal(rowOf({ "building:material": "metal", "building:levels": "50" }, ring, 200)[5], 0);
  assert.equal(rowOf({ "building:material": "metal" }, ring, 200, 150)[5], 3);
});

test("a reservoir lies level, and its shore keeps its height", () => {
  const up = grid((x, y) => 2 + 6 * Math.abs(Math.sin(x / 90)) + (y > 600 ? 9 : 0)), box = [[-400, -400], [400, -400], [400, 400], [-400, 400], [-400, -400]].map(([x, y]) => [center[1] + x / kx, center[0] + y / 111320]);
  const flat = levelWater(up, across, half, center, [box]);
  assert.equal(flat[at(0, 0)], flat[at(300, -200)]);
  assert.equal(flat[at(0, 800)], up[at(0, 800)]);
});

test("only water of 10 hectares or more counts as wide, whichever way it is drawn", () => {
  const lake = (w) => [[0, 0], [w, 0], [w, w], [0, w], [0, 0]].map(([x, y]) => ({ lon: center[1] + x / kx, lat: center[0] + y / 111320 })), tags = { natural: "water" };
  assert.equal(wideWater([{ tags, geometry: lake(330) }, { tags, geometry: lake(330).reverse() }], center).length, 2);
  assert.equal(wideWater([{ tags, geometry: lake(300) }, { tags: { natural: "wood" }, geometry: lake(900) }], center).length, 0);
});

test("a river and the bay it runs into share one level", () => {
  const box = (x0, x1) => [[x0, -200], [x1, -200], [x1, 200], [x0, 200], [x0, -200]].map(([x, y]) => [center[1] + x / kx, center[0] + y / 111320]);
  const flat = levelWater(grid((x) => (x < 0 ? 9 : 1)), across, half, center, [box(-600, 0), box(0, 600)]);
  assert.equal(flat[at(-300, 0)], 1);
  assert.equal(flat[at(300, 0)], 1);
});

test("small lawns far from the center go only when a city has too many", () => {
  // Corners are in half meters, so this is a square lawn of `side` meters, `far` meters east of the center.
  const lawn = (far, side) => [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => [far * 2 + x * side, y * side]);
  const near = lawn(500, 12), small = lawn(5000, 12), large = lawn(5000, 40);
  assert.equal(fewLawns([near, small, large]).length, 3);
  assert.deepEqual(fewLawns([near, small, large], 12000), [near, large]);
});
