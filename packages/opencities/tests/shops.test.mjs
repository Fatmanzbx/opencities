import assert from "node:assert/strict";
import * as THREE from "three";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { flatten } from "../src/engine/data.ts";
import { groundOf } from "../src/engine/hills.ts";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { nowIn, openNow, readHours } from "../src/engine/explore/hours.ts";
import { signalsNear, streetOf } from "../src/engine/explore/posts.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { hang, shopsOf } from "../src/engine/explore/shops.ts";

const at = (hours, day, h, m = 0) => openNow(readHours(hours), [day, h * 60 + m]);
test("opening hours", () => {
  const shop = "Mo-Fr 08:00-20:00; Sa 09:00-18:30; Su off";
  assert.deepEqual(at(shop, 0, 12), { open: true, at: 1200 });
  assert.deepEqual(at(shop, 0, 7), { open: false, at: 480, days: 0 });
  assert.deepEqual(at(shop, 0, 20), { open: false, at: 480, days: 1 });
  assert.deepEqual(at(shop, 5, 19), { open: false, at: 480, days: 2 });
  // A bar that closes after midnight is still open early the next day.
  assert.deepEqual(at("Mo-Th 17:00-02:00; Fr,Sa 17:00-03:00", 5, 1), { open: true, at: 180 });
  assert.deepEqual(at("11:00-14:00,17:00-22:00", 2, 15), { open: false, at: 1020, days: 0 });
  assert.deepEqual(at("Mo-Fr 08:00-17:00, Sa 09:00-12:00", 5, 10), { open: true, at: 720 });
  assert.deepEqual(at("24/7", 3, 3), { open: true });
});
test("hours that aren't fully understood claim nothing", () => { for (const h of ["by appointment", "Mo-Fr 11:30+", "Mar-Oct Mo-Su 12:00-22:00", "", "off"]) assert.equal(readHours(h), null, h); });
test("the time is the place's own", () => assert.deepEqual(nowIn("America/Chicago", new Date("2026-12-24T03:30:00Z")), [2, 21 * 60 + 30]));

const places = new URL("../../../places/", import.meta.url), read = (f) => JSON.parse(readFileSync(new URL(f, places), "utf8"));
for (const id of ["us/chicago", "us/san-francisco"]) test(`signs in ${id} hang on outside walls and never overlap`, () => {
  const scene = read(`${id}/scene.json`), place = read(`${id}/place.json`), file = read(`${id}/street.json`), ground = scene.hills ? groundOf(scene.hills) : () => 0, flat = flatten(place.center), taken = new Map(), signs = [];
  const world = worldOf(solidsOf(scene, ground, true), ground, scene.decks ?? []), roads = roadsOf(scene.roads);
  const shops = file.shops.slice(0, 1500);
  for (const s of shops) { const [x, y] = flat(s.at), sign = hang(world, roads, s, [x / 2, -y / 2], taken); if (sign) signs.push(sign); }
  assert.ok(signs.length > shops.length * 0.5, `${signs.length} of ${shops.length}`);
  for (const [i, a] of signs.entries()) for (const b of signs.slice(i + 1)) {
    if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7 || a.nx * b.nx + a.nz * b.nz < 0.99 || Math.abs((b.x - a.x) * a.nx + (b.z - a.z) * a.nz) > 0.5) continue;
    assert.ok(Math.abs((b.x - a.x) * a.nz - (b.z - a.z) * a.nx) >= (a.wide + b.wide) / 2, `${a.shop.name} and ${b.shop.name}`);
  }
});
test("traffic lights stand beside a crossing, facing the drivers, and take turns", () => {
  // Two main streets of 12 meters, in half meters, that cross in the middle.
  const roads = roadsOf([[12, -400, 0, 400, 0], [12, 0, -400, 0, 400]]), all = signalsNear(roads, 0, 0, 100);
  assert.equal(all.length, 4);
  for (const s of all) {
    assert.ok(roads.edge(s.x, s.z) > 0.4);
    // Drivers come from outside, so the light faces away from the crossing.
    assert.ok(s.x * Math.sin(s.turn) + s.z * Math.cos(s.turn) > 0);
    // On the right side of someone driving toward the crossing.
    const dx = -Math.sin(s.turn), dz = -Math.cos(s.turn);
    assert.ok(s.x * -dz + s.z * dx > 0);
  }
  assert.equal(all.filter((s) => s.first).length, 2);
  assert.equal(signalsNear(roadsOf([[6, -400, 0, 400, 0], [6, 0, -400, 0, 400]]), 0, 0, 100).length, 0);
});
test("a lamp knows its own street", () => assert.equal(streetOf(roadsOf([[12, -400, 0, 400, 0], [6, 0, -400, 0, 400]]), [30, 8, 6, 12]).road, 0));

function signFixture(t, centers) {
  t.mock.method(performance, "now", () => 0);
  const pen = { measureText: (text) => ({ width: text.length * 10 }), fillRect() {}, strokeRect() {}, fillText() {} };
  const doc = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { if (doc) globalThis.document = doc; else delete globalThis.document; });
  const renderer = { initTexture() {}, copyTextureToTexture() {} }, ground = () => 0, noRoof = () => -Infinity;
  const blocks = solidsOf({ buildings: centers.map((x) => [`w${x}`, 20, 2 * x - 15, -15, 2 * x + 15, -15, 2 * x + 15, 15, 2 * x - 15, 15]) }, ground, true);
  const world = worldOf([], ground, []), roads = roadsOf([[12, -100, -45, 220, -45]]);
  const file = { shops: centers.map((x) => ({ id: `n${x}`, kind: "cafe", name: "Cafe", at: [x, 0] })), timeZone: "UTC" };
  const shops = shopsOf(new THREE.Scene(), world, roads, file, (at) => at, {}, true);
  t.after(() => shops.dispose());
  const follow = (solids) => { world.setSolids(solids, noRoof); shops.follow(renderer, 0, 20, solids); };
  return { shops, blocks, follow };
}

test("a streamed shop sign follows its wall arriving, leaving and returning", (t) => {
  const { shops, blocks, follow } = signFixture(t, [0]);
  follow([]);
  assert.equal(shops.count(), 0);
  follow(blocks);
  assert.equal(shops.count(), 1);
  follow([]);
  assert.equal(shops.count(), 0);
  follow(blocks);
  assert.equal(shops.count(), 1);
});

test("a sign waiting for the next frame loses its wall before it can be drawn", (t) => {
  const { shops, blocks, follow } = signFixture(t, [0, 22, 44, 84]);
  follow(blocks);
  assert.equal(shops.count(), 3);
  follow(blocks.slice(0, 3));
  assert.equal(shops.count(), 3);
  follow(blocks);
  assert.equal(shops.count(), 4);
});
