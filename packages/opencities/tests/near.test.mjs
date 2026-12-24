import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import * as THREE from "three";
import { checkNear } from "../src/check.mjs";
import { hideModels, modelGeometry } from "../src/engine/models.ts";
import { readNear } from "../src/engine/near.ts";

const file = (f) => readFileSync(new URL(`../../../places/gb/london/near/${f}`, import.meta.url));
const buffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

test("a detailed landmark unpacks to its real size", () => {
  const n = readNear(buffer(gunzipSync(file("elizabeth-tower.bin")))), box = new THREE.Box3();
  for (let i = 0; i < n.head.corners; i++) box.expandByPoint(new THREE.Vector3(...[0, 1, 2].map((j) => n.head.low[j] + n.place[i * 4 + j] * n.head.step)));
  assert.ok(Math.abs(box.max.y - 96) < 2, `${box.max.y} m tall`);
  assert.ok(n.index.every((v) => v < n.head.corners));
  assert.equal(String.fromCharCode(...n.image.slice(8, 12)), "WEBP");
});
test("a file that is cut short is refused", () => {
  const b = gunzipSync(file("elizabeth-tower-small.bin")).subarray(0, 90_000);
  assert.throws(() => readNear(buffer(b)), /cut short/);
  assert.match(checkNear(["a"], ["a.bin", "a-small.bin"], () => gzipSync(b)).join(), /cut short/);
});
test("each detailed landmark needs a full file and a small one, and nothing else", () => {
  assert.match(checkNear(["a"], ["a.bin", "b.bin"], () => file("tower-bridge.bin")).join(), /b\.bin belongs to no model.*a-small\.bin is missing/);
});
test("a hidden model is left out, and the others stay", () => {
  const m = { foot: 0, corners: [0, 0, 0, 10, 0, 0, 0, 10, 0], faces: [["", "plain", 0, 1, 2]] }, g = modelGeometry([m, m, m], () => 0);
  hideModels(g, new Set()); assert.deepEqual(g.groups.map((x) => [x.start, x.count]), [[0, 9]].map(() => [0, g.attributes.position.count]));
  hideModels(g, new Set([1])); assert.deepEqual(g.groups.map((x) => [x.start, x.count]), [[0, 3], [6, 3]]);
});
