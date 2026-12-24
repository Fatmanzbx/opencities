import assert from "node:assert/strict";
import { test } from "node:test";
import { area } from "../src/builder/geo.mjs";
import { cells, fromScan, towersOf } from "../src/builder/measure.mjs";
import { color } from "../src/builder/sections.mjs";

// A 40 by 40 meter block, in half meters, with a 20 by 20 meter tower in one corner.
const ring = [[0, 0], [80, 0], [80, 80], [0, 80]], points = [];
for (let x = 1; x < 80; x += 2) for (let y = 1; y < 80; y += 2) points.push([x, y, x < 40 && y < 40 ? 90 : 12]);

test("an outline covers its own square meters", () => {
  let count = 0;
  cells(ring, 100, 200, () => count++);
  assert.equal(count, 1600);
});

test("a tower on a wide base is found in the scan", () => {
  const read = fromScan(ring, points, 1600);
  assert.equal(read.low, 12);
  assert.equal(read.high, 90);
  const towers = towersOf(ring, points.filter((p) => p[2] >= read.line));
  assert.equal(towers.length, 1);
  assert.ok(Math.abs(Math.abs(area(towers[0])) - 400) < 60);
});

test("a building the scan barely saw keeps its old height", () => {
  assert.equal(fromScan(ring, points.slice(0, 100), 1600), null);
});

test("pure colors become daylight colors, and calm ones stay", () => {
  assert.equal(color("#97604e"), "#97604e");
  assert.notEqual(color("#ff0000"), "#ff0000");
  assert.equal(color("nonsense"), "");
});
