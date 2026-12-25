import assert from "node:assert/strict";
import test from "node:test";
import { sceneryPlan } from "../src/engine/scenery-plan.ts";

test("only a usable scenery plan replaces whole-place trees and photos", () => {
  const plan = { made: "0123456789abcdef", trees: { "tree_0_-1": 60 }, photos: [8, 4, 8] };
  assert.equal(sceneryPlan(plan, true), plan);
  assert.equal(sceneryPlan(undefined, true), undefined);
  assert.equal(sceneryPlan(null, true), undefined);
  assert.equal(sceneryPlan(plan, false), undefined);
  const forest = { ...plan, photos: null };
  assert.equal(sceneryPlan(forest, false), forest);
  for (const bad of [
    { made: "../old" }, { trees: [] }, { trees: null }, { trees: { "../other": 6 } },
    { trees: { tree_2_0: 7 } }, { trees: { tree_2_0: -6 } }, { trees: { tree_2_0: 6e6 } },
    { detail: [-1] }, { detail: [16384] }, { detail: "bad" }, { photos: [8] }, { photos: [0, 4, 4] }, { photos: [2.5, 4, 4] }, { photos: [8, 8, 1000000] },
  ]) assert.equal(sceneryPlan({ ...plan, ...bad }, true), undefined);
});
