import assert from "node:assert/strict";
import { test } from "node:test";
import { pack, unpack } from "../src/engine/pack.ts";

const map = { reach: 900, green: [[1, 2, 5, -7, 9, 9], [-40, 3, 2, 2]], water: [[0, 0, 10, 10]], roads: [[9, 1, 2, 3, 4], [6, -5, 0, 7, 7]], hills: [1, 2] };

test("a packed map comes back exactly as it was", () => {
  const packed = pack(map);
  assert.deepEqual(packed.packed, ["green", "water", "roads"]);
  assert.deepEqual(packed.green[1], [-49, -6, 42, -1]);
  assert.equal(packed.roads[0][0], 9);
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(packed))), map);
});

test("a map without packed lists and lists that can't be packed stay the same", () => {
  assert.equal(unpack(map), map);
  const odd = { green: [[0.5, 1, 2, 3]], water: [], roads: [[9, 1, 2, 3]] };
  assert.deepEqual(pack(odd), odd);
});
