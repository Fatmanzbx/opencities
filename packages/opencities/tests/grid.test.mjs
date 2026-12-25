import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { project } from "../src/builder/geo.mjs";
import { elevationOf } from "../src/builder/elevation.mjs";
import { checkJoins, placeFolders } from "../src/check.mjs";
import { tileOf } from "../src/engine/grid.ts";
import { zeroOf } from "../src/engine/sea.mjs";
import { cut } from "../src/engine/squares.ts";

const root = new URL("../../../places/", import.meta.url).pathname;
const read = (id, file) => JSON.parse(readFileSync(`${root}${id}/${file}`, "utf8"));
/** A small building on a map, given by its spot on Earth. */
const house = (center, [lat, lon], id) => { const [x, y] = project(center).to({ lat, lon }); return [id, 20, x - 10, y - 10, x + 10, y - 10, x + 10, y + 10, x - 10, y + 10]; };
const sceneOf = (buildings) => ({ reach: 5000, buildings, stadiums: [], roads: [], green: [], water: [], land: [], piers: [], islands: [] });
const keysOf = (center, spots, stream) => cut(sceneOf(spots.map((s, i) => house(center, s, `w${i + 1}`))), center, undefined, undefined, stream).spots.map((s) => s.key);
/** Whether one tile is the other, or holds it. */
const nested = (a, b) => { const [p, q] = [a, b].map((k) => k.split("_").map(Number)).sort((m, n) => m[0] - n[0]), k = 2 ** (q[0] - p[0]); return Math.floor(q[1] / k) === p[1] && Math.floor(q[2] / k) === p[2]; };

test("tiles are the standard web map tiles", () => {
  assert.deepEqual(tileOf([0, 0], 0), [0, 0]);
  assert.deepEqual(tileOf([0.001, -0.001], 1), [0, 0]);
  assert.deepEqual(tileOf([-0.001, 0.001], 1), [1, 1]);
  // Worked out by hand from the formula on the OpenStreetMap wiki.
  for (const [lat, lon] of [[39.9524, -75.1636], [-33.861, 151.2153], [69.65, 18.96]]) {
    const n = 2 ** 16, r = (lat * Math.PI) / 180;
    assert.deepEqual(tileOf([lat, lon], 16), [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)]);
  }
});

test("Philadelphia and Camden give a shared spot the same tile", () => {
  const [a, b] = ["us/philadelphia", "us/camden"].map((id) => read(id, "place.json").center);
  // On both sides of the river, away from the edge of a tile.
  for (const spot of [[39.9465, -75.1405], [39.9525, -75.139], [39.9445, -75.1295], [39.9535, -75.1345]]) assert.deepEqual(keysOf(a, [spot]), keysOf(b, [spot]));
});

test("a building that Philadelphia and Camden both hold is in the same tile, or one tile holds the other", () => {
  const where = (id) => {
    const { center, style } = read(id, "place.json"), out = new Map();
    for (const [key, { b }] of cut(read(id, "scene.json"), center).rows) for (const [, name, , ...ring] of b) if (name) out.set(name, { key, ring: ring.length });
    return { out, style };
  };
  const a = where("us/philadelphia").out, b = where("us/camden").out, both = [...a.keys()].filter((id) => b.has(id));
  assert.ok(both.length > 50, `only ${both.length} buildings are on both maps`);
  // Each map rounds corners to half a meter from its own center, so a building right on a line may fall either way.
  const apart = both.filter((id) => !nested(a.get(id).key, b.get(id).key));
  assert.ok(apart.length <= both.length * 0.02, `${apart.length} of ${both.length} buildings are in different places on the grid`);
});

for (const [name, center] of [["south of the equator", [-33.861, 151.2153]], ["across the date line", [-16.8, 179.995]], ["in the far north", [78.2232, 15.6267]]]) test(`squares work ${name}`, () => {
  const spots = [-0.012, 0, 0.012].flatMap((d) => [-0.012, 0, 0.012].map((e) => [center[0] + d, center[1] + e]));
  for (const stream of [false, true]) {
    const keys = keysOf(center, spots, stream);
    assert.equal(new Set(keys).size, keys.length);
    for (const key of keys) {
      const [zoom, x, y] = key.split("_").map(Number);
      assert.ok(x >= 0 && x < 2 ** zoom && y >= 0 && y < 2 ** zoom, key);
    }
    // Every building's square is the tile it stands in.
    for (const s of spots) { const [key] = keysOf(center, [s], stream), [zoom] = key.split("_").map(Number); assert.equal(key, [zoom, ...tileOf(s, zoom)].join("_")); }
  }
});

test("a spot past the date line has the same tile from either side", () => {
  assert.deepEqual(tileOf([-16.8, 180.004], 16), tileOf([-16.8, -179.996], 16));
  assert.deepEqual(keysOf([-16.8, 179.98], [[-16.8, 180.004]]), keysOf([-16.8, -179.98], [[-16.8, -179.996]]));
});

test("a busy tile is divided into its own four", () => {
  const center = [39.95, -75.16], spots = Array.from({ length: 6400 }, (_, i) => [39.94 + (i % 80) * 0.00025, -75.17 + Math.floor(i / 80) * 0.00025]), { spots: list, rows } = cut(sceneOf(spots.map((s, i) => house(center, s, `w${i + 1}`))), center);
  assert.ok(list.some((s) => Number(s.key.split("_")[0]) > 13));
  assert.equal([...rows.values()].reduce((n, r) => n + r.b.length, 0), spots.length);
  for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) assert.ok(!nested(a.key, b.key), `${a.key} and ${b.key} overlap`);
});

test("every place says how high above the sea its zero is", () => {
  for (const folder of placeFolders(root)) {
    const [place, scene] = ["place.json", "scene.json"].map((f) => JSON.parse(readFileSync(`${folder}/${f}`, "utf8")));
    assert.deepEqual(checkJoins(place, scene), [], folder);
  }
  const place = { center: [40, -75] }, scene = { reach: 3000 };
  assert.match(checkJoins(place, scene)[0], /npm run elevation/);
  assert.match(checkJoins({ ...place, elevation: 3 }, { ...scene, hills: { low: 3 } })[0], /Take it out/);
  assert.match(checkJoins({ ...place, elevation: "high" }, scene)[0], /can't be/);
  assert.match(checkJoins({ center: [85.04, 0], elevation: 0 }, scene)[0], /pole/);
});

test("a map's own low point wins, then what its place says, then the sea", () => {
  assert.equal(zeroOf({ low: -5 }, { elevation: 9 }), -5);
  assert.equal(zeroOf({}, { elevation: 331 }), 331);
  assert.equal(zeroOf(undefined, { elevation: 177 }), 177);
  assert.equal(zeroOf(undefined, {}), 0);
});

test("the zero is found from real heights, on flat maps and on hills", () => {
  const grid = { half: 100, across: 3 };
  // The west side is a lake, which doesn't count.
  const lake = { water: [[-400, -400, -100, -400, -100, 400, -400, 400]], land: [] };
  assert.equal(elevationOf([170, 180, 181, 170, 180, 182, 170, 180, 183], grid, lake), 181);
  const steps = [0, 100, 100, -200, 100, 100, -200, 100, 100], hills = { half: 100, across: 3, steps };
  assert.equal(elevationOf([330, 340, 350, 330, 340, 350, 330, 340, 350], grid, { hills }), 330);
  // A few meters from the sea is noise.
  assert.equal(elevationOf([2, 12, 22, 2, 12, 22, 2, 12, 22], grid, { hills }), 0);
});
