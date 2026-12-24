// Ground heights and aerial photos from free public services.
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { METERS } from "./geo.mjs";
import { getBytes } from "./net.mjs";

/** Real ground heights on a square grid. Flat places return null, which draws sharper streets. */
export async function hillsFor([lat0, lon0], half, step = 32) {
  const cos = Math.cos((lat0 * Math.PI) / 180), kx = METERS * cos, z = 13, n = 2 ** z;
  const px = (lon) => ((lon + 180) / 360) * n * 256, py = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n * 256;
  const tiles = new Map(), across = Math.round((2 * half) / step) + 1, cell = (2 * half) / (across - 1);
  const spots = [];
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) spots.push([px(lon0 + (i * cell - half) / kx) - 0.5, py(lat0 - (j * cell - half) / METERS) - 0.5]);
  const wanted = new Set(spots.flatMap(([x, y]) => [0, 1].flatMap((a) => [0, 1].map((b) => `${Math.floor((x + a) / 256)}/${Math.floor((y + b) / 256)}`))));
  const queue = [...wanted];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t; (t = queue.pop()); ) tiles.set(t, await sharp(await getBytes(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${t}.png`)).removeAlpha().raw().toBuffer());
  }));
  const read = (x, y) => { const t = tiles.get(`${Math.floor(x / 256)}/${Math.floor(y / 256)}`), k = ((y % 256) * 256 + (x % 256)) * 3; return t[k] * 256 + t[k + 1] + t[k + 2] / 256 - 32768; };
  let up = spots.map(([x, y]) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; return (read(i, j) * (1 - u) + read(i + 1, j) * u) * (1 - v) + (read(i, j + 1) * (1 - u) + read(i + 1, j + 1) * u) * v; });
  up = up.map((v) => Math.max(v, -5));
  const sorted = [...up].sort((a, b) => a - b), low = sorted[0], relief = sorted[Math.floor(up.length * 0.98)] - sorted[Math.floor(up.length * 0.02)];
  if (relief < 25) return { hills: null, relief };
  let before = 0;
  return { relief, hills: { half, across, low: Math.round(low * 10) / 10, steps: up.map((v) => { const d = Math.round((v - low) * 10), s = d - before; before = d; return s; }) } };
}

/** Aerial photos of the ground from the US farm survey (public domain). They cover the lower 48 states. */
export async function photosFor([lat0, lon0], reach, folder) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), widths = [reach * 0.2, reach * 0.46, reach * 1.05].map(Math.round), size = 2048;
  const shots = await Promise.all(["near", "mid", "far"].map(async (name, k) => {
    const w = widths[k], ask = (size) => new URLSearchParams({ bbox: [lon0 - w / kx, lat0 - w / METERS, lon0 + w / kx, lat0 + w / METERS].join(","), bboxSR: "4326", imageSR: "4326", size: `${size},${size}`, adjustAspectRatio: "false", format: "jpg", compressionQuality: "92", interpolation: "RSP_BilinearInterpolation", f: "image" });
    const get = (size, tries) => getBytes(`https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?${ask(size)}`, { timeout: 45_000, tries });
    // The wide photo can be slow, so it falls back to a smaller one.
    const photo = sharp(await get(size, 2).catch(() => get(size / 2, 3)));
    const { channels } = await photo.stats();
    if (channels[0].stdev < 3) throw new Error("The photo came back blank.");
    // Photos are darker and bluer than the scene's afternoon light.
    const lift = Math.min(1.25, 118 / ((channels[0].mean + channels[1].mean + channels[2].mean) / 3));
    const lit = photo.linear([lift * 1.03, lift, lift * 0.95], [4, 3, 0]);
    return [name, await lit.clone().webp({ quality: 68 }).toBuffer(), await lit.clone().resize(1024).webp({ quality: 66 }).toBuffer()];
  }));
  // Saved together, so a place never ends up with only some of its photos.
  for (const [name, large, small] of shots) { writeFileSync(`${folder}/${name}.webp`, large); writeFileSync(`${folder}/${name}-small.webp`, small); }
  return widths;
}
