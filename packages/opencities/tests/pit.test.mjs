import test from "node:test";
import assert from "node:assert/strict";
import { pitWalls, sunk } from "../src/engine/pit.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { checkPits } from "../src/check.mjs";

// A square 20 m wide and 4 m deep, with a ramp up to the street on its east side.
const street = (x) => 40 + x * 0.01;
const pits = [{ edge: [[0, 0], [30, 0], [30, 20], [0, 20]], floor: [[[0, 0, 36], [20, 0, 36], [20, 20, 36], [0, 20, 36]], [[20, 0, 36], [30, 0, 40.3], [30, 20, 40.3], [20, 20, 36]]] }];
const ground = sunk(street, pits), world = worldOf([], ground, [], undefined, [], pits);
const walk = (from, dx, dz, steps) => { const p = { ...from }; for (let i = 0; i < steps; i++) { p.x += dx; p.z += dz; world.push(p, 0.35, 1.8); p.y = world.floor(p.x, p.y, p.z); } return p; };

test("the ground is the floor inside a pit, and the street around it", () => {
  assert.equal(ground(10, 10), 36);
  assert.ok(Math.abs(ground(25, 10) - 38.15) < 1e-9);
  assert.equal(ground(-5, 10), street(-5));
});
test("someone in a pit stops at its wall, and leaves by the ramp", () => {
  const stopped = walk({ x: 10, y: 36, z: 10 }, -0.25, 0, 100);
  assert.equal(stopped.y, 36);
  assert.ok(stopped.x > 0.3 && stopped.x < 0.6, `stopped at ${stopped.x}`);
  const slid = walk({ x: 10, y: 36, z: 10 }, -0.2, -0.2, 200);
  assert.equal(slid.y, 36);
  const out = walk({ x: 10, y: 36, z: 10 }, 0.25, 0, 100);
  assert.ok(out.x > 34 && Math.abs(out.y - street(out.x)) < 1e-6);
});
test("the walls fill every gap between the floor and the street", () => {
  const { position, normal } = pitWalls(pits, street, ([, ...r]) => r.slice(1).map((_, i) => [0, i + 1, i + 2]));
  assert.equal(position.length, normal.length);
  const west = []; for (let i = 0; i < position.length; i += 3) if (normal[i] === 1) west.push(position.slice(i, i + 3));
  assert.ok(west.length >= 6 && west.every(([x]) => x === 0));
  assert.equal(Math.min(...west.map((p) => p[1])), 36);
  assert.ok(Math.abs(Math.max(...west.map((p) => p[1])) - 40) < 0.01);
});
test("a pit needs a name, corners on the map and a floor with heights", () => {
  const at = { center: [52, 21], reach: 6000 }, good = { name: "Square", edge: [[52, 21], [52, 21.001], [52.001, 21]], floor: [[[52, 21, 90], [52, 21.001, 90], [52.001, 21, 90]]] };
  assert.deepEqual(checkPits([good], at), []);
  assert.equal(checkPits([{ ...good, name: "" }], at).length, 1);
  assert.equal(checkPits([{ ...good, edge: [[53, 21], [52, 21.001], [52.001, 21]] }], at).length, 1);
  assert.equal(checkPits([{ ...good, floor: [[[52, 21], [52, 21.001], [52.001, 21]]] }], at).length, 1);
  assert.equal(checkPits(Array.from({ length: 33 }, () => good), at).length, 1);
});
