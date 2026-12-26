import assert from "node:assert/strict";
import test from "node:test";
import { LATE, nearestOf, trackOf, apart, edgeOf } from "../src/engine/explore/track.ts";

const step = (x, more = {}) => ({ x, y: 0, z: 0, turn: 0, air: false, hover: false, ...more });

test("steps 4 times a second become smooth movement", () => {
  const t = trackOf(step(0), 0);
  let last = -Infinity, sent = 1;
  for (let now = 0; now < 4; now += 1 / 60) {
    while (sent * 0.25 <= now) { t.add(step(sent * 2.5), sent * 0.25); sent++; }
    const p = t.at(now);
    assert.ok(p.x >= last - 1e-9, "never backward");
    if (now > 1) assert.ok(p.x - last > 0.1 && p.x - last < 0.25, `even steps, not ${p.x - last}`), assert.ok(Math.abs(p.speed - 10) < 0.5, `${p.speed}`);
    last = p.x;
  }
  assert.equal(t.at(10).x, (sent - 1) * 2.5, "stops where they stopped");
  assert.equal(t.at(10).speed, 0);
});
test("someone who stood still doesn't slide when they go on", () => {
  const t = trackOf(step(0), 0);
  t.add(step(3), 60);
  assert.equal(t.at(59.9).x, 0);
  assert.ok(t.at(60 + LATE - 0.125).x > 1 && t.at(60 + LATE - 0.125).x < 2);
  assert.equal(t.at(61).x, 3);
});
test("someone who went far at once is simply there", () => {
  const t = trackOf(step(0), 0);
  t.add(step(5000), 0.25);
  assert.equal(t.at(0.26).x, 5000);
});
test("turning takes the short way", () => {
  const t = trackOf(step(0, { turn: 3.1 }), 0);
  t.add(step(0, { turn: 3.1 }), 1); t.add(step(0, { turn: -3.1 }), 1.25);
  const p = t.at(1.125 + LATE);
  assert.ok(Math.abs(Math.abs(p.turn) - Math.PI) < 0.02, `${p.turn}`);
});
test("the nearest people are drawn, and only a few cars", () => {
  const one = (who, far, shown = false, car = false) => ({ who, far, shown, car });
  assert.deepEqual(nearestOf([one("a", 30), one("b", 10), one("c", 20), one("d", 500)], 2, 400, 4), ["b", "c"]);
  assert.deepEqual(nearestOf([one("a", 20, true), one("b", 19)], 1, 400, 4), ["a"], "nobody flickers");
  assert.deepEqual(nearestOf([one("a", 1, false, true), one("b", 2, false, true), one("c", 3)], 3, 400, 1), ["a", "c"]);
  assert.deepEqual(nearestOf([one("a", 430, true), one("b", 430)], 3, 400, 1), ["a"]);
});
test("an arrow points to whoever is out of view", () => {
  const see = (x, y, z) => edgeOf(x, y, z, 0.6, 0.34);
  assert.equal(see(0, 0, -50), null);
  assert.equal(see(0, 0, -5000), null);
  const right = see(100, 0, -10), left = see(-100, 0, -10), behind = see(5, 0, 50), exact = see(0, 0, 50);
  assert.ok(right.x > 0.9 && Math.abs(right.turn) < 0.01);
  assert.ok(left.x < -0.9 && Math.abs(Math.abs(left.turn) - Math.PI) < 0.01);
  assert.ok(behind.x > 0.9 && exact.x > 0.9);
  assert.ok(see(0, -100, -10).turn < -1.5);
  for (let a = 0; a < 6.3; a += 0.1) for (const y of [-300, 0, 300]) { const e = see(Math.sin(a) * 100, y, Math.cos(a) * 100); if (e) assert.ok(Math.abs(e.x) < 0.97 && e.y > -0.43 && e.y < 0.31, `${a} ${y}`); }
});
test("names at the edge stay apart", () => {
  const ys = apart([0, 0.01, 0, -0.4], 0.1).sort((a, b) => a - b);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] > 0.0999);
  assert.ok(ys[0] >= -0.4201);
  assert.deepEqual(apart([0.2, -0.2], 0.1), [0.2, -0.2]);
});
