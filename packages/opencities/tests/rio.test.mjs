import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { mergeHouses } from "../src/builder/blocks.mjs";
import { evenLight, fillGaps, photosAt, sinkSea, stepsOf } from "../src/builder/ground.mjs";
import { cityGround, hasMountains } from "../src/builder/records.mjs";
import { groundIn, pieceOf, setbacks, unmapped } from "../src/builder/rio.mjs";

const box = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], closed = (r) => [...r, r[0]];
const piece = (Tipo, ALTURA, extra = {}) => ({ attributes: { Tipo, ALTURA, cod_unico: 7, cod_projec: 7, ...extra }, geometry: { rings: [closed(box(-43.18, -22.91, 0.001))] } });

test("Rio's pieces give a height and an outline, and awnings are left out", () => {
  const q = pieceOf(piece("A101 - EDIFICACAO", 74.13));
  assert.equal(q.m, 74.1);
  assert.equal(q.ring.length, 4);
  assert.equal(q.main, true);
  assert.equal(pieceOf(piece("A102 - EDIFICACAO_FAVELA", 6)).favela, true);
  assert.equal(pieceOf(piece("A103 - PROJECAO_1", 40)).main, false);
  assert.equal(pieceOf(piece("A120 - MARQUISE", 13)), null);
  for (const m of [0, 1, 900, null]) assert.equal(pieceOf(piece("A101 - EDIFICACAO", m)), null);
});

test("only a tall building with several heights gets setbacks", () => {
  const at = (m, home) => ({ m, home, ring: box(-43.18, -22.91, 0.001) });
  assert.deepEqual(setbacks([at(20, 1), at(80, 1), at(60, 2), at(5, 3), at(9, 3)]).map((s) => s.tags.height), ["20", "80"]);
});

test("a house the map already has isn't added again", () => {
  const house = (x) => ({ main: true, m: 6, ring: box(x, -22.95, 0.0001) });
  assert.deepEqual(unmapped([house(-43.19), house(-43.18)], [box(-43.19, -22.95, 0.0001)]).map((q) => q.ring[0][0]), [-43.18]);
});

test("ground is read between heights, and unknown over the sea", () => {
  const tile = { width: 3, height: 3, pixels: [[0, 10, 20, 0, 10, 20, 0, 10, 20]], mask: null }, at = (t) => groundIn((x) => (x === 0 ? t : undefined), (lon) => lon, (lat) => lat);
  assert.equal(at(tile)(0.25, 0.25), 5);
  assert.equal(at({ ...tile, mask: [0, 0, 0, 0, 0, 0, 0, 0, 0] })(0.25, 0.25), undefined);
  assert.equal(at(tile)(0.25, 1.5), undefined);
});

test("Rio's photos and mountains stay in Rio", async () => {
  assert.ok(photosAt("br", [-22.944, -43.193]));
  assert.equal(photosAt("br", [-23.55, -46.63]), null);
  assert.ok(photosAt("fr", [48.85, 2.35]));
  assert.equal(photosAt("jp", [35.67, 139.75]), null);
  assert.equal(hasMountains([-22.944, -43.193]), true);
  assert.equal(hasMountains([40.7, -74]), false);
  assert.equal(await cityGround([10, 10], [9, 9, 11, 11]), null);
});

test("a photo's gaps become sea or land, never white", async () => {
  const see = Buffer.from([0, 0, 0, 0, 100, 100, 100, 255]), out = await sharp(await fillGaps(await sharp(see, { raw: { width: 2, height: 1, channels: 4 } }).png().toBuffer(), { wooded: () => false })).raw().toBuffer();
  assert.deepEqual([...out.subarray(0, 3)], [58, 82, 88]);
  assert.ok(Math.abs(out[3] - evenLight(100) * 0.99) < 1.5);
  const dry = await sharp(await fillGaps(await sharp(see, { raw: { width: 2, height: 1, channels: 4 } }).png().toBuffer(), { onLand: () => true })).raw().toBuffer();
  assert.deepEqual([...dry.subarray(0, 3)], [236, 234, 230], "a small gap on land is a white roof");
  const blank = await sharp(await fillGaps(await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer(), { onLand: () => true })).raw().toBuffer();
  assert.deepEqual([...blank.subarray(0, 3)], [112, 118, 94], "a large one is country without a photo");
  const dark = await sharp(await fillGaps(await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 6, g: 6, b: 6, alpha: 1 } } }).png().toBuffer(), { onLand: () => true, wooded: () => true })).raw().toBuffer();
  assert.ok(dark[1] > dark[0] && dark[1] > dark[2], "shade in the woods is green");
  // Brighter stays brighter.
  for (let l = 1; l < 256; l++) assert.ok(evenLight(l) > evenLight(l - 1) && evenLight(l) <= 255);
});

test("far hills sink where the coastline says there is sea", () => {
  const up = [5, 5, 5, 5, 5, 5, 5, 5, 0], out = sinkSea({ half: 100, across: 3, ring: 1, steps: stepsOf(up, 0) }, 0, ([x]) => (x < 0 ? false : x > 0 ? true : null));
  let sum = 0;
  assert.deepEqual(out.steps.map((s) => (sum += s) / 10), [-6, 5, 5, -6, 5, 5, -6, 5, 1.5]);
});

test("blocks on a steep hill stay small", () => {
  const houses = Array.from({ length: 12 }, (_, i) => ({ ring: box(i * 9, 0, 8), height: 6 })), flat = mergeHouses(houses, [], 400, 1), steep = mergeHouses(houses, [], 400, 1, ([x]) => x / 4);
  assert.ok(steep.length > flat.length);
});

test("a city's sections get the map's buildings too, and Rio keeps its own height limit", async () => {
  const { CITIES } = await import("../src/builder/records.mjs"), rio = CITIES.find((c) => c.source?.url.includes("124f1607b57d4292af5c0dfc2ff8572c")), ring = [[0, 0], [1, 0], [1, 1]];
  assert.deepEqual(rio.sections([{ home: 1, m: 9, ring }, { home: 1, m: 20, ring }], [{}], [{}]), []);
  assert.equal(rio.sections([{ home: 1, m: 9, ring }, { home: 1, m: 60, ring }], [{}], [{}]).length, 2);
});
