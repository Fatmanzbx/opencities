import assert from "node:assert/strict";
import { test } from "node:test";
import { betweenStreets, grain, mergeHouses, outlineOf } from "../src/builder/blocks.mjs";
import { area, inside } from "../src/builder/geo.mjs";

const box = (x, y, w, d = w) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]], turn = (r, a) => r.map(([x, y]) => [Math.round(x * Math.cos(a) - y * Math.sin(a)), Math.round(x * Math.sin(a) + y * Math.cos(a))]);

test("a row of houses becomes one block of about the same size", () => {
  for (const a of [0, 0.4, 1.2]) {
    const rings = [0, 1, 2, 3].map((i) => turn(box(i * 22, 0, 20), a)), out = outlineOf(rings);
    assert.equal(out.length, 1);
    assert.ok(out[0].length <= 8, `${out[0].length} corners`);
    assert.ok(Math.abs(area(out[0]) - 430) < 70, `${area(out[0])}`);
    assert.ok(Math.abs(Math.sin(2 * (grain(rings) - a))) < 0.1);
  }
});

test("blocks never cross a street", () => {
  const street = [[0, -200], [0, 200]], piece = betweenStreets([street], 200);
  assert.notEqual(piece([-50, 0]), piece([50, 0]));
  assert.equal(piece([0, 0]), -1);
  const houses = [-46, -24, 6, 28].map((x) => ({ ring: box(x, 0, 18), height: x < 0 ? 6 : 9 })), out = mergeHouses(houses, [street], 200, 1);
  assert.equal(out.length, 2);
  assert.deepEqual(out.map((b) => b.height).sort(), [6, 9]);
  assert.ok(out.every((b) => !inside([0, 9], b.ring)));
});
