import assert from "node:assert/strict";
import test from "node:test";
import { worldOf } from "../src/engine/explore/collide.ts";
import { driveOf } from "../src/engine/explore/drive.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { thingsOf } from "../src/engine/explore/things.ts";
import { clearAhead, lanesOf, moveCars } from "../src/engine/traffic.ts";

const flat = () => 0, none = roadsOf([]);
const bodyOf = (things) => { const w = worldOf([], flat, []); return { ...w, push(p, r, t) { const a = things.push(p, r, t), b = w.push(p, r, t); return a || b; } }; };
test("a trunk stops someone, who can walk around it, and jump over it", () => {
  const things = thingsOf(flat, none), at = { x: 0.1, y: 0, z: -3 };
  // One tree 10 meters tall at 0, 0.
  things.plant(new Int16Array([0, 0, 100]));
  for (let i = 0; i < 60; i++) { at.z += 0.1; things.push(at, 0.35, 1.8); assert.ok(Math.hypot(at.x, at.z) > 0.55, `${at.x} ${at.z}`); }
  assert.ok(at.z > 2, `${at.z}`);
  assert.equal(things.push({ x: 0, y: 6, z: 0 }, 0.35, 1.8), false);
});
test("a tree recorded in the middle of a road isn't in the way", () => {
  const things = thingsOf(flat, roadsOf([[12, -200, 0, 200, 0]]));
  things.plant(new Int16Array([0, 0, 100, 0, 30, 100]));
  assert.equal(things.push({ x: 0, y: 0, z: 0 }, 0.35, 1.8), false);
  assert.equal(things.push({ x: 0, y: 0, z: -15 }, 0.35, 1.8), true);
});
test("a lamp stops the car, even at full boost", () => {
  const things = thingsOf(flat, none), car = driveOf(bodyOf(things)), at = { x: 0, y: 0, z: 0 };
  things.stand([{ x: 0, z: 120, r: 0.18, tall: 8 }]);
  for (let i = 0, h = 0; i < 100; i++) { h = car.step(at, h, 1 / 20, { gas: 1, steer: 0, boost: true, air: false }); for (const o of [-1.45, 0, 1.45]) assert.ok(Math.hypot(at.x + Math.sin(h) * o, at.z + Math.cos(h) * o - 120) > 1.05, `${at.x} ${at.z}`); }
});
test("nobody ends up inside a car, and a leap goes over it", () => {
  const things = thingsOf(flat, none);
  // A car going east.
  things.drive([{ x: 0, y: 0, z: 0, sin: 1, cos: 0 }]);
  for (const [x, z] of [[0, 0], [1.5, 0.3], [-2, -0.5], [2.4, 0], [0, 1.1]]) { const p = { x, y: 0, z }; assert.ok(things.push(p, 0.35, 1.8)); assert.ok(Math.abs(p.x) >= 2.54 || Math.abs(p.z) >= 1.29, `${p.x} ${p.z}`); }
  assert.equal(things.push({ x: 0, y: 2, z: 0 }, 0.35, 1.8), false);
  assert.equal(things.push({ x: 0, y: 0, z: 2 }, 0.35, 1.8), false);
});
test("cars brake for someone in their lane, and drive on afterward", () => {
  const car = { points: [], lengths: [400], total: 400, at: 0, speed: 15, now: 15, route: 0 }, rules = { stops: [], round: { value: 0 } }, lanes = lanesOf([car]);
  const run = (seconds, who) => { for (let i = 0; i < seconds * 60; i++) { car.clear = clearAhead(who, car.at, 0, 0, 1, 0); moveCars([car], 1 / 60, rules, lanes); } };
  run(12, [{ x: 100, y: 0, z: 0.5, r: 0.35 }]);
  assert.ok(car.at > 90 && car.at < 97.4 && car.now < 0.3, `${car.at} ${car.now}`);
  run(4, []);
  assert.ok(car.at > 105, `${car.at}`);
  assert.equal(clearAhead([{ x: 20, y: 0, z: 4, r: 0.35 }], 0, 0, 0, 1, 0), Infinity);
  assert.equal(clearAhead([{ x: 20, y: 9, z: 0, r: 0.35 }], 0, 0, 0, 1, 0), Infinity);
  assert.equal(clearAhead([{ x: -5, y: 0, z: 0, r: 0.35 }], 0, 0, 0, 1, 0), Infinity);
});
