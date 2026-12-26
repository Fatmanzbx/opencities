import assert from "node:assert/strict";
import test from "node:test";
import { checkBuilding } from "../src/check.mjs";

const center = [47.6, -122.3], M = 1 / 111320, K = M / Math.cos((center[0] * Math.PI) / 180);
/** What the check says about the size of a square section with sides of this many meters. */
const small = (side) => {
  const outline = [[0, 0], [0, side], [side, side], [side, 0]].map(([n, e]) => [center[0] + n * M, center[1] + e * K]);
  const b = { id: "w1", name: "A", by: "someone", shapeSources: ["https://example.com/a"], sections: [{ outline, top: 5 }] };
  return JSON.stringify(checkBuilding(b, "w1.json", { center, outlines: new Map() })).includes("smaller than 0.02");
};

test("a section is refused below 0.02 square meters, not below 0.08", () => {
  assert.equal(small(0.13), true);
  assert.equal(small(0.15), false);
  assert.equal(small(0.25), false);
});
