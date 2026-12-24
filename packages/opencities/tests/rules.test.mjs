import assert from "node:assert/strict";
import { test } from "node:test";
import { qualifies, reachOf, slug } from "../src/builder/places.mjs";
import { clip, join, landFrom } from "../src/builder/shapes.mjs";
import { area, project, tidy } from "../src/builder/geo.mjs";
import { checkBuilding, checkBusiness } from "../src/check.mjs";

test("the size rule", () => {
  assert.ok(qualifies({ name: "A", kind: "city", population: 5000 }).ok);
  assert.ok(!qualifies({ name: "A", kind: "city", population: 4999 }).ok);
  assert.ok(qualifies({ name: "A", kind: "city", population: 900, colleges: 1 }).ok);
  assert.ok(!qualifies({ name: "A", kind: "city" }).ok);
  assert.ok(qualifies({ name: "A", kind: "park" }).ok);
  assert.ok(!qualifies({ name: "A", kind: "other", population: 1e6 }).ok);
  assert.equal(reachOf({ kind: "city", population: 3e6 }), 6000);
  assert.equal(reachOf({ kind: "city", population: 5000 }), 1500);
  assert.equal(slug("São Paulo"), "sao-paulo");
});

test("shapes are cut to the map", () => {
  assert.equal(area(clip([[-50, -50], [50, -50], [50, 50], [-50, 50]], 10)), 100);
  assert.equal(clip([[20, 20], [30, 20], [30, 30]], 10), null);
  assert.equal(join([[[0, 0], [1, 0]], [[1, 1], [1, 0]], [[1, 1], [0, 0]]]).length, 1);
});

test("land lies on the left of a coastline", () => {
  // Running north, land is to the west.
  const west = landFrom([[[0, -20], [0, 20]]], 10);
  assert.equal(west.length, 1);
  assert.equal(area(west[0]), 50);
  assert.ok(west[0].every(([x]) => x <= 0));
  // Running south, land is to the east.
  assert.ok(landFrom([[[0, 20], [0, -20]]], 10)[0].every(([x]) => x >= 0));
  // A small ring running counterclockwise is an island.
  assert.equal(landFrom([[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]], 10).length, 1);
  assert.equal(landFrom([], 10), null);
});

const center = [40, -75], { from } = project(center), at = (x, y) => { const p = from([x, y]); return [p.lat, p.lon]; };
const about = { center, reach: 1000, outlines: new Map([["w1", [tidy([[0, 0], [40, 0], [40, 40], [0, 40]])]]]) };
const fact = (value) => ({ value, source: "https://example.org/a", checked: "2026-12-01" });
const good = { id: "w1", name: "Hall", by: "someone", facts: { height: fact(20) }, sections: [{ outline: [at(0, 0), at(40, 0), at(40, 40), at(0, 40)], top: 20, wall: "#cdc3b1" }], shapeSources: ["https://example.org/plan"] };

test("contributed buildings", () => {
  assert.deepEqual(checkBuilding(good, "w1.json", about), []);
  const fails = (change, words) => assert.match(checkBuilding({ ...good, ...change }, "w1.json", about).join("; "), words);
  fails({ facts: { height: { value: 20 } } }, /source/);
  fails({ facts: { height: { ...fact(20), source: "https://maps.google.com/x" } } }, /can't be maps\.google\.com/);
  fails({ facts: { height: fact(60) } }, /shape is 20 m tall/);
  fails({ sections: [{ ...good.sections[0], outline: [at(400, 400), at(440, 400), at(440, 440)] }] }, /outside the real building/);
  assert.deepEqual(checkBuilding({ ...good, sections: [good.sections[0], { ...good.sections[0], outline: [at(60, 10), at(69, 10), at(69, 20)] }] }, "w1.json", about), []);
  fails({ sections: [{ ...good.sections[0], outline: [at(60, 10), at(72, 10), at(72, 20)] }] }, /outside the real building/);
  fails({ shapeSources: undefined }, /shapeSources/);
  fails({ id: "w2" }, /isn't a building/);
  fails({ script: "x" }, /isn't a field/);
});

test("contributed businesses", () => {
  const shop = { id: "shop", name: "Shop", category: "cafe", at: at(10, 10), building: "w1", website: "https://shop.example", source: "https://shop.example/about", checked: "2026-12-01", by: "someone" };
  assert.deepEqual(checkBusiness(shop, "shop.json", about), []);
  assert.match(checkBusiness({ ...shop, phone: "1" }, "shop.json", about).join(), /Phone numbers/);
  assert.match(checkBusiness({ ...shop, source: "https://www.yelp.com/biz/shop" }, "shop.json", about).join(), /yelp/);
  assert.match(checkBusiness({ ...shop, at: [41, -75] }, "shop.json", about).join(), /outside/);
});
