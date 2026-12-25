import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { apart, blocksOf, pick } from "../src/engine/pick.ts";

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

// A deck 100 m to the north, 40 to 50 m up, running east to west. Half meters stand in for degrees.
const deck = blocksOf([{ id: "bridge", shape: [{ ends: [[200, -400], [200, 400]], width: 20, low: 40, high: 50 }] }, { id: "house" }], ([lat, lon]) => [lon, lat]);
const from = (y, up) => new THREE.Ray(new THREE.Vector3(0, y, 0), new THREE.Vector3(0, up, -1).normalize());
test("a bridge is clicked on its deck, not in the empty space below it", () => {
  assert.equal(deck.length, 1);
  assert.equal(pick(from(45, 0), deck)?.id, "bridge");
  assert.equal(pick(from(2, 0), deck), null);
  assert.equal(pick(from(2, 0), [...deck, tower("behind", 0, -200, 80)]).id, "behind");
});
test("someone standing on a bridge can click what they see from it", () => {
  const on = new THREE.Ray(new THREE.Vector3(0, 45, -100), new THREE.Vector3(0, 0, -1));
  assert.equal(pick(on, [...deck, tower("behind", 0, -200, 80)]).id, "behind");
});
test("how far a spot is from a building counts from its walls", () => {
  const { ring } = tower("t", 0, 0, 10);
  assert.equal(apart(ring, 0, 0), 0);
  assert.equal(apart(ring, 25, 0), 20);
  assert.equal(apart(ring, 8, 9), 5);
});
