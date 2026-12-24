import assert from "node:assert/strict";
import test from "node:test";
import { worldOf } from "../src/engine/explore/collide.ts";
import { driveOf } from "../src/engine/explore/drive.ts";
import { streetNear } from "../src/engine/explore/street-near.ts";

const box = (low, high, cx, cz, rx = 10, rz = 10) => ({ id: "w1", low, high, ring: [[-rx, -rz], [rx, -rz], [rx, rz], [-rx, rz]].map(([x, z]) => ({ x: cx + x, y: -(cz + z) })), box: { min: { x: cx - rx, y: low, z: cz - rz }, max: { x: cx + rx, y: high, z: cz + rz } } });
const go = (car, at, heading, seconds, pedals) => { for (let i = 0; i < seconds * 60; i++) heading = car.step(at, heading, 1 / 60, { gas: 0, steer: 0, boost: false, air: false, ...pedals }); return heading; };

test("a car speeds up, is faster with the boost, and stops", () => {
  const car = driveOf(worldOf([], () => 0, [])), at = { x: 0, y: 0, z: 0 };
  go(car, at, 0, 8, { gas: 1 });
  const usual = car.along(0);
  assert.ok(usual > 50 && usual <= 60, `${usual}`);
  go(car, at, 0, 5, { gas: 1, boost: true });
  assert.ok(car.along(0) > 90, `${car.along(0)}`);
  go(car, at, 0, 3, { gas: -1 });
  assert.ok(car.along(0) < 0);
});
test("right turns the car to its right", () => {
  const car = driveOf(worldOf([], () => 0, [])), at = { x: 0, y: 0, z: 0 };
  // Facing south, which is +z, so its right is west, -x.
  go(car, at, 0, 1, { gas: 1 });
  go(car, at, 0, 1, { gas: 1, steer: 1 });
  assert.ok(at.x < -1, `${at.x}`);
});
test("a wall stops a car at full boost, and it never ends up inside or behind", () => {
  // A thin wall, 1 meter deep and 200 wide, 150 meters ahead.
  const car = driveOf(worldOf([box(0, 30, 0, 150, 100, 0.5)], () => 0, [])), at = { x: 0, y: 0, z: 0 };
  for (let i = 0, h = 0; i < 600; i++) { h = car.step(at, h, 1 / 20, { gas: 1, steer: 0, boost: true, air: false }); assert.ok(at.z < 149, `${at.z}`); }
});
test("a car slides along a wall it meets at an angle", () => {
  const car = driveOf(worldOf([box(0, 30, 20, 0, 10, 500)], () => 0, [])), at = { x: 0, y: 0, z: -300 };
  go(car, at, 0.2, 5, { gas: 1 });
  assert.ok(at.x < 9.1 && at.z > -200, `${at.x}, ${at.z}`);
});
test("a car keeps its speed through a jump, and the jets can turn it", () => {
  const car = driveOf(worldOf([], () => 0, [])), at = { x: 0, y: 20, z: 0 };
  car.set(50, 0);
  const heading = go(car, at, 0, 2, { air: true, steer: 1 });
  assert.ok(heading < -1 && at.z > 60);
});
test("a car starts in the lane, not on the sidewalk", () => {
  const roads = [[10, 0, -200, 0, 200]];
  assert.equal(Math.abs(streetNear(roads, [], 9, 0, { left: false, facing: 0 }).x), 2.5);
  // Facing north, the right lane is to the east. Facing south, or in Britain, it is to the west.
  assert.equal(streetNear(roads, [], 9, 0, { left: false, facing: 0 }).x, 2.5);
  assert.equal(streetNear(roads, [], 9, 0, { left: false, facing: Math.PI }).x, -2.5);
  assert.equal(streetNear(roads, [], 9, 0, { left: true, facing: 0 }).x, -2.5);
  assert.ok(Math.abs(streetNear(roads, [], 9, 0).x) > 5);
});
test("a railing keeps a car on a bridge, and a jump goes over it", () => {
  // Half meters: a road 10 meters wide and 10 meters up, going south.
  const world = worldOf([], () => 0, [[10, 0, 1000, 20, 0, -4000, 20]]), car = driveOf(world), at = { x: 0, y: 10, z: -300 };
  car.set(40, 0.5);
  let heading = 0.5;
  for (let i = 0; i < 300; i++) { heading = car.step(at, heading, 1 / 60, { gas: 1, steer: -0.3, boost: true, air: false }); assert.ok(Math.abs(at.x) < 5.8, `${at.x}`); assert.equal(car.floor(at, heading), 10); }
  assert.ok(at.z > -100, `${at.z}`);
  go(car, at, 0.8, 1, { air: true });
  assert.ok(Math.abs(at.x) > 6);
});
