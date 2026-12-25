import assert from "node:assert/strict";
import { test } from "node:test";
import { pieceOf } from "../src/builder/overture.mjs";

const square = [[-71.31, -41.13], [-71.309, -41.13], [-71.309, -41.129], [-71.31, -41.129], [-71.31, -41.13]];
const row = (datasets, more = {}) => ({ sources: datasets.map((dataset) => ({ dataset })), geometry: { type: "Polygon", coordinates: [square] }, ...more });

test("Overture's houses come from Microsoft or Google, never from the map itself", () => {
  const q = pieceOf(row(["Google Open Buildings"]));
  assert.equal(q.found, "Google");
  assert.equal(q.ring.length, 4);
  assert.equal(q.main, true);
  assert.equal("m" in q, false);
  assert.equal(pieceOf(row(["Microsoft ML Buildings"])).found, "Microsoft");
  assert.equal(pieceOf(row(["OpenStreetMap"])), null);
  assert.equal(pieceOf(row(["OpenStreetMap", "Microsoft ML Buildings"])), null);
  assert.equal(pieceOf(row(["Esri Community Maps"])), null);
  assert.equal(pieceOf(row(["Google Open Buildings"], { is_underground: true })), null);
});

test("a height is kept only when it is a likely one, and the largest part of a group is the outline", () => {
  assert.equal(pieceOf(row(["Google Open Buildings"], { height: 7.26 })).m, 7.3);
  for (const height of [0, 1, 900, null]) assert.equal("m" in pieceOf(row(["Google Open Buildings"], { height })), false);
  const small = [[-71.3, -41.1], [-71.2999, -41.1], [-71.2999, -41.0999], [-71.3, -41.1]];
  const q = pieceOf({ sources: [{ dataset: "Microsoft ML Buildings" }], geometry: { type: "MultiPolygon", coordinates: [[small], [square]] } });
  assert.equal(q.ring.length, 4);
  assert.deepEqual(q.ring[0], square[0]);
});
