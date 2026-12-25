import assert from "node:assert/strict";
import { test } from "node:test";
import { paintOf, PRAGUE_PHOTO, shapeOf, spiresOf } from "../src/builder/prague.mjs";

// Rings are in half meters, and heights in decimeters.
const ring = [[0, 0], [40, 0], [40, 20], [0, 20]];
const spots = (up) => { const out = []; for (let x = 1; x < 40; x += 2) for (let y = 1; y < 20; y += 2) out.push([x, y, up(x, y)]); return out; };

test("a flat roof has a height and no rise", () => {
  const r = shapeOf(ring, spots(() => 123));
  assert.equal(r.rise, 0);
  assert.equal(r.eaves, 12.3);
});

test("a gable falls to its two long sides, and its ridge follows them", () => {
  const r = shapeOf(ring, spots((x, y) => 100 + 6 * (10 - Math.abs(y - 10))));
  assert.equal(r.kind, 3);
  assert.equal(r.across, 0);
  assert.ok(r.rise > 3 && r.rise < 6);
});

test("a house around a courtyard never becomes one big gable", () => {
  assert.equal(shapeOf(ring, spots((x, y) => 100 + 6 * (10 - Math.abs(y - 10))), { yards: true }).kind, 5);
});

test("a low wing in the yard doesn't pull the house down", () => {
  const r = shapeOf(ring, spots((x) => (x < 30 ? 180 : 40)));
  assert.equal(r.eaves + r.rise, 18);
});

test("slate in the shade is blue, and only copper is green", () => {
  assert.match(paintOf([170, 110, 90]), /^#(7d4a3a|94553f|a65f45|b56b4e)$/);
  assert.match(paintOf([120, 160, 145]), /^#(6f9484|86aa98)$/);
  assert.match(paintOf([80, 100, 104]), /^#(565a5e|6e7174|878989|a5a5a2)$/);
});

test("a spire is found over a roof, and a long ridge isn't one", () => {
  const out = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 20; r++) { const d = Math.max(Math.abs(c - 6), Math.abs(r - 6)); out.push([c, r, d < 4 ? 400 - d * 60 : r === 15 ? 260 : 100]); }
  const found = spiresOf(out, 170);
  assert.equal(found.length, 1);
  assert.equal(found[0].top, 40);
  assert.equal(found[0].shape, "pyramidal");
});

test("photos are asked for exactly where they are", () => {
  const box = new URL(PRAGUE_PHOTO.at([14.4, 50.08, 14.41, 50.09], 512)).searchParams.get("bbox").split(",").map(Number);
  assert.deepEqual(box, [14.4, 50.08, 14.41, 50.09]);
});
