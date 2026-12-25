import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { project } from "../../packages/opencities/src/builder/geo.mjs";
import { PHOTO_BANDS, PHOTO_SIZE } from "../../packages/opencities/src/engine/scenery-format.mjs";
import { regionHills, regionPhotos, regionTrees } from "../scripts/region-scenery.mjs";

const frame = { center: [40, -75], reach: 1000, low: -5 };
const map = project(frame.center);
const at = (east, north) => map.from([east * 2, north * 2]);
const bounds = (west, south, east, north) => [at(west, south).lon, at(west, south).lat, at(east, north).lon, at(east, north).lat];
const place = (east, north) => [at(east, north).lat, at(east, north).lon];
const plateau = (low, up) => ({ half: 1000, across: 2, low, steps: [up * 10, 0, 0, 0] });

test("regional hills blend overlapping ground in the common vertical datum", () => {
  const sources = [
    { place: { center: place(-300, 0) }, scene: { hills: plateau(-10, 25) }, bounds: bounds(-800, -800, 200, 800) },
    { place: { center: place(300, 0) }, scene: { hills: plateau(5, 2) }, bounds: bounds(0, -800, 800, 800) },
  ];
  const { half, across, steps } = regionHills(sources, frame);
  const step = (half * 2) / (across - 1);
  const row = [], start = ((across - 1) / 2) * across;
  let height = 0;
  for (let i = 0; i < start + across; i++) {
    height += steps[i];
    if (i >= start) row.push(height / 10);
  }
  const heightAt = (x) => row[Math.round((x + half) / step)];
  assert.equal(half, frame.reach);
  assert.ok(step >= 16 && step <= 24);
  assert.equal(steps.length, across * across);
  assert.equal(heightAt(-600), 20);
  assert.equal(heightAt(600), 12);
  assert.ok(heightAt(200) > 12 && heightAt(200) < 20);
  assert.equal(heightAt(-1000), 5);
  assert.ok(row.filter((_, i) => i * step - half > 60 && i * step - half < 340)
    .every((v, i, own) => !i || Math.abs(v - own[i - 1]) < 3));
});

test("regional trees keep north and east, prefer the owning source, and retain their height", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "opencities-region-trees-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const source = (id, center, extent, rows) => {
    const own = join(folder, id), data = Buffer.alloc(rows.length * 6);
    rows.flat().forEach((v, i) => data.writeInt16LE(v, i * 2));
    mkdirSync(own);
    writeFileSync(join(own, "trees.bin"), data);
    return { folder: own, place: { center }, bounds: extent };
  };
  const left = source("left", place(-300, 100), bounds(-800, -800, 200, 800), [[600, 0, 85], [600, 0, 90], [1400, 0, 95]]);
  const right = source("right", place(300, 100), bounds(0, -800, 800, 800), [[-600, 0, 95], [600, -400, 73]]);
  const trees = regionTrees([left, right], frame);
  assert.equal(trees.length, 12);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => trees.readInt16LE(i * 2)), [0, 200, 85, 1200, -200, 73]);
});

test("regional aerials line up and use the sharpest photo of the first source covering each point", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "opencities-region-photos-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const source = async (id, center, extent, widths, colors) => {
    const own = join(folder, id);
    mkdirSync(own);
    for (const [i, name] of PHOTO_BANDS.entries()) {
      await sharp({ create: { width: 256, height: 256, channels: 3, background: colors[i] } })
        .webp({ lossless: true }).toFile(join(own, `${name}.webp`));
    }
    return { folder: own, place: { center, photos: widths }, bounds: extent };
  };
  const top = await source("top", place(0, 100), bounds(-350, -200, 350, 400), [80, 180, 500], ["#ff2525", "#fbe030", "#393939"]);
  const base = await source("base", place(150, 0), bounds(-700, -700, 700, 700), [300, 600, 900], ["#246de0", "#246de0", "#246de0"]);
  const out = join(folder, "region");
  const widths = await regionPhotos([top, base], frame, out);
  assert.deepEqual(await regionPhotos([], frame, join(folder, "empty")), null);
  assert.equal(widths.length, PHOTO_BANDS.length);
  assert.ok(widths[0] < widths[1] && widths[1] < widths[2] && widths[2] >= frame.reach);
  for (const name of PHOTO_BANDS) {
    const dimensions = await Promise.all(["", "-small", "-first"].map((size) => sharp(join(out, `${name}${size}.webp`)).metadata()));
    for (const { width, height } of dimensions) {
      assert.equal(width, height);
      assert.ok(width <= 4096 && width % PHOTO_SIZE === 0);
    }
    assert.ok(dimensions[2].width <= 512);
  }
  const image = await sharp(join(out, "near.webp")).raw().toBuffer({ resolveWithObject: true });
  const pixel = (east, north) => {
    const x = Math.floor((0.5 + east / (2 * widths[0])) * image.info.width);
    const y = Math.floor((0.5 - north / (2 * widths[0])) * image.info.height);
    const offset = (x + y * image.info.width) * image.info.channels;
    return [...image.data.subarray(offset, offset + 3)];
  };
  const [red, green, blue] = pixel(0, 100);
  assert.ok(red > 220 && green < 80 && blue < 80);
  const yellow = pixel(110, 100);
  assert.ok(yellow[0] > 220 && yellow[1] > 180);
  assert.ok(pixel(0, -100)[0] < 90);

  const far = await sharp(join(out, "far.webp")).raw().toBuffer({ resolveWithObject: true });
  const left = Math.floor((0.5 - 690 / (2 * widths[2])) * far.info.width);
  const offset = (left + far.info.width * (far.info.height / 2)) * far.info.channels;
  assert.ok(far.data[offset + 2] > 180, "the far band covers the city's edge");
});

test("one-meter aerial tiles follow both downtowns without filling the gap", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "opencities-detail-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const sources = [];
  for (const x of [-6000, 6000]) {
    const own = join(folder, String(x));
    mkdirSync(own);
    for (const name of PHOTO_BANDS) {
      await sharp({ create: { width: 512, height: 512, channels: 3, background: x < 0 ? "#ff0000" : "#0000ff" } })
        .webp({ lossless: true }).toFile(join(own, name + ".webp"));
    }
    sources.push({folder:own,place:{center:place(x,0),photos:[256,520,1100]},bounds:bounds(x-1000,-1000,x+1000,1000)});
  }
  const tiles = new Map();
  await regionPhotos(sources,{...frame,reach:7100},join(folder,"out"),tiles);
  assert.ok(tiles.size > 0 && tiles.size < 40);
  assert(!tiles.has(64 * 128 + 64));
  for (const x of [-6000,6000]) {
    const bytes = tiles.get(64 * 128 + 64 + Math.floor(x / PHOTO_SIZE));
    assert.ok(bytes);
    const {data,info} = await sharp(bytes).raw().toBuffer({resolveWithObject:true});
    assert.equal(info.width, PHOTO_SIZE + 4);
    assert.ok(data[(12 * info.width + 128) * 3 + (x < 0 ? 0 : 2)] > 220);
  }
});
