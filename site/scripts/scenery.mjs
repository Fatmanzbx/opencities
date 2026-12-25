import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { DETAIL_GRID, PHOTO_PAD, PHOTO_SIZE, TREE_CELL } from "../../packages/opencities/src/engine/scenery-format.mjs";

/** Makes the assets the viewer needs for the next part of the map. Tree rows are signed little-endian x, -z and height. */
export async function prepareScenery(to, forest, photoSources, detail) {
  if (forest && forest.length % 6 !== 0) throw new Error("Incomplete tree row");
  const cells = new Map(), files = new Map(), trees = {};
  for (let i = 0; forest && i < forest.length; i += 6) {
    const x = Math.floor(forest.readInt16LE(i) / (2 * TREE_CELL)), z = Math.floor(-forest.readInt16LE(i + 2) / (2 * TREE_CELL));
    const key = `tree_${x}_${z}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(forest.subarray(i, i + 6));
  }
  for (const [key, rows] of cells) {
    const bytes = Buffer.concat(rows);
    trees[key] = bytes.length;
    files.set(`${key}.bin`, bytes);
  }

  const photos = photoSources ? [] : null;
  for (const [band, source] of (photoSources ?? []).entries()) {
    const { width, height } = await sharp(source).metadata();
    if (width !== height || width % PHOTO_SIZE !== 0) throw new Error("Aerial photo must be square with whole tiles");
    const grid = width / PHOTO_SIZE;
    photos.push(grid);
    // Copy only at the outside edge. Inside the photo, tile padding comes from the adjacent pixels.
    const padded = await sharp(source).extend({ top: PHOTO_PAD, right: PHOTO_PAD, bottom: PHOTO_PAD, left: PHOTO_PAD, extendWith: "copy" }).raw().toBuffer({ resolveWithObject: true });
    const size = PHOTO_SIZE + 2 * PHOTO_PAD;
    for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) {
      const data = await sharp(padded.data, { raw: padded.info }).extract({ left: x * PHOTO_SIZE, top: y * PHOTO_SIZE, width: size, height: size }).webp({ quality: 82 }).toBuffer();
      files.set(`photo_${band}_${x}_${y}.webp`, data);
    }
  }

  for (const [index, bytes] of detail ?? []) {
    files.set(`photo_3_${index % DETAIL_GRID}_${Math.floor(index / DETAIL_GRID)}.webp`, bytes);
  }
  const hash = createHash("sha256").update(JSON.stringify({ trees, photos }));
  for (const [name, data] of files) hash.update(name).update(data);
  const made = hash.digest("hex").slice(0, 16), folder = join(to, "squares", `scenery-${made}`);
  await mkdir(folder, { recursive: true });
  await Promise.all([...files].map(([name, data]) => writeFile(join(folder, name), data)));
  return { made, trees, photos, ...(detail?.size && { detail: [...detail.keys()] }) };
}
