import assert from "node:assert/strict";
import { test } from "node:test";
import { qualifies, reachOf, slug } from "../src/builder/places.mjs";
import { clip, join, landFrom } from "../src/builder/shapes.mjs";
import { area, project, tidy } from "../src/builder/geo.mjs";
import { treetops } from "../src/builder/canopy.mjs";
import { matcher } from "../src/builder/extract.mjs";
import { raise, shapeBridge } from "../src/builder/bridges.mjs";
import { meaning } from "../src/engine/gesture.ts";
import { drawing } from "../src/drawing.ts";
import { checkBridge, checkBuilding, checkBusiness } from "../src/check.mjs";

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

test("bridges rise over water and meet the ground", () => {
  const line = [[-2000, 0], [-600, 0], [600, 0], [2000, 0]], { decks } = raise([{ width: 10, layer: 1, line }], { touching: () => false, wet: ([x]) => Math.abs(x) <= 600, ground: () => 2, h: 5000 });
  const ups = decks[0].slice(1).filter((_, i) => i % 3 === 2).map((v) => v / 2);
  assert.ok(ups[0] < 4 && ups.at(-1) < 4);
  assert.ok(Math.max(...ups) > 30);
  ups.forEach((v, i) => i && assert.ok(Math.abs(v - ups[i - 1]) <= 1.5, "too steep"));
});

test("treetops are told apart from lawns, water and roofs", () => {
  // Four 40-pixel squares: rough leaves, an even lawn, dark water and a rough gray roof. Each pixel is infrared, red, green.
  const n = 80, photo = new Uint8Array(n * n * 3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const rough = (x * 7 + y * 13) % 5 < 2 ? 0.6 : 1, right = x >= 40, low = y >= 40;
    photo.set((!low ? (right ? [190, 90, 110] : [180 * rough, 70 * rough, 80 * rough]) : right ? [150 * rough, 150 * rough, 150 * rough] : [20, 40, 50]).map(Math.round), (y * n + x) * 3);
  }
  const found = treetops(photo, n), at = (x, y) => found[y * n + x];
  assert.deepEqual([at(20, 20), at(60, 20), at(20, 60), at(60, 60)], [1, 0, 0, 0]);
});

test("a downloaded map answers the same questions", () => {
  const water = matcher('way["natural"~"^(water|wood)$"]'), pier = matcher('way["man_made"="pier"]'), any = matcher('relation["building"]');
  assert.equal(any.type, "relation");
  assert.ok(any.test({ building: "yes" }) && !any.test({ "building:part": "yes" }));
  assert.ok(water.test({ natural: "wood" }) && !water.test({ natural: "waterfall" }) && !water.test({}));
  assert.ok(pier.test({ man_made: "pier" }) && !pier.test({ man_made: "piers" }));
});

test("contributed bridges", () => {
  const b = { id: "old-bridge", name: "Old Bridge", by: "someone", type: "suspension", deck: 30, width: 20, color: "#a89b88", towers: [{ at: at(-400, 0), top: 80 }, { at: at(400, 0), top: 80 }], ends: [at(-900, 0), at(900, 0)], shapeSources: ["https://example.org/plan"] };
  assert.deepEqual(checkBridge(b, "old-bridge.json"), []);
  assert.match(checkBridge({ ...b, towers: [] }, "old-bridge.json").join(), /towers/);
  const { beams, cables } = shapeBridge(b, center, () => 30);
  assert.ok(beams.length > 50 && cables.length === 6);
  assert.ok(beams.every((m) => m.slice(1).every(Number.isFinite)));
});

test("contributed businesses", () => {
  const shop = { id: "shop", name: "Shop", category: "cafe", at: at(10, 10), building: "w1", website: "https://shop.example", source: "https://shop.example/about", checked: "2026-12-01", by: "someone" };
  assert.deepEqual(checkBusiness(shop, "shop.json", about), []);
  assert.match(checkBusiness({ ...shop, phone: "1" }, "shop.json", about).join(), /Phone numbers/);
  assert.match(checkBusiness({ ...shop, source: "https://www.yelp.com/biz/shop" }, "shop.json", about).join(), /yelp/);
  assert.match(checkBusiness({ ...shop, at: [41, -75] }, "shop.json", about).join(), /outside/);
});

test("what two fingers mean", () => {
  const at = [[100, 300], [200, 300]], by = (a, b) => meaning(at, [[100 + a[0], 300 + a[1]], [200 + b[0], 300 + b[1]]]);
  assert.equal(by([0, -2], [1, -3]), null);
  assert.equal(by([1, -9], [2, -7]), "tilt");
  assert.equal(by([-2, 12], [0, 6]), "tilt");
  assert.equal(by([-12, 0], [12, 0]), "pinch");
  assert.equal(by([2, -12], [-2, 12]), "pinch");
  assert.equal(by([0, 0], [4, 25]), "pinch");
  assert.equal(by([12, 1], [12, 2]), "pinch");
});

test("a drawing shows only the lines in front", () => {
  const box = { outline: [[0, 0], [0, 0.0002], [0.0002, 0.0002], [0.0002, 0]], top: 20, windows: "none" }, count = (path) => path.split("M").length - 1;
  const alone = drawing([box], { turn: 0.6 });
  // A box seen from a corner has nine edges in front: six against the sky and three inside.
  assert.ok(count(alone.outline) >= 6 && count(alone.detail) >= 3);
  assert.ok(alone.width <= 1608 && alone.height <= 1608);
  // Something wholly inside the box adds no lines.
  const inner = { outline: [[0.00005, 0.00005], [0.00005, 0.00015], [0.00015, 0.00015], [0.00015, 0.00005]], top: 10, windows: "none" };
  const both = drawing([box, inner], { turn: 0.6 });
  assert.deepEqual([both.outline, both.detail], [alone.outline, alone.detail]);
});
