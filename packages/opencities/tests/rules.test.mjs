import assert from "node:assert/strict";
import { test } from "node:test";
import { FURTHEST, qualifies, reachOf, slug } from "../src/builder/places.mjs";
import { stepFor } from "../src/builder/ground.mjs";
import { buildScene, halfOf, includeCompleted } from "../src/builder/scene.mjs";
import { clip, join, landFrom } from "../src/builder/shapes.mjs";
import { area, project, tidy } from "../src/builder/geo.mjs";
import { treetops } from "../src/builder/canopy.mjs";
import { matcher } from "../src/builder/extract.mjs";
import { shapeBridge } from "../src/builder/bridges.mjs";
import { meaning } from "../src/engine/gesture.ts";
import { checkBridge, checkBuilding, checkBusiness, downloadOf } from "../src/check.mjs";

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

test("an arch bridge", () => {
  const arch = { top: 134, foot: 8, thick: 18, endThick: 57, apart: 30, panels: 28 };
  const b = { id: "arch", name: "Arch", by: "someone", type: "arch", deck: 52, width: 48, color: "#70777b", arch, towers: [{ at: at(-280, 0), top: 89 }, { at: at(280, 0), top: 89 }], ends: [at(-250, 0), at(250, 0)], shapeSources: ["https://example.org/arch"] };
  assert.deepEqual(checkBridge(b, "arch.json"), []);
  assert.match(checkBridge({ ...b, arch: undefined }, "arch.json").join(), /needs "arch"/);
  assert.match(checkBridge({ ...b, arch: { ...arch, top: 40 } }, "arch.json").join(), /needs "arch"/);
  assert.match(checkBridge({ ...b, type: "truss" }, "arch.json").join(), /only for bridges/);
  const { beams, cables } = shapeBridge(b, center, () => 52), steel = beams.filter((m) => m[1] <= 1);
  assert.equal(cables.length, 0);
  assert.ok(beams.every((m) => m.slice(1).every(Number.isFinite)));
  // Heights are in half meters. The steel reaches exactly from its feet to the published top.
  assert.equal(Math.max(...steel.flatMap((m) => [m[4], m[7]])), 268);
  assert.equal(Math.min(...steel.flatMap((m) => [m[4], m[7]])), 16);
  // Four stone towers, and nothing from one side to the other at the height of the traffic.
  assert.equal(beams.length - steel.length, 4);
  assert.ok(steel.every((m) => Math.abs(m[3] - m[6]) < 40 || [m[4], m[7]].every((z) => z > 120 || z < 98)));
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

test("a place's size is what a visitor downloads", () => {
  const same = Buffer.alloc(100_000, 1);
  assert.ok(downloadOf("scene.json", same) < 1000, "data travels compressed");
  assert.equal(downloadOf("far.webp", same), 100_000);
  assert.equal(downloadOf("far-small.webp", same), 0);
  assert.equal(downloadOf("preview.jpg", same), 0);
});

test("the widest map keeps its trees in place and its ground light, and smaller maps stay as sharp as before", () => {
  assert.ok(halfOf(FURTHEST) * 2 <= 32767);
  assert.ok((2 * halfOf(FURTHEST)) / stepFor(halfOf(FURTHEST), 20) <= 840);
  assert.equal(stepFor(halfOf(8000), 20), 20);
  assert.equal(stepFor(halfOf(12000), 32), 32);
});

test("large outdoor swimming pools become water, while indoor or tiny ones stay out", () => {
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => { const [lat, lon] = at(x, y); return { lat, lon }; });
  const { scene } = buildScene({
    center,
    reach: 1000,
    kind: "city",
    map: {
      buildings: [],
      parts: [],
      ground: [
        { type: "way", id: 1, tags: { leisure: "swimming_pool" }, geometry: rect(0, 0, 40, 20) }, // 20x10 = 200 m² -> kept
        { type: "way", id: 2, tags: { leisure: "swimming_pool", location: "indoor" }, geometry: rect(80, 0, 130, 40) }, // indoor -> skipped
        { type: "way", id: 3, tags: { leisure: "swimming_pool" }, geometry: rect(160, 0, 180, 16) }, // 10x8 = 80 m² -> skipped
      ],
    },
  });
  assert.equal(scene.water.length, 1);
  assert.equal(scene.green.length, 0);
});

test("confirmed completions replace stale construction tags only for the listed buildings", () => {
  const listed = { type: "way", id: 1, tags: { building: "construction", construction: "apartments", height: "60" } };
  const listedBuilding = { type: "way", id: 2, tags: { building: "construction", construction: "hospital" } };
  const elsewhere = { type: "way", id: 3, tags: { building: "construction", construction: "apartments" } };
  const finished = { type: "way", id: 4, tags: { building: "apartments", height: "32" } };
  const map = { buildings: [listed, listedBuilding, elsewhere, finished] };
  includeCompleted(map, ["w1", "w2", "w4"]);
  assert.deepEqual(listed.tags, { building: "apartments", height: "60" });
  assert.deepEqual(listedBuilding.tags, { building: "hospital" });
  assert.equal(elsewhere.tags.building, "construction");
  assert.deepEqual(finished.tags, { building: "apartments", height: "32" });
});
