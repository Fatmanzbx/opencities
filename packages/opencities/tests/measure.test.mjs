import assert from "node:assert/strict";
import { test } from "node:test";
import { area } from "../src/builder/geo.mjs";
import { shapeBridge } from "../src/builder/bridges.mjs";
import { cells, fromScan, liftDecks, towersOf } from "../src/builder/measure.mjs";
import { EMPTY } from "../src/builder/scan.mjs";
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

test("a raised road takes the scan's height, and passes straight under what hides it", () => {
  const half = 100, n = 200, bridge = new Int16Array(n * n).fill(EMPTY);
  // The road climbs from 10 m to 20 m going east. The scan can't see its middle.
  for (let r = 90; r < 110; r++) for (let c = 0; c < n; c++) if (c < 85 || c > 115) bridge[r * n + c] = 100 + c / 2;
  const deck = [10];
  for (let x = -160; x <= 160; x += 40) deck.push(x, 0, 60);
  assert.equal(liftDecks({ n, half, bridge }, [deck], () => 0), 1);
  const ups = deck.slice(1).filter((_, i) => i % 3 === 2).map((v) => v / 2);
  ups.forEach((v, i) => assert.ok(Math.abs(v - (11 + i)) <= 1, `${v} at ${i}`));
});

test("cable-stayed bridges hang from their towers", () => {
  const b = { type: "stayed", deck: 15, width: 38, color: "#ffffff", stays: 10, backStays: "middle", towers: [{ at: [42.36949, -71.06409], top: 100, deck: 20 }, { at: [42.36795, -71.06234], top: 91, deck: 10 }], ends: [[42.3702, -71.0649], [42.3673, -71.0617]] };
  const { beams } = shapeBridge(b, [42.358, -71.078], () => 0);
  assert.ok(beams.every((m) => m.slice(1).every(Number.isFinite)));
  assert.equal(Math.max(...beams.flatMap((m) => [m[4], m[7]])), 200);
  // Each tower has 10 cables on one side in the middle, and 20 on the other.
  assert.equal(beams.filter((m) => m[1] === 0.16).length, 60);
});

test("a scan that marks no roofs is told apart from one that does", async () => {
  const { sortedOut } = await import("../src/builder/measure.mjs");
  const EMPTY = -32768, ground = new Int16Array(7000).fill(100), none = new Int16Array(7000).fill(EMPTY), some = Int16Array.from(none, (v, k) => (k % 5 ? v : 300));
  assert.equal(sortedOut({ roof: none, ground }), false);
  // A few points marked by mistake don't make a scan a sorted one.
  none[0] = 300;
  assert.equal(sortedOut({ roof: none, ground }), false);
  assert.equal(sortedOut({ roof: some, ground }), true);
});

test("an indoor arena isn't an open stadium", async () => {
  const { hasRoof } = await import("../src/builder/scene.mjs");
  for (const sport of ["basketball;hockey", "ice_hockey"]) assert.equal(hasRoof({ sport }), true);
  for (const sport of [undefined, "baseball", "american_football;soccer", "field_hockey", "athletics;basketball"]) assert.equal(hasRoof({ sport }), false);
});
