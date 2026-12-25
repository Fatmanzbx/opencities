import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";
import * as THREE from "three";
import { tileOf } from "../../packages/opencities/src/engine/grid.ts";
import { groundIn, wanted } from "../../packages/opencities/src/engine/world.ts";
import { ACROSS, boxOf, CELLS, FULL, keyOf, SIMPLE, UNITS } from "../../packages/opencities/src/engine/world-format.mjs";
import { headOf, heights, makeTiles, shares } from "../scripts/tiles.mjs";

const work = mkdtempSync(join(tmpdir(), "opencities-world-")), M = 111320;
after(() => rmSync(work, { recursive: true, force: true }));
const json = (f) => JSON.parse(readFileSync(f, "utf8"));

/** A small prepared place with sloping ground, a grid of buildings, streets and one plain photo. */
async function place(id, center, { reach = 700, tone = 120, ids = (n) => `${id}-${n}`, extra = {}, spots = null } = {}) {
  const folder = join(work, "places", id), half = reach * 1.05, across = 12, wide = M * Math.cos((center[0] * Math.PI) / 180);
  mkdirSync(join(folder, "squares/a"), { recursive: true });
  // One slope for the whole Earth, so maps that overlap agree on it.
  const up = Array.from({ length: across * across }, (_, k) => { const x = -half + ((k % across) * 2 * half) / (across - 1), y = half - (Math.floor(k / across) * 2 * half) / (across - 1); return Math.round(((center[0] + y / M) * 1000 % 7 + (center[1] + x / wide) * 100 % 5 + 20) * 10); });
  const b = [], at = spots ?? Array.from({ length: 49 }, (_, k) => [((k % 7) - 3) * 190, (Math.floor(k / 7) - 3) * 190]);
  at.forEach(([x, y], n) => { const [e, s] = [Math.round(x * 2), Math.round(y * 2)]; b.push([n, ids(n), n % 5 ? 20 : 160, e - 20, s - 20, e + 20, s - 20, e + 20, s + 20, e - 20, s + 20]); });
  const edge = Math.round(half * 2), ring = [-edge, -edge, edge, -edge, edge, edge, -edge, edge];
  const base = { reach, land: [ring], green: [], water: [[-edge, -40, edge, -40, edge, 40, -edge, 40]], islands: [], piers: [], stadiums: [], roads: [[12, -edge, 100, edge, 100]], hills: { half, across, low: 0, steps: up.map((v, i) => v - (i ? up[i - 1] : 0)) }, decks: [[12, -edge, 0, 60, edge, 0, 60]], posts: [[0, 0, 60, 0, 12]], inland: true, ...extra };
  writeFileSync(join(folder, "squares/a/base.json"), JSON.stringify(base));
  writeFileSync(join(folder, "squares/a/s.json"), JSON.stringify({ b, p: [], t: [] }));
  writeFileSync(join(folder, "place.json"), JSON.stringify({ id, center, reach, style: "city", photos: [reach * 0.2, reach * 0.46, half], squares: { made: "a", spots: [{ key: "s" }] } }));
  writeFileSync(join(folder, "trees.bin"), Buffer.from(Int16Array.from([200, 200, 90, -300, 100, 120]).buffer));
  for (const n of ["near", "mid", "far"]) await sharp({ create: { width: 256, height: 256, channels: 3, background: { r: tone, g: tone, b: tone } } }).webp({ lossless: true }).toFile(join(folder, `${n}.webp`));
  return id;
}
const make = (ids, to) => makeTiles(ids, join(work, "places"), join(work, to));
/** Every tile under the root, by its key. */
function read(to) {
  const all = new Map(), root = json(join(work, to, "root.json")).tiles;
  const walk = (key, entry) => { const tile = json(join(work, to, `${entry[0]}.json`)), [zoom, x, y] = key.split("_").map(Number); all.set(key, { tile, entry }); for (const [cell, kid] of Object.entries(tile.kids ?? {})) walk(keyOf([FULL, ...SIMPLE][SIMPLE.indexOf(zoom)], x * ACROSS + (cell % ACROSS), y * ACROSS + Math.floor(cell / ACROSS)), kid); };
  for (const [key, entry] of Object.entries(root)) walk(key, entry);
  return all;
}
const buildings = (all) => [...all].filter(([k]) => k.startsWith(`${FULL}_`)).flatMap(([, { tile }]) => tile.towns.flatMap((t) => t.b.map((r) => r[1])));

const PAIR = [[39.95, -75.16], [39.95, -75.149]];
await place("a", PAIR[0], { tone: 110 });
await place("b", PAIR[1], { tone: 130 });

test("a tile's box holds the spots that are in it, all over the Earth", () => {
  for (const at of [[39.95, -75.16], [-33.86, 151.2], [-16.8, 179.99], [-16.8, -179.99], [78.2, 15.6], [0.001, 0.001]]) for (const zoom of [FULL, ...SIMPLE]) {
    const [w, s, e, n] = boxOf(zoom, ...tileOf(at, zoom));
    assert.ok(w <= at[1] && at[1] <= e && s <= at[0] && at[0] <= n, `${at} at ${zoom}`);
  }
});

test("every spot belongs to exactly one place", () => {
  const places = [headOf("a", { center: PAIR[0], reach: 700 }), headOf("b", { center: PAIR[1], reach: 700 }), headOf("c", { center: [39.955, -75.155], reach: 500 })];
  const box = [-75.18, 39.94, -75.13, 39.965], parts = shares(box, places);
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
    const x = box[0] + ((i + 0.5) / 40) * (box[2] - box[0]), y = box[1] + ((j + 0.5) / 40) * (box[3] - box[1]), on = ([w, s, e, n]) => x > w && x < e && y > s && y < n;
    assert.equal(parts.filter((p) => on(p.box)).length, places.some((p) => on(p.box)) ? 1 : 0);
  }
});

test("each building is in exactly one full tile, even when two maps have it", async () => {
  await place("same-1", [10, 10], { spots: [[0, 0], [300, 0]], ids: (n) => `w${n}` });
  // The same two buildings, half a meter off, as rounding leaves them.
  const shift = 500 / (M * Math.cos((10 * Math.PI) / 180));
  await place("same-2", [10, 10 + shift], { spots: [[-499.5, 0], [-200, 0.5]], ids: (n) => `w${n}` });
  await make(["same-1", "same-2"], "same");
  assert.deepEqual(buildings(read("same")).sort(), ["w0", "w1"]);
  await make(["a", "b"], "pair");
  const all = buildings(read("pair"));
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.length > 49);
});

test("neighboring tiles meet at the same heights, also where one map ends in another", () => {
  const level = (k) => (lon, lat) => k + lon * 100 % 5 + lat * 100 % 7, places = PAIR.map((center, i) => ({ ...headOf(String(i), { center, reach: 700 }), height: level(10 + i) }));
  const [x, y] = tileOf([39.95, -75.1545], FULL), a = boxOf(FULL, x, y), b = boxOf(FULL, x + 1, y), side = CELLS + 3, one = heights(a, places), two = heights(b, places);
  for (let j = 1; j <= CELLS + 1; j++) assert.equal(one[j * side + CELLS + 1], two[j * side + 1]);
  // The ground people see has no crack there either.
  const up = (h) => Float32Array.from(h, (v) => v / 10), left = groundIn(up(one), 0, 0, 900, 900), right = groundIn(up(two), 900, 0, 900, 900);
  for (let z = 5; z < 900; z += 37) assert.ok(Math.abs(left(900, z) - right(900, z)) < 0.001);
});

test("a raised road goes on over the edge of a tile at the same spot and height", () => {
  const ends = new Map();
  for (const [key, { tile }] of read("pair")) if (tile.decks) {
    const [, x] = key.split("_").map(Number);
    for (const [, , , ...line] of tile.decks) for (const p of [line.slice(0, 3), line.slice(-3)]) if (p[0] === 0 || p[0] === UNITS) { const k = x + p[0] / UNITS; ends.set(k, [...(ends.get(k) ?? []), p[2]]); }
  }
  assert.ok(ends.size);
  for (const [at, up] of ends) assert.deepEqual(up, [60, 60], `at ${at}`);
});

test("photos match where two places meet", async () => {
  const all = [...read("pair")].filter(([k]) => k.startsWith(`${SIMPLE[0]}_`)), tones = [];
  for (const [, { entry }] of all) { const { channels } = await sharp(join(work, "pair", `${entry[1]}.webp`)).stats(); tones.push(channels[0].min, channels[0].max); }
  // 110 and 130 both move to the shade between them.
  assert.ok(Math.max(...tones.filter((t) => t !== 128)) - Math.min(...tones) <= 6, tones.join());
});

test("only the areas around a changed place are made again", async () => {
  await place("far", [-33.86, 151.2]);
  await make(["a", "b", "far"], "part");
  const before = read("part"), again = await make(["a", "b", "far"], "part");
  assert.equal(again.made, 0);
  await place("far", [-33.86, 151.2], { extra: { roads: [[20, -500, 300, 500, 300]] } });
  const place2 = json(join(work, "places/far/place.json"));
  writeFileSync(join(work, "places/far/place.json"), JSON.stringify({ ...place2, squares: { ...place2.squares, changed: 1 } }));
  const next = await make(["a", "b", "far"], "part"), now = read("part");
  assert.ok(next.kept > 0 && next.made > 0);
  for (const [k, { entry }] of before) if (boxOf(...k.split("_").map(Number))[1] > 0) assert.deepEqual(now.get(k).entry, entry);
  // Nothing old is left behind.
  assert.equal(readdirSync(join(work, "part")).length, now.size * 2 + 1);
});

test("places south of the equator, across the date line and in the far north are cut the same way", async () => {
  for (const [id, center] of [["south", [-33.86, 151.2]], ["date-line", [-16.8, 179.999]], ["north", [78.2, 15.6]]]) {
    await place(id, center);
    await make([id], id);
    const all = read(id);
    assert.equal(buildings(all).length, 49, id);
    assert.equal([...all.values()].reduce((n, { tile }) => n + (tile.trees ? Buffer.from(tile.trees, "base64").length / 6 : 0), 0), 2, id);
    for (const { tile } of all.values()) for (const t of tile.towns ?? []) for (const r of t.b) assert.ok(r.slice(3).every((v) => v > -400 && v < UNITS + 400), id);
  }
  const columns = new Set([...read("date-line").keys()].filter((k) => k.startsWith(`${FULL}_`)).map((k) => Number(k.split("_")[1])));
  assert.ok(columns.has(0) && columns.has(2 ** FULL - 1));
});

test("a place with something the tiles can't hold yet is refused", async () => {
  await place("falls", [5, 5], { extra: { falls: [{}] } });
  await assert.rejects(make(["falls"], "falls"), /falls has falls/);
});

test("the simple tiles are asked for before the full ones inside them", () => {
  const node = (zoom, x, size) => ({ key: keyOf(zoom, x, 0), zoom, x, y: 0, entry: ["", "", 1], box: new THREE.Box3(new THREE.Vector3(x * size, 0, 0), new THREE.Vector3((x + 1) * size, 100, size)) });
  const nodes = [node(15, 0, 900), node(15, 9, 900), node(13, 0, 3600), node(11, 0, 14400)], camera = new THREE.PerspectiveCamera(38, 1, 4, 60000);
  camera.position.set(400, 900, 400); camera.lookAt(450, 0, 450); camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  assert.deepEqual(wanted(nodes, { eye: camera.position, focus: new THREE.Vector3(450, 0, 450), frustum, far: 9000, reach: 6500 }).map((d) => d.key), ["11_0_0", "13_0_0", "15_0_0"]);
});
