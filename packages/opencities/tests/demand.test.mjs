import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { demandFor, prepareDemand } from "../src/engine/demand.ts";

const square = (key, x, z, bytes = 10_000) => ({ key, box: [x * 2 - 20, -z * 2 - 20, x * 2 + 20, -z * 2 + 20], high: 10, bytes });
const cameraAt = (x, y, z, focal, aspect = 0.6) => {
  const camera = new THREE.PerspectiveCamera(54, aspect, 4, 60_000);
  camera.position.set(x, y, z);
  camera.setViewOffset(aspect * 800, 800, 0, -80, aspect * 800, 800);
  camera.lookAt(focal);
  camera.updateMatrixWorld();
  return camera;
};
const keys = (r) => r.ranked.map(({ key }) => key);

test("a portrait camera picks up ground at its lower edge and reprioritizes after rotation", () => {
  const focus = new THREE.Vector3(0, 35, 0), camera = cameraAt(0, 540, 960, focus);
  const ray = new THREE.Vector3(0, -0.94, 0.5).unproject(camera).sub(camera.position);
  const bottom = ray.multiplyScalar(-camera.position.y / ray.y).add(camera.position);
  const squares = prepareDemand([square("bottom", bottom.x, bottom.z, 23_000), square("outside", 2500, 2500)]);
  const opening = demandFor(squares, camera, focus, focus, 4000);
  assert.deepEqual(opening.ranked, [{ key: "bottom", bytes: 23_000 }]);
  camera.lookAt(new THREE.Vector3(900, 40, 950));
  camera.updateMatrixWorld();
  assert.deepEqual(keys(demandFor(squares, camera, focus, focus, 4000)), []);
});

test("zoom and fog filter current demand, and nearby offscreen squares can stay warm", () => {
  const focus = new THREE.Vector3(0, 20, 0), camera = cameraAt(0, 400, 400, focus, 1.6);
  const squares = prepareDemand([square("close", 0, 0), square("side", 500, 300), square("far", 0, -1600)]);
  const near = demandFor(squares, camera, focus, focus, 950);
  assert.deepEqual(keys(near), ["close"]);
  assert.deepEqual(near.warm, ["side"]);
  const distant = cameraAt(0, 850, 1500, focus, 1.6);
  assert.deepEqual(keys(demandFor(squares, distant, focus, focus, 6000)), ["side", "close", "far"]);
});

test("a pan can look ahead past the visible demand, but distant offscreen squares do not load", () => {
  const focus = new THREE.Vector3(0, 20, 0), goal = new THREE.Vector3(750, 20, 0);
  const camera = cameraAt(0, 400, 400, focus, 0.55);
  const squares = prepareDemand([square("close", 0, 0), square("ahead", 600, 0), square("remote", 3000, 0)]);
  assert.deepEqual(keys(demandFor(squares, camera, focus, goal, 6000)), ["close", "ahead"]);
});

test("a slope is bounded locally to its own grid heights in meters", () => {
  const [low, high] = prepareDemand([square("low", -60, -60), square("high", 60, 60)], { half: 100, across: 4, steps: [20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 980, 0, -980, 0, 980, 0] });
  assert.equal(low.bounds.min.y, 2);
  assert.equal(low.bounds.max.y, 22);
  assert.equal(high.bounds.min.y, 100);
  assert.equal(high.bounds.max.y, 120);
});
