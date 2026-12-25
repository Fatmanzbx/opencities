// Finds treetops in aerial photos. Leaves are bright in infrared light, and rougher than a lawn.
import sharp from "sharp";
import { METERS } from "./geo.mjs";
import { PHOTOS } from "./ground.mjs";
import { getBytes, getJson } from "./net.mjs";
import { milfordTrees } from "./newzealand.mjs";

/** The farm survey's photos, with their infrared band, as kept by Microsoft's Planetary Computer. */
const SOURCE = "https://planetarycomputer.microsoft.com/api";
const PIXEL = 2, TILE = 1024;

/** Marks which pixels of an infrared, red and green photo are treetops. */
export function treetops(photo, n, channels = 3) {
  const R = 3, w = n + 1, sums = [0, 1, 2].map(() => new Float64Array(w * w)), out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    const row = [0, 0, 0];
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * channels, near = photo[i], red = photo[i + 1], k = (y + 1) * w + x + 1;
      row[0] += near; row[1] += near * near; row[2] += (near - red) / (near + red + 1);
      for (let s = 0; s < 3; s++) sums[s][k] = sums[s][k - w] + row[s];
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(n, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(n, y + R + 1), m = (x1 - x0) * (y1 - y0);
    const [mean, square, leaf] = sums.map((s) => (s[y1 * w + x1] - s[y0 * w + x1] - s[y1 * w + x0] + s[y0 * w + x0]) / m);
    if (leaf > 0.12 && Math.sqrt(Math.max(0, square - mean * mean)) > mean * 0.09) out[y * n + x] = 1;
  }
  return out;
}

/** Whether a spot, in half meters from the center, is under a treetop. Only the parts of the map that hold one of the `boxes` are read. */
export async function canopyFor([lat0, lon0], half, boxes, { country = "us", year } = {}) {
  if (country === "nz") return milfordTrees([lat0, lon0], half);
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), size = TILE * PIXEL, across = Math.ceil((2 * half) / size), wanted = [], tiles = new Map();
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) {
    const x0 = (i * size - half) * 2, y0 = (j * size - half) * 2;
    if (boxes.some((b) => b[0] < x0 + size * 2 && b[2] > x0 && b[1] < y0 + size * 2 && b[3] > y0)) wanted.push([i, j]);
  }
  const seen = ([x, y]) => {
    const c = (x / 2 + half) / size, r = (y / 2 + half) / size, tile = tiles.get(Math.floor(r) * across + Math.floor(c));
    return Boolean(tile?.[Math.floor((1 - (r % 1)) * TILE - 1e-6) * TILE + Math.floor((c % 1) * TILE)]);
  };
  if (country === "fr" || country === "cz") {
    // Already one seamless picture, in the order infrared, red and green.
    await Promise.all([0, 1, 2].map(async () => {
      for (let t; (t = wanted.shift()); ) {
        const [i, j] = t, x = i * size - half, y = j * size - half;
        const { data, info } = await sharp(await getBytes(PHOTOS[country].at([lon0 + x / kx, lat0 + y / METERS, lon0 + (x + size) / kx, lat0 + (y + size) / METERS], TILE, { year, infrared: true }), { timeout: 60_000 })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        if (info.width !== TILE || info.channels !== 3) throw new Error("The infrared photo came back in another form.");
        tiles.set(j * across + i, treetops(data, TILE));
      }
    }));
    return seen;
  }
  // The newest photos taken while trees have leaves come first.
  const edge = (m) => [lon0 + m / kx, lat0 + m / METERS], around = [...edge(-half), ...edge(half)];
  const query = JSON.stringify({ collections: ["naip"], bbox: around, limit: 500, sortby: [{ field: "datetime", direction: "desc" }] });
  const shots = (await getJson(`${SOURCE}/stac/v1/search`, { body: query, type: "application/json", timeout: 60_000 })).features.filter((f) => { const m = Number(f.properties.datetime.slice(5, 7)); return m >= 5 && m <= 9; });
  if (!shots.length) throw new Error("There are no summer photos here.");
  const read = async ([i, j]) => {
    const x = i * size - half, y = j * size - half, box = [lon0 + x / kx, lat0 + y / METERS, lon0 + (x + size) / kx, lat0 + (y + size) / METERS];
    const photo = new Uint8Array(TILE * TILE * 3), full = new Uint8Array(TILE * TILE);
    let left = full.length;
    // Each photo covers a small area, so a piece may need several. Later ones only fill what is still empty.
    for (const { id, bbox: [w, s, e, n] } of shots) {
      if (left < full.length * 0.002) break;
      let needed = false;
      for (let r = 4; r < TILE && !needed; r += 8) for (let c = 4; c < TILE; c += 8) { const lon = box[0] + (c / TILE) * (box[2] - box[0]), lat = box[3] - (r / TILE) * (box[3] - box[1]); if (!full[r * TILE + c] && lon > w && lon < e && lat > s && lat < n) { needed = true; break; } }
      if (!needed) continue;
      const ask = new URLSearchParams({ collection: "naip", item: id, assets: "image", asset_bidx: "image|4,1,2", resampling: "average" });
      const { data, info } = await sharp(await getBytes(`${SOURCE}/data/v1/item/bbox/${box.map((v) => v.toFixed(6)).join(",")}/${TILE}x${TILE}.png?${ask}`, { timeout: 60_000 })).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      if (info.width !== TILE || info.channels !== 4) throw new Error("The infrared photo came back in another form.");
      for (let k = 0; k < full.length; k++) if (!full[k] && data[k * 4 + 3] > 127) { full[k] = 1; left--; photo.set(data.subarray(k * 4, k * 4 + 3), k * 3); }
    }
    tiles.set(j * across + i, treetops(photo, TILE));
  };
  // Three at a time, to be polite.
  await Promise.all([0, 1, 2].map(async () => { while (wanted.length) await read(wanted.shift()); }));
  return seen;
}
