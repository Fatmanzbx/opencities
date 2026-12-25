import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { landingChecks } from "../src/engine/view.ts";
import { streetDemand, streetReady } from "../src/engine/explore/street-stream.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { thingsOf } from "../src/engine/explore/things.ts";

const square = (key, x, z) => ({ key, bytes: 1000, bounds: new THREE.Box3(new THREE.Vector3(x - 10, 0, z - 10), new THREE.Vector3(x + 10, 40, z + 10)) });

test("street request order starts at the player, including behind and an unloaded landing", () => {
  const squares = [square("far", 0, -1800), square("ahead", 0, -380), square("behind", 0, 34), square("here", 0, 0), square("landing", 1000, 1000)];
  const ranked = streetDemand(squares, { x: 0, z: 0, facing: 0 }, { x: 1000, z: 1000 }).map((s) => s.key);
  assert.deepEqual(ranked, ["here", "behind", "landing", "ahead"]);
  assert.equal(streetReady(squares, { x: 0, z: 0 }, (key) => key === "here"), false);
  assert.equal(streetReady(squares, { x: 0, z: 0 }, (key) => key === "here" || key === "behind"), true);
});

test("someone fast gets the squares farther ahead too, nearest first", () => {
  const squares = [square("late", 0, -1000), square("soon", 0, -380), square("here", 0, 0), square("past", 0, 1000)];
  const keys = (speed) => streetDemand(squares, { x: 0, z: 0, facing: 0, speed }, null).map((s) => s.key);
  assert.deepEqual(keys(100), ["here", "soon"]);
  assert.deepEqual(keys(500), ["here", "soon", "late"]);
});

test("street collision replaces buildings and roof heights without losing raised roads", () => {
  const ring = [[10, 10], [18, 10], [18, 18], [10, 18]].map(([x, z]) => new THREE.Vector2(x, -z));
  const building = { id: "w1", ring, low: 0, high: 12, box: new THREE.Box3(new THREE.Vector3(10, 0, 10), new THREE.Vector3(18, 12, 18)) };
  const deck = [6, -10, -40, 8, 20, -40, 8];
  const world = worldOf([], () => 0, [deck]);
  assert.equal(world.floor(14, 12, 14), 0);
  world.setSolids([building], () => 10);
  assert.equal(world.floor(14, 12, 14), 10);
  assert.equal(world.push({ x: 10.1, y: 0, z: 14 }, 0.35, 1.8), true);
  world.setSolids([], () => 10);
  assert.equal(world.floor(14, 12, 14), 0);
  assert.equal(world.push({ x: 10.1, y: 0, z: 14 }, 0.35, 1.8), false);
  assert.equal(world.floor(2, 4, 20), 4);
});

test("changing resident trees removes old trunks and clears cached street tests", () => {
  const things = thingsOf(() => 0, { edge: () => 1 });
  const bump = (x) => things.push({ x, y: 0, z: 0 }, 0.35, 1.8);
  things.plant(new Int16Array([0, 0, 100]));
  assert.equal(bump(0), true);
  things.plant(new Int16Array([20, 0, 100]));
  assert.equal(bump(0), false);
  assert.equal(bump(10), true);
  things.plant(null);
  assert.equal(bump(10), false);
});

test("a streamed tree keeps the same collision radius when an earlier cell leaves", () => {
  const things = thingsOf(() => 0, { edge: () => 1 });
  const trunk = [20, -16, 100];
  function pushedTo(rows, streamed) {
    things.plant(new Int16Array(rows), streamed);
    const point = { x: 10, y: 0, z: 8 };
    assert.ok(things.push(point, 0.35, 1.8));
    return point.x;
  }
  const together = [200, 200, 120, ...trunk];
  assert.equal(pushedTo(together, true), pushedTo(trunk, true));
  assert.notEqual(pushedTo(together, false), pushedTo(trunk, false));
});

test("a pending street landing is checked only after assembled squares are committed or rolled back", async () => {
  for (const succeeded of [true, false]) {
    let finishLoad, finishLanding;
    const load = new Promise((resolve) => { finishLoad = resolve; });
    const landing = new Promise((resolve) => { finishLanding = resolve; });
    let checked = 0, restored = false, resident = false;
    const gate = landingChecks(() => {
      checked++;
      assert.equal(restored, true);
      finishLanding(resident);
    });
    const completing = gate.during(async () => {
      // The original stream is frozen, so checking now would report a failed landing.
      gate.check();
      await load;
      // A temporary mount must not approve landing before the transaction commits.
      resident = true;
      gate.check();
      if (!succeeded) throw new Error("assembly failed");
    }, () => { restored = true; resident = succeeded; });
    gate.check();
    assert.equal(checked, 0);
    finishLoad();
    if (succeeded) await completing;
    else await assert.rejects(completing, /assembly failed/);
    assert.equal(await landing, succeeded);
    assert.equal(checked, 1);
  }
});
