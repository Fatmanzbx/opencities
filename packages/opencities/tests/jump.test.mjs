import assert from "node:assert/strict";
import test from "node:test";
import { FALL, HIGH, JUMPS, launch } from "../src/engine/explore/jump.ts";

test("two and three jumps reach two and three times as high, whenever they are pressed", () => {
  for (const wait of [0.2, 1, 1.9, 3]) {
    let y = 0, top = 0;
    for (let n = 1; n <= JUMPS; n++) {
      const v = launch(y, n);
      top = y + (v * v) / (2 * FALL);
      assert.ok(Math.abs(top - n * HIGH) < 1e-9, `jump ${n} after ${wait} s reached ${top}`);
      y += v * wait - (FALL * wait * wait) / 2;
    }
  }
});
