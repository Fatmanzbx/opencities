import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBorder } from "../src/check.mjs";

test("a border must be a real one, and around this city", () => {
  const border = { source: "https://www.openstreetmap.org/relation/170683", checked: "2026-12-24", rings: [[[39, -76], [39, -74], [41, -74], [41, -76]]] };
  assert.deepEqual(checkBorder(border, { center: [40, -75], reach: 3000 }), []);
  assert.match(checkBorder(border, { center: [33, -112], reach: 3000 })[0], /another city's/);
  assert.deepEqual(checkBorder(border, { center: [40, -73.995], reach: 3000 }), [], "just outside a ragged edge");
  assert.match(checkBorder({ ...border, source: "https://example.com" }, { center: [40, -75], reach: 3000 })[0], /OpenStreetMap/);
  assert.match(checkBorder({ ...border, rings: [[1, 2, 3]] }, { center: [40, -75], reach: 3000 })[0], /rings/);
});
