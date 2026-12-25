import assert from "node:assert/strict";
import test from "node:test";
import { roofsNear, roofsOf } from "../src/engine/explore/roofs.ts";
import { streetNear } from "../src/engine/explore/street-near.ts";
import { worldOf } from "../src/engine/explore/collide.ts";

/** A 20 meter square building with its middle at 0, 0. Outlines are east and north. */
const box = (low, high, r = 10) => ({ id: "w1", low, high, ring: [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => ({ x, y })), box: { min: { x: -r, y: low, z: -r }, max: { x: r, y: high, z: r } } });

test("a wall stops someone, who slides along it", () => {
  const world = worldOf([box(0, 30)], () => 0, []), at = { x: -14, y: 0, z: 0 };
  for (let i = 0; i < 100; i++) { at.x += 0.1; at.z += 0.05; world.push(at, 0.35, 1.8); }
  assert.ok(Math.abs(at.x + 10.35) < 0.01, `stopped at ${at.x}`);
  assert.ok(at.z > 4.9);
});
test("someone who starts inside a building is moved out", () => {
  const world = worldOf([box(0, 30)], () => 0, []), at = { x: 8, y: 0, z: 1 };
  world.push(at, 0.35, 1.8);
  assert.ok(at.x >= 10.3);
});
test("people walk under something high, and stand on a roof", () => {
  const under = worldOf([box(6, 30)], () => 0, []), at = { x: 0, y: 0, z: 0 };
  assert.equal(under.push(at, 0.35, 1.8), false);
  const roof = worldOf([box(0, 30)], () => 0, []);
  assert.equal(roof.floor(0, 30.2, 0), 30);
  assert.equal(roof.floor(0, 0, 0), 0);
});
test("a bridge holds someone on it, and not someone below it", () => {
  // Data is in half meters: a flat road 10 meters up, going east.
  const world = worldOf([], () => 0, [[8, -200, 0, 20, 200, 0, 20]]);
  assert.equal(world.floor(0, 10, 0), 10);
  assert.equal(world.floor(0, 0, 0), 0);
  assert.equal(world.floor(0, 10, 30), 0);
});
test("a hill carries someone up", () => {
  const world = worldOf([], (x) => x * 0.2, []);
  assert.equal(world.floor(10, 1.9, 0), 2);
});
test("choosing a spot leads to the sidewalk of the nearest street, or onto a bridge", () => {
  // A street going north at 0, 0, and a bridge going east 100 meters north of it, 10 meters up.
  const roads = [[10, 0, -100, 0, 100]], decks = [[10, -400, 200, 20, 400, 200, 20]];
  const street = streetNear(roads, decks, 8, 5), bridge = streetNear(roads, decks, 90, -95);
  assert.ok(Math.abs(Math.abs(street.x) - 6.6) < 1e-6 && street.z === 5 && street.y === undefined);
  assert.equal(bridge.y, 10);
  assert.ok(Math.abs(bridge.z + 100) < 5);
});
test("people stand on the roof that is drawn: a flat one inside its edge, and a slope", () => {
  const flat = [-10, 29, -10, 10, 29, -10, 10, 29, 10, -10, 29, -10, 10, 29, 10, -10, 29, 10];
  const deck = worldOf([box(0, 30)], () => 0, [], roofsOf([flat])), at = { x: 0, y: 29, z: 0 };
  assert.equal(deck.floor(0, 29.5, 0), 29);
  assert.equal(deck.push(at, 0.35, 1.8), false);
  // Rises from 30 meters in the west to 33 in the east, above the recorded height.
  const slope = [-10, 30, -10, 10, 33, -10, 10, 33, 10, -10, 30, -10, 10, 33, 10, -10, 30, 10];
  const roof = worldOf([box(0, 30)], () => 0, [], roofsOf([slope]));
  assert.ok(Math.abs(roof.floor(0, 32, 2) - 31.5) < 1e-9);
  const low = { x: -10.1, y: 0, z: 0 };
  assert.equal(roof.push(low, 0.35, 1.8), true);
  assert.equal(roof.floor(0, 0, 0), 0);
});

test("roofs are only worked out around a person, and give the same height", () => {
  let made = 0;
  const slab = (x, up) => [x, up, 0, x + 40, up, 0, x + 40, up, 40, x, up, 0, x + 40, up, 40, x, up, 40], piece = (x, up) => ({ x0: x, z0: 0, x1: x + 40, z1: 40, corners: () => { made++; return slab(x, up); } });
  const roof = roofsNear(Array.from({ length: 30 }, (_, i) => piece(i * 50, 20 + i))), solid = { id: "w1", ring: [], low: 0, high: 60, box: null };
  assert.equal(roof(solid, 10, 10), 20);
  assert.equal(roof(solid, 60, 10), 21);
  assert.equal(roof(solid, 61, 11), 21);
  assert.equal(made, 2);
  // Between the pieces nothing is drawn, so the recorded height counts.
  assert.equal(roof(solid, 45, 10), 60);
});

test("a joint on a slope follows the road instead of holding the car up until the end of its radius", () => {
  const road = [20, -80, 0, 16, 0, 0, 20, 80, 0, 24];
  const world = worldOf([], () => 0, [road]);
  for (let x = -15; x <= 15; x++) assert.ok(Math.abs(world.floor(x, 11, 2) - (10 + x / 20)) < 1e-9, `at ${x} m`);
  assert.equal(world.floor(-42, 8, 0), 8); // still joins the next road
  const corner = worldOf([], () => 0, [[10, -40, 0, 18, 0, 0, 20, 0, 40, 22]]);
  assert.equal(corner.floor(2, 10, 2), 10); // outside of a bend
});
