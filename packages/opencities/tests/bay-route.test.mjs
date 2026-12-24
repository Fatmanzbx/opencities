import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraFor, canAdvance, covers, makeRoute } from "../../../examples/bay/trip.mjs";

test("route distance is cumulative and position is interpolated in meters on each leg", () => {
  const route = makeRoute([[0, 0], [0, 0.01], [0.02, 0.01]]);
  assert.ok(Math.abs(route.total - 3339.6) < 0.01);
  assert.deepEqual(route.at(-1), [0, 0]);
  assert.deepEqual(route.at(route.total + 20), [0.02, 0.01]);
  assert.ok(Math.abs(route.at(route.total * 2 / 3)[0] - 0.01) < 1e-8);
  assert.ok(Math.abs(route.at(route.total / 6)[1] - 0.005) < 1e-8);
  assert.ok(Math.abs(route.closest([0.012, 0.012]) - 2449.04) < 0.01);
});

test("interpolation and square coverage wrap the date line", () => {
  const route = makeRoute([[20, 179.995], [20, -179.995]]);
  const midpoint = route.at(route.total / 2);
  assert.ok(Math.abs(midpoint[1]) > 179.9999);
  assert.ok(Math.abs(route.closest([20.003, 180]) - route.total / 2) < 1e-5);
  assert.equal(covers({ center: [20, 179.995], reach: 1600 }, [20.013, -179.995]), true);
  assert.equal(covers({ center: [20, 179.995], reach: 1600 }, [20.018, -179.995]), false);
});

test("the shared camera remains northeast and closes in around the bridge", () => {
  const route = makeRoute([[37.795, -122.410], [37.81, -122.367], [37.81, -122.285]]);
  const bridge = route.closest([37.81, -122.367]);
  assert.equal(cameraFor(route, 0, bridge).distance, 850);
  assert.equal(cameraFor(route, route.total, bridge).distance, 850);
  const near = cameraFor(route, bridge, bridge);
  assert.equal(near.distance, 620);
  assert.equal(near.facing, 45);
  assert.deepEqual(near.at, route.at(bridge));
});

test("an interrupted handoff keeps a half-kilometer reserve but allows retreat", () => {
  const area = { center: [0, 0], reach: 6000 }, at = (x) => [0, x / 111320];
  assert.equal(canAdvance(area, at(5000), at(5490), true), true);
  assert.equal(canAdvance(area, at(5490), at(5510), true), false);
  assert.equal(canAdvance(area, at(5600), at(5595), true), true);
  assert.equal(canAdvance(area, at(5600), at(5605), true), false);
  assert.equal(canAdvance(area, at(5490), at(5510), false), true);
  assert.equal(canAdvance(area, at(5490), at(6001), false), false);
});
