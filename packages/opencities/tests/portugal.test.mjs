import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { endsAtBorder, fillGaps, PHOTOS, photosAt } from "../src/builder/ground.mjs";
import { groundOf, PORTUGAL } from "../src/builder/portugal.mjs";
import { groundCredit, groundStep, hasMountains } from "../src/builder/records.mjs";

const pixel = async (rgb, options) => [...(await sharp(await fillGaps(await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).png().toBuffer(), options)).raw().toBuffer()).subarray(0, 3)];

test("Portugal's photos cover the mainland, and are see-through past the coast", () => {
  for (const at of [[39.605, -9.0765], [38.71, -9.14]]) assert.equal(photosAt("pt", at), PHOTOS.pt);
  // Madeira and the Azores have their own surveys.
  assert.equal(photosAt("pt", [32.65, -16.91]), null);
  assert.ok(endsAtBorder(PHOTOS.pt));
  const address = new URL(PHOTOS.pt.at([-9.09, 39.59, -9.07, 39.61], 512));
  assert.deepEqual(["BBOX", "FORMAT", "TRANSPARENT", "LAYERS"].map((k) => address.searchParams.get(k)), ["39.59,-9.09,39.61,-9.07", "image/png", "TRUE", "Ortos2025-RGB"]);
  assert.match(PHOTOS.pt.at([-9.09, 39.59, -9.07, 39.61], 512, { infrared: true }), /Ortos2025-IRG/);
});

test("a gray street stays gray in Portugal, and Rio's photos keep their own correction", async () => {
  const [r, , b] = await pixel([129, 127, 129], { cast: PHOTOS.pt.cast });
  assert.ok(r >= b && r - b < 16);
  // What Rio's gave before other countries could choose, dark and bright.
  assert.deepEqual([await pixel([100, 100, 100]), await pixel([180, 180, 180])], [await pixel([100, 100, 100], { cast: [0.99, 0.97, 1.1] }), await pixel([180, 180, 180], { cast: [0.99, 0.97, 1.1] })]);
  assert.equal((await pixel([100, 100, 100]))[2], Math.floor((111.4 + 10 * 1.05) * 1.1));
});

test("Portugal's ground is read between tiles, and the sea is left out", () => {
  // Four tiles of 2 by 2 pixels cover the world. The west is 40 m high, the northeast 80 m, and the southeast is sea.
  const tile = (m) => Buffer.from(Array.from({ length: 4 }, () => [(m + 32768) >> 8, (m + 32768) & 255, 0]).flat());
  const ground = groundOf((x, y) => (x === 0 ? tile(40) : x === 1 ? tile(y === 0 ? 80 : 0) : undefined), 1, 2);
  assert.equal(ground(60, -90), 40);
  assert.equal(ground(60, 90), 80);
  // Halfway between the west and the northeast.
  assert.ok(Math.abs(ground(70, 0) - 60) < 0.01);
  assert.equal(ground(-60, 90), null);
  // On the shore only the land counts.
  assert.equal(ground(-60, 0), 40);
});

test("only Nazaré gets the laser scan and mountain ground so far", () => {
  assert.equal(groundCredit([39.605, -9.0765]), PORTUGAL);
  assert.ok(hasMountains([39.605, -9.0765]));
  assert.equal(groundStep([39.605, -9.0765]), 10);
  assert.equal(groundCredit([38.709, -9.169]), null);
  assert.equal(groundStep([-22.95, -43.2]), null);
});
