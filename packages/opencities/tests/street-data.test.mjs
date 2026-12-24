import assert from "node:assert/strict";
import { test } from "node:test";
import { sameName, shorten } from "../src/builder/intros.mjs";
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

test("an article is matched by the building's own name", () => {
  for (const [a, b] of [["The Rookery Building", "Rookery Building"], ["Marina City East Tower", "Marina City"], ["NBC Tower", "NBC Tower (Chicago)"], ["Carbide & Carbon Building", "Carbide and Carbon Building"]]) assert.ok(sameName(a, b), `${a} and ${b}`);
  for (const [a, b] of [["Chicago Hotel", "Chicago"], ["Union Station Garage", "Union Station"], ["Willis Tower", "Trump Tower"], ["Smith Hall", "Smith"]]) assert.ok(!sameName(a, b), `${a} and ${b}`);
  assert.equal(shorten("St. Paul's is a church in the U.S. Midwest. It is old.", 45), "St. Paul's is a church in the U.S. Midwest.");
  assert.equal(shorten("Der Turm stammt aus dem 19. Jahrhundert. Er ist alt.", 45, "de"), "Der Turm stammt aus dem 19. Jahrhundert.");
});
