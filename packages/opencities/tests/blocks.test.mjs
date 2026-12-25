import assert from "node:assert/strict";
import { test } from "node:test";
import { betweenStreets, grain, mergeHouses, outlineOf } from "../src/builder/blocks.mjs";
import { area, inside } from "../src/builder/geo.mjs";
import { buildScene } from "../src/builder/scene.mjs";
import { deckGeometry } from "../src/engine/hills.ts";
import { partGeometry } from "../src/engine/parts.ts";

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

test("a jagged row of houses gives a block with few corners", () => {
  const rings = [0, 1, 2, 3, 4, 5].map((i) => box(i * 20, i % 2 ? 6 : 0, 20)), out = outlineOf(rings);
  assert.equal(out.length, 1);
  assert.ok(out[0].length <= 6, `${out[0].length} corners`);
});

test("raised roads and flat roofs store each corner once", () => {
  const road = deckGeometry([[8, 0, 0, 20, 200, 0, 20, 400, 40, 20]], "#666666", [""]);
  assert.equal(road.attributes.position.count, (road.index.count / 6) * 4);
  const ring = Array.from({ length: 12 }, (_, i) => [Math.round(60 * Math.cos(i * Math.PI / 6)), Math.round(60 * Math.sin(i * Math.PI / 6))]);
  const roof = partGeometry([[30, 0, 0, 0, 0, 4, "", "", 1, "w1", ...ring.flat()]], () => 0, () => 0), up = roof.attributes.normal;
  assert.equal(Array.from({ length: up.count }, (_, i) => up.getY(i)).filter((y) => y === 1).length, ring.length);
});

test("houses that another map adds stay apart where there is room, and are joined where there isn't", () => {
  // Four houses of 12 m, 2 m apart, a little north of the center.
  const M = 1 / 111320, house = (i) => ({ m: 4, ring: [[i * 14, 100], [i * 14 + 12, 100], [i * 14 + 12, 112], [i * 14, 112]].map(([x, y]) => [x * M, y * M]) });
  const built = (most) => buildScene({ center: [0, 0], reach: 1000, kind: "city", map: { buildings: [], parts: [], ground: [] }, more: [0, 1, 2, 3].map(house), most });
  const apart = built(4);
  assert.equal(apart.scene.buildings.length, 4);
  assert.deepEqual([apart.counts.drawn, apart.counts.recorded, apart.counts.guessed, apart.counts.joined], [4, 4, 0, undefined]);
  const joined = built(3);
  assert.ok(joined.scene.buildings.length < 4, `${joined.scene.buildings.length}`);
  assert.equal(joined.counts.joined, 4);
});
