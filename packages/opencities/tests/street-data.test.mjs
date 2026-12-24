import assert from "node:assert/strict";
import { test } from "node:test";
import { liftedFrom, shopsFrom } from "../src/builder/street.mjs";

test("only buildings that really stand above the street are raised", () => {
  const b = (id, tags) => ({ type: "way", id, tags: { building: "yes", ...tags } });
  const { raised, buried } = liftedFrom([b(1, { layer: "1", building: "government" }), b(2, { layer: "3", building: "train_station" }), b(3, { building: "bridge" }), b(4, { min_height: "6" }), b(5, { "building:min_level": "2" }), b(6, { min_height: "1" }), b(7, { location: "underground" })]);
  assert.deepEqual(raised, { w2: 0, w3: "bridge", w4: 6, w5: 6.8 });
  assert.deepEqual(buried, ["w7"]);
});

test("shops keep what the map says and drop what is gone", () => {
  const at = { lat: 41.88, lon: -87.63 }, shops = shopsFrom([
    { type: "node", id: 1, ...at, tags: { name: "A", amenity: "cafe", website: "example.com", opening_hours: "24/7" } }, { type: "way", id: 2, center: at, tags: { name: "A", shop: "coffee" } },
    { type: "node", id: 3, ...at, tags: { name: "B", shop: "vacant" } }, { type: "node", id: 4, ...at, tags: { name: "C", "disused:shop": "yes", shop: "shoes" } }, { type: "node", id: 5, ...at, tags: { name: "D", shop: "books", website: "https://www.yelp.com/d" } },
  ]);
  assert.deepEqual(shops.map((s) => [s.id, s.kind, s.website]), [["n1", "cafe", "https://example.com/"], ["n5", "books", undefined]]);
});

