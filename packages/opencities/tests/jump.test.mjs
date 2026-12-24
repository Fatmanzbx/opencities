import assert from "node:assert/strict";
import test from "node:test";
import { CEILING, ceilingOf, DIVE, diveOf, FALL, hoverOf, HIGH, JUMPS, launch, reachOf } from "../src/engine/explore/jump.ts";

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
test("hovering stays still in midair until someone leans forward, and hardly falls", () => {
  assert.equal(hoverOf(0).ahead, 0);
  assert.equal(hoverOf(0).sink, 0);
  for (const nose of [0.25, 0.5, 1]) { const { ahead, sink } = hoverOf(nose); assert.ok(ahead > 0 && sink > 0 && sink < 1.5 && ahead / sink > 50); }
  assert.ok(hoverOf(1).ahead > hoverOf(0.5).ahead && hoverOf(-1).ahead < 0 && hoverOf(-1).ahead > -20);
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

test("diving comes down from the ceiling in about ten seconds, and never slows a faster fall", () => {
  let y = CEILING, rising = -0.5, time = 0;
  while (y > 0) { rising = diveOf(rising, 1 / 60); y += rising / 60; time += 1 / 60; assert.ok(rising >= -DIVE); }
  assert.ok(time > 8 && time < 13, `${time}`);
  assert.ok(diveOf(-150, 1 / 60) < -150);
  // Also on the way up.
  let up = 40; for (let i = 0; i < 30; i++) up = diveOf(up, 1 / 60);
  assert.ok(up < 0, `${up}`);
});

test("places without big mountains keep the usual ceiling", () => {
  assert.equal(ceilingOf(0, 0), CEILING);
  assert.equal(ceilingOf(280, 5), CEILING);
  assert.equal(reachOf(JUMPS, CEILING), 530);
});
test("from the foot of a mountain, ten jumps get about halfway, more clear the top, and diving still takes about ten seconds", () => {
  for (const [highest, from] of [[2700, 1200], [8849, 5364]]) {
    const ceiling = ceilingOf(highest, from), top = (up, n) => up + launch(up, n, ceiling) ** 2 / (2 * FALL);
    assert.equal(ceiling, highest + 300 - from);
    assert.deepEqual([1, 2, 3].map((n) => reachOf(n, ceiling)), [HIGH, 2 * HIGH, 3 * HIGH]);
    let y = 0, n = 0;
    while (n < JUMPS) y = top(y, ++n);
    assert.ok(y > ceiling * 0.5 && y < ceiling * 0.56, `${y}`);
    while (from + y < highest) y = top(y, ++n);
    assert.ok(n < 17, `${n} jumps`);
    while (n < 200) y = top(y, ++n);
    assert.ok(y > ceiling - 1 && y < ceiling + 40, `${y}`);
    let rising = 0, time = 0;
    for (let up = ceiling; up > 0; time += 1 / 60) { rising = diveOf(rising, 1 / 60, ceiling); up += rising / 60; }
    assert.ok(time > 8 && time < 13, `${time}`);
  }
});
