import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { METERS } from "../../packages/opencities/src/builder/geo.mjs";
import { DETAIL_GRID, PHOTO_BANDS, PHOTO_PAD, PHOTO_SIZE } from "../../packages/opencities/src/engine/scenery-format.mjs";

const wideOf = (latitude) => METERS * Math.cos(latitude * Math.PI / 180);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Re-express each city's flat map as an offset and scale in the shared east/south coordinates. */
function inFrame(sources, { center: [lat, lon] }) {
  const wide = wideOf(lat);
  return sources.map((source) => {
    const [ownLat, ownLon] = source.place.center;
    const [west, south, east, north] = source.bounds;
    return {
      ...source,
      x: (ownLon - lon) * wide,
      z: (lat - ownLat) * METERS,
      scale: wide / wideOf(ownLat),
      box: [(west - lon) * wide, (lat - north) * METERS, (east - lon) * wide, (lat - south) * METERS],
    };
  });
}

/** Positive inside a source's rectangle, zero on its edge. */
const border = ([west, north, east, south], x, z) => Math.min(x - west, z - north, east - x, south - z);

function terrain({ scene, x, z, scale, box }) {
  const hills = scene.hills;
  if (!hills) return { box, height: () => 0 };
  const { half, across, low = 0, steps } = hills;
  const cell = 2 * half / (across - 1);
  const points = new Float32Array(steps.length);
  let sum = 0;
  steps.forEach((step, i) => { points[i] = low + (sum += step) / 10; });

  // The viewer splits each grid cell into these same two triangles.
  const height = (east, south) => {
    const c = clamp(((east - x) / scale + half) / cell, 0, across - 1);
    const r = clamp((south - z + half) / cell, 0, across - 1);
    const i = Math.min(across - 2, Math.floor(c)), j = Math.min(across - 2, Math.floor(r));
    const u = c - i, v = r - j, offset = j * across + i;
    const a = points[offset], b = points[offset + 1], d = points[offset + across], e = points[offset + across + 1];
    return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
  };
  return {
    box: [
      Math.max(box[0], x - half * scale), Math.max(box[1], z - half),
      Math.min(box[2], x + half * scale), Math.min(box[3], z + half),
    ],
    height,
  };
}

const HILL_STEP = 20;
const SEAM = 96;
const eased = (x) => x * x * (3 - 2 * x);

/** One north-to-south delta grid, in decimeters above the region's common zero. */
export function regionHills(sources, frame) {
  const ground = inFrame(sources, frame).map(terrain);
  const half = frame.reach, across = 2 * Math.max(1, Math.round(half / HILL_STEP)) + 1;
  const cell = 2 * half / (across - 1), steps = new Array(across * across);
  let previous = 0, i = 0;
  for (let row = 0; row < across; row++) {
    const z = row * cell - half;
    for (let column = 0; column < across; column++) {
      const x = column * cell - half;
      let up = 0, left = 1, nearest = -SEAM;
      for (const { box, height } of ground) {
        const edge = border(box, x, z);
        if (edge <= -SEAM) continue;
        nearest = Math.max(nearest, edge);
        const weight = left * eased(clamp((edge + SEAM) / (2 * SEAM), 0, 1));
        up += weight * height(x, z);
        left -= weight;
        if (left === 0) break;
      }
      // Use sea level outside the map and taper the last measured ground into it.
      const absolute = left < 1 ? up / (1 - left) * eased(clamp(1 + nearest / SEAM, 0, 1)) : 0;
      const now = Math.round((absolute - frame.low) * 10);
      steps[i++] = now - previous;
      previous = now;
    }
  }
  return { half, across, low: frame.low, steps };
}

/** Tree rows store signed half-meters east and north, then height in decimeters. */
export function regionTrees(sources, frame) {
  const files = inFrame(sources, frame).flatMap((source) => {
    const file = join(source.folder, "trees.bin");
    try {
      const data = readFileSync(file);
      if (data.length % 6) throw new Error(`Incomplete tree row in ${file}`);
      return [{ ...source, data }];
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return [];
    }
  });
  const rows = Buffer.alloc(files.reduce((size, { data }) => size + data.length, 0));
  const seen = new Set();
  let offset = 0;
  for (const source of files) {
    const { x, z, scale, data } = source;
    for (let i = 0; i < data.length; i += 6) {
      const east = x + data.readInt16LE(i) * scale / 2, south = z - data.readInt16LE(i + 2) / 2;
      if (Math.max(Math.abs(east), Math.abs(south)) > frame.reach) continue;
      if (files.find(({ box }) => border(box, east, south) >= 0) !== source) continue;
      const a = Math.round(2 * east), b = Math.round(-2 * south);
      if (Math.min(a, b) < -32768 || Math.max(a, b) > 32767) throw new RangeError("Regional tree lies outside the half-meter coordinates");
      const key = (a << 16) | (b & 0xffff);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.writeInt16LE(a, offset);
      rows.writeInt16LE(b, offset + 2);
      rows.writeInt16LE(data.readInt16LE(i + 4), offset + 4);
      offset += 6;
    }
  }
  return rows.subarray(0, offset);
}

async function photosOf(source) {
  const { folder, place, x, z, scale, box } = source;
  const layers = [];
  for (const [i, name] of PHOTO_BANDS.entries()) {
    const half = place.photos[i];
    const photo = sharp(join(folder, `${name}.webp`)).toColourspace("srgb");
    const { data, info: { width, height, channels } } = await photo.raw().toBuffer({ resolveWithObject: true });
    const extent = [x - half * scale, z - half, x + half * scale, z + half];
    const clipped = extent.map((value, edge) => edge < 2 ? Math.max(value, box[edge]) : Math.min(value, box[edge]));
    layers.push({ near: i === 0, extent, clipped, data, width, height, channels, detail: width / half });
  }
  return layers.sort((a, b) => a.detail - b.detail);
}

function paintPhoto(out, size, half, hidden, layer, clip, dx = 0, dz = 0) {
  const { extent: [west, north, east, south], data, width, height, channels } = layer;
  const [left, top, right, bottom] = clip ? layer.clipped : layer.extent;
  const step = 2 * half / size;
  const first = (edge) => clamp(Math.ceil((edge + half) / step - 0.5), 0, size);
  const col = first(left - dx), endCol = first(right - dx), row = first(top - dz), endRow = first(bottom - dz);
  if (endCol <= col || endRow <= row) return;
  const skipFrom = first(-hidden), skipTo = first(hidden);
  const xOf = (column) => clamp(((column + 0.5) * step + dx - half - west) * width / (east - west) - 0.5, 0, width - 1);
  const x = Float64Array.from({ length: endCol - col }, (_, i) => xOf(col + i));
  for (let y = row; y < endRow; y++) {
    const v = clamp(((y + 0.5) * step + dz - half - north) * height / (south - north) - 0.5, 0, height - 1), j = Math.floor(v);
    const upper = j * width, lower = Math.min(j + 1, height - 1) * width, blendY = v - j;
    for (let n = col; n < endCol; n++) {
      if (n >= skipFrom && n < skipTo && y >= skipFrom && y < skipTo) continue;
      const u = x[n - col], i = Math.floor(u), blendX = u - i, next = Math.min(i + 1, width - 1);
      const a = (upper + i) * channels, b = (upper + next) * channels;
      const c = (lower + i) * channels, d = (lower + next) * channels;
      if (channels === 4 && Math.min(data[a + 3], data[b + 3], data[c + 3], data[d + 3]) < 128) continue;
      const offset = (y * size + n) * 3;
      for (let channel = 0; channel < 3; channel++) {
        const above = data[a + channel] + (data[b + channel] - data[a + channel]) * blendX;
        const below = data[c + channel] + (data[d + channel] - data[c + channel]) * blendX;
        out[offset + channel] = Math.round(above + (below - above) * blendY);
      }
    }
  }
}

/** Aligned square photos for the scenery streamer, with the bound of each band in meters. */
export async function regionPhotos(sources, frame, target, detail) {
  const inputs = inFrame(sources, frame).filter(({ place }) => place.photos).reverse();
  if (!inputs.length) return null;
  const layers = [];
  for (const input of inputs) layers.push(...await photosOf(input));
  if (detail) await downtownTiles(layers, detail);
  const radii = [0.24, 0.7, 1.05].map((ratio) => Math.max(1, Math.round(frame.reach * ratio)));
  const sizes = [2048, 4096, 3072];
  await mkdir(target, { recursive: true });
  for (const [i, name] of PHOTO_BANDS.entries()) {
    const size = sizes[i], half = radii[i];
    // The shader and the streamer both leave the center of wider bands to the narrower band.
    // Keep a margin for sampling the smaller first-look images and the padded tiles.
    const hidden = i ? radii[i - 1] * 0.80 : 0;
    const out = Buffer.alloc(size * size * 3, Buffer.from([58, 82, 88]));
    // Fill the edges with whatever imagery exists, then give first claim to the source at each spot.
    for (const clip of [false, true]) for (const layer of layers) paintPhoto(out, size, half, hidden, layer, clip);
    const image = sharp(out, { raw: { width: size, height: size, channels: 3 } });
    await Promise.all([
      image.clone().webp({ quality: 72 }).toFile(join(target, `${name}.webp`)),
      image.clone().resize(size / 2).webp({ quality: 66 }).toFile(join(target, `${name}-small.webp`)),
      image.resize(512).webp({ quality: 60 }).toFile(join(target, `${name}-first.webp`)),
    ]);
  }
  return radii;
}

// Preserve the local near photos without building a multi-gigabyte raster of the whole region.
async function downtownTiles(layers, detail) {
  const stride = PHOTO_SIZE + 2 * PHOTO_PAD, half = DETAIL_GRID / 2;
  const cell = n => clamp(Math.floor(n / PHOTO_SIZE) + half, 0, DETAIL_GRID - 1);
  for (const { near, clipped: [w,n,e,s] } of layers) {
    if (!near || e <= w || s <= n) continue;
    for (let y = cell(n); y <= cell(s); y++) for (let x = cell(w); x <= cell(e); x++) {
      const index = y * DETAIL_GRID + x;
      if (detail.has(index)) continue;
      const out = Buffer.alloc(stride * stride * 3, Buffer.from([58, 82, 88]));
      const dx = (x - half + 0.5) * PHOTO_SIZE, dz = (y - half + 0.5) * PHOTO_SIZE;
      for (const clip of [false, true]) for (const layer of layers) paintPhoto(out, stride, stride / 2, 0, layer, clip, dx, dz);
      detail.set(index, await sharp(out, { raw: { width: stride, height: stride, channels: 3 } }).webp({ quality: 82 }).toBuffer());
    }
  }
}
