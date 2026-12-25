import assert from "node:assert/strict";
import test from "node:test";
import { worldOf } from "../src/engine/explore/collide.ts";
import { driveOf } from "../src/engine/explore/drive.ts";
import { gearOf, heldFor, rushOf } from "../src/engine/explore/rush.ts";

const hold = (seconds, held = 0, forward = true) => { for (let i = 0; i < Math.round(seconds * 60); i++) held = heldFor(held, forward, 1 / 60); return held; };
test("a tap on forward changes nothing, and holding it for three seconds gives all the speed", () => {
  assert.equal(rushOf(hold(0.5)), 0);
  const two = rushOf(hold(2));
  assert.ok(two > 0.4 && two < 0.9, `${two}`);
  assert.ok(rushOf(hold(3.1)) > 0.999);
  assert.ok(rushOf(hold(60)) <= 1);
});
test("letting go loses it within a second, but a short pause keeps some", () => {
  assert.equal(rushOf(hold(0.8, hold(5), false)), 0);
  assert.ok(rushOf(hold(0.15, hold(5), false)) > 0.7);
});
const race = (seconds, boost, rushing) => {
  const car = driveOf(worldOf([], () => 0, [])), at = { x: 0, y: 0, z: 0 };
  let held = 0;
  for (let i = 0; i < seconds * 60; i++) { held = heldFor(held, true, 1 / 60); car.step(at, 0, 1 / 60, { gas: 1, steer: 0, boost, air: false, rush: rushing ? rushOf(held) : 0, gear: rushing ? gearOf(held) : 1 }); }
  return car.along(0);
};
test("holding on for more than five seconds goes into top gear, and letting go leaves it", () => {
  assert.equal(gearOf(hold(4.9)), 1);
  const six = gearOf(hold(6.5));
  assert.ok(six > 1.3 && six < 1.7, `${six}`);
  assert.ok(gearOf(hold(60)) > 1.999 && gearOf(hold(60)) <= 2);
  assert.ok(gearOf(hold(60), true) > 2.499);
  assert.ok(gearOf(hold(0.1, hold(60), false)) > 1.5);
  assert.equal(gearOf(hold(0.3, hold(60), false)), 1);
  assert.equal(rushOf(hold(1.3, hold(60), false)), 0);
});
test("a car keeps getting faster while forward is held, also with the boost", () => {
  assert.ok(race(20, false, true) > 200 && race(30, true, true) <= 310, `${race(20, false, true)}`);
  assert.ok(race(4, false, true) > race(4, false, false) * 1.4, `${race(4, false, true)}`);
  assert.ok(race(4.9, false, true) > 75, `${race(4.9, false, true)}`);
  assert.ok(race(4.9, true, true) > 120 && race(4.9, true, true) <= 155, `${race(4.9, true, true)}`);
});
