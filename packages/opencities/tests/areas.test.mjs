import assert from "node:assert/strict";
import { test } from "node:test";
import { ringsOf, sortInto } from "../src/builder/areas.mjs";

const p = (lon, lat) => ({ lon, lat }), way = (...geometry) => ({ type: "way", role: "outer", geometry });
const square = (x) => [way(p(x, 0), p(x + 0.01, 0), p(x + 0.01, 0.01)), way(p(x, 0), p(x, 0.01), p(x + 0.01, 0.01))];
test("a border in pieces becomes one ring, whichever way each piece runs", () => {
  assert.equal(ringsOf(square(0)).length, 1);
  assert.equal(ringsOf(square(0).slice(0, 1)).length, 0, "an open border holds nothing");
});
test("each building goes to the neighborhood around it", () => {
  const borders = [{ tags: { name: "六本木", "name:en": "Roppongi" }, members: square(0) }, { tags: { name: "赤坂" }, members: square(0.01) }], at = new Map([["w1", [500, 500]], ["w2", [1600, 500]], ["w3", [-500, 500]]]);
  assert.deepEqual(sortInto(borders, at, [0, 0], ["w1", "w2", "w3"]), [{ name: "六本木", en: "Roppongi", in: ["w1"] }, { name: "赤坂", in: ["w2"] }].sort((a, b) => a.name.localeCompare(b.name)));
});
