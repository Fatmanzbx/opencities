import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { pick } from "../src/engine/pick.ts";

const tower = (id, x, z, high) => ({ id, low: 0, high, ring: [[-5, -5], [5, -5], [5, 5], [-5, 5]].map(([a, b]) => new THREE.Vector2(x + a, -z + b)), box: new THREE.Box3(new THREE.Vector3(x - 5, 0, z - 5), new THREE.Vector3(x + 5, high, z + 5)) });
const north = (up = 0) => new THREE.Ray(new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, up, -1).normalize());

test("finds the building in front, also from the street", () => {
  assert.equal(pick(north(), [tower("far", 0, -100, 80), tower("near", 0, -40, 30)]).id, "near");
  assert.equal(pick(north(0.6), [tower("far", 0, -100, 80), tower("near", 0, -40, 10)]).id, "far");
});
test("a building behind a hill can't be chosen", () => {
  const far = [tower("far", 0, -200, 80)], hill = (_, z) => (z < -80 && z > -120 ? 40 : 0);
  assert.equal(pick(north(), far, () => 0).id, "far");
  assert.equal(pick(north(), far, hill), null);
  assert.equal(pick(north(0.36), far, hill)?.id, undefined);
});
test("a building that stands in a slope still can", () => assert.equal(pick(north(), [tower("up", 0, -60, 30)], (_, z) => (z < -52 ? 6 : 0)).id, "up"));
