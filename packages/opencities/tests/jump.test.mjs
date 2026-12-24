import assert from "node:assert/strict";
import test from "node:test";
import { CEILING, FALL, glideOf, HIGH, JUMPS, launch, reachOf } from "../src/engine/explore/jump.ts";

test("every jump reaches its full height, whenever it is pressed", () => {
  for (const wait of [0.2, 1, 1.9, 3]) {
    let y = 0, top = 0;
    for (let n = 1; n <= JUMPS; n++) {
      const v = launch(y, n);
      top = y + (v * v) / (2 * FALL);
      assert.ok(Math.abs(top - reachOf(n)) < 1e-9, `jump ${n} after ${wait} s reached ${top}`);
      y += v * wait - (FALL * wait * wait) / 2;
    }
  }
});
test("two and three jumps go two and three times as high, and later ones add more and more", () => {
  assert.deepEqual([1, 2, 3].map(reachOf), [HIGH, 2 * HIGH, 3 * HIGH]);
  for (let n = 4; n <= JUMPS; n++) assert.ok(reachOf(n) - reachOf(n - 1) > reachOf(n - 1) - reachOf(n - 2));
  assert.ok(reachOf(JUMPS) > 500);
});
test("gliding always goes much farther than it drops, and a dive is the fastest", () => {
  for (const nose of [-1, -0.5, 0, 0.5, 1]) { const { ahead, sink } = glideOf(nose); assert.ok(sink > 0 && ahead / sink > 2.5); }
  assert.ok(glideOf(1).ahead > glideOf(0).ahead && glideOf(0).ahead > glideOf(-1).ahead);
});
test("jumps never run out, even for someone who has fallen a long way, and stop at the ceiling", () => {
  const top = (up, n) => up + launch(up, n) ** 2 / (2 * FALL);
  for (const n of [11, 25, 200]) {
    assert.ok(top(3, n) >= reachOf(JUMPS) - 1e-9);
    assert.ok(top(600, n) > 650);
  }
  let y = 0;
  for (let n = 1; n < 300; n++) y = top(y, n);
  assert.ok(y > CEILING - 1 && y < CEILING + 40, `reached ${y}`);
});
