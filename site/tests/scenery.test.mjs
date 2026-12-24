import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { prepareScenery } from "../scripts/scenery.mjs";

test("scenery keeps every tree and pads aerial tiles with the real neighboring pixels", async () => {
  const to = await mkdtemp(join(tmpdir(), "opencities-scenery-"));
  const from = new URL("../../places/us/philadelphia/", import.meta.url);
  const treeSource = await readFile(new URL("trees.bin", from));
  const photo = await sharp({ create: { width: 512, height: 512, channels: 3, background: "#a03030" } })
    .composite([{ input: { create: { width: 256, height: 512, channels: 3, background: "#30a030" } }, left: 256, top: 0 }])
    .webp({ lossless: true }).toBuffer();
  try {
    const manifest = await prepareScenery(to, treeSource, [photo, photo, photo]);
    const path = join(to, "squares", `scenery-${manifest.made}`);
    const rows = (data) => Array.from({ length: data.length / 6 }, (_, i) => [
      data.readInt16LE(i * 6), data.readInt16LE(i * 6 + 2), data.readInt16LE(i * 6 + 4),
    ]);
    const trees = [];
    for (const [key, size] of Object.entries(manifest.trees)) {
      const cell = await readFile(join(path, `${key}.bin`));
      assert.equal(cell.length, size);
      const own = rows(cell), [, x, z] = key.split("_").map(Number);
      assert.ok(own.every(([a, b]) => Math.floor(a / 800) === x && Math.floor(-b / 800) === z));
      trees.push(...own);
    }
    assert.deepEqual(trees.sort(), rows(treeSource).sort());
    assert.deepEqual(manifest.photos, [2, 2, 2]);
    const { data, info } = await sharp(join(path, "photo_0_0_0.webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [260, 260]);
    const pixel = (x) => data.subarray((130 * info.width + x) * 3, (130 * info.width + x) * 3 + 3);
    assert.ok(pixel(128)[0] > pixel(128)[1]);
    assert.ok(pixel(259)[1] > pixel(259)[0]);
    assert.deepEqual(await prepareScenery(to, treeSource, [photo, photo, photo]), manifest);
  } finally {
    await rm(to, { recursive: true, force: true });
  }
});
