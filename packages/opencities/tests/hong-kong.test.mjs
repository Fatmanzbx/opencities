import assert from "node:assert/strict";
import { test } from "node:test";
import { settle, unpack } from "../src/builder/gedtm.mjs";
import { shapeBridge } from "../src/builder/bridges.mjs";
import { countryOf } from "../src/builder/places.mjs";
import { typicalBy } from "../src/builder/scene.mjs";
import { heightOf, LOCAL } from "../src/builder/sections.mjs";

test("Hong Kong gets its own country code, and other places keep theirs", () => {
  assert.deepEqual(countryOf({ region: "Hong Kong", "ISO3166-2-lvl3": "CN-HK", country: "China", country_code: "cn" }), { code: "hk", country: "Hong Kong SAR, China", region: null });
  assert.deepEqual(countryOf({ state: "Shanghai", "ISO3166-2-lvl4": "CN-SH", country: "China", country_code: "cn" }), { code: "cn", country: "China", region: "Shanghai" });
});

test("homes in Hong Kong have lower floors, and nothing else changes", () => {
  const flats = { building: "apartments", "building:levels": "40" }, office = { building: "office", "building:levels": "40" };
  assert.equal(heightOf(flats, 0, LOCAL.hk.home)[0].toFixed(1), "128.6");
  assert.deepEqual(heightOf(office, 0, LOCAL.hk.home), heightOf(office, 0));
  assert.deepEqual(heightOf(flats, 0, LOCAL.us?.home), heightOf(flats, 0));
  assert.deepEqual(heightOf({ ...flats, height: "150" }, 0, LOCAL.hk.home), [150, 2]);
});

test("a false hill on a flat street comes down, and a real slope stays", () => {
  const at = (east) => ({ lat: 22.28, lon: 114.15 + east / 103000 }), east = (lon) => (lon - 114.15) * 103000, way = (highway, tags) => [{ geometry: Array.from({ length: 21 }, (_, i) => at(i * 50)), tags: { highway, ...tags } }];
  const bump = (lat, lon) => 4 + 40 * Math.exp(-(((east(lon) - 500) / 60) ** 2)), slope = (lat, lon) => 4 + 0.05 * east(lon), top = at(500);
  assert.ok(settle(bump, way("primary"))(top.lat, top.lon) < 20);
  assert.ok(Math.abs(settle(slope, way("primary"))(top.lat, top.lon) - 29) < 0.5);
  assert.equal(settle(bump, way("primary", { bridge: "yes" }))(top.lat, top.lon), bump(top.lat, top.lon), "a bridge says nothing about the ground");
  assert.equal(settle(() => null, way("primary"))(top.lat, top.lon), null);
  const peak = (lat, lon) => 390 + bump(lat, lon);
  assert.equal(settle(peak, way("primary"))(top.lat, top.lon), peak(top.lat, top.lon), "hillsides keep their height");
});

test("numbers stored as differences come back whole", () => {
  const values = [5, 6.5, -2, 400], raw = Buffer.alloc(16);
  let before = 0;
  values.forEach((v, i) => { const b = Buffer.alloc(4); b.writeFloatLE(v); const n = b.readUInt32LE(); if (i % 2 === 0) before = 0; raw.writeUInt32LE((n - before) >>> 0, i * 4); before = n; });
  assert.deepEqual([...unpack(raw, 2, { predictor: 2, bytes: 4, float: true })], values);
});

test("a bridge with masts has one tapering pole at each tower", () => {
  const b = { type: "stayed", deck: 77, width: 52, color: "#ffffff", towerColor: "#c9c7c0", mast: { base: 10, tip: 3, metalFrom: 175, metal: "#b9c1c5" }, stays: 10, backStays: "sides", towers: [{ at: [22.328683, 114.1147421], top: 295 }, { at: [22.3228293, 114.122362], top: 295 }], ends: [[22.3303, 114.1126], [22.3212, 114.1245]] };
  const { beams } = shapeBridge(b, [22.288, 114.168], () => null), poles = beams.filter(([color]) => color === "#c9c7c0" || color === "#b9c1c5");
  assert.ok(poles.every(([, , x, y, , u, v]) => x === u && y === v), "poles stand upright");
  assert.equal(Math.max(...poles.map((p) => p[7])), 590);
  assert.ok(poles[0][1] > poles[13][1]);
  assert.equal(beams.length - poles.length, 2 * 2 * 2 * 10);
});

test("a building without a height is compared with its own kind", () => {
  const some = (building, levels, size) => Array.from({ length: 24 }, (_, i) => ({ size, t: { building, "building:levels": String(levels + (i % 3)) } }));
  const usual = typicalBy([...some("apartments", 40, 200), ...some("house", 2, 200), ...some("yes", 2, 200), ...some("yes", 30, 200)], 3.2), of = (building) => usual({ size: 200, t: { building } });
  assert.ok(of("apartments") > 120);
  assert.ok(of("house") < 15);
  assert.ok(of("yes") < 15, "the lower quarter, because towers are recorded first");
  assert.ok(of("kiosk") < 15, "a kind too rare to judge counts as unknown");
});
