// Ground heights and aerial photos from free public services.
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { bareGround, levelWater } from "./bare.mjs";
import { METERS } from "./geo.mjs";
import { getBytes } from "./net.mjs";
import { MILFORD, milfordPhoto, PHOTO } from "./newzealand.mjs";

/** The US survey's elevation service. It answers with the best it has, which is a 1 meter laser scan in many parks. */
const SURVEY = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage";

/** Whether a grid of heights is complete and could be real. */
export const believable = (up, count) => up.length === count && up.every((v) => Number.isFinite(v) && v > -430 && v < 9000);

/** Heights in meters from the US survey, row by row from the northwest. */
async function surveyed([lat0, lon0], half, across) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), edge = half + half / (across - 1), MOST = 1500, up = new Float32Array(across * across);
  // Each height is the middle of a pixel, so the picture reaches half a pixel further than the grid.
  const cell = (2 * edge) / across;
  for (let top = 0; top < across; top += MOST) for (let left = 0; left < across; left += MOST) {
    const w = Math.min(MOST, across - left), h = Math.min(MOST, across - top);
    const box = [lon0 + (left * cell - edge) / kx, lat0 + (edge - (top + h) * cell) / METERS, lon0 + ((left + w) * cell - edge) / kx, lat0 + (edge - top * cell) / METERS];
    const ask = new URLSearchParams({ bbox: box.join(","), bboxSR: "4326", imageSR: "4326", size: `${w},${h}`, adjustAspectRatio: "false", format: "tiff", pixelType: "F32", interpolation: "RSP_BilinearInterpolation", f: "image" });
    const { data, info } = await sharp(await getBytes(`${SURVEY}?${ask}`, { timeout: 90_000 })).toColourspace("b-w").raw({ depth: "float" }).toBuffer({ resolveWithObject: true });
    if (info.width !== w || info.height !== h || info.channels !== 1) throw new Error("The elevation picture came back in another form.");
    const read = new DataView(data.buffer, data.byteOffset, data.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) up[(top + y) * across + left + x] = read.getFloat32((y * w + x) * 4, true);
  }
  if (!believable(up, across * across)) throw new Error("The elevation picture has holes.");
  return up;
}

/** Heights in meters from open terrain tiles, which cover the whole world but blur cliffs. */
async function tiled([lat0, lon0], half, across, z = 13) {
  const cos = Math.cos((lat0 * Math.PI) / 180), kx = METERS * cos, n = 2 ** z;
  const px = (lon) => ((lon + 180) / 360) * n * 256, py = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n * 256;
  const tiles = new Map(), cell = (2 * half) / (across - 1);
  const spots = [];
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) spots.push([px(lon0 + (i * cell - half) / kx) - 0.5, py(lat0 - (j * cell - half) / METERS) - 0.5]);
  const wanted = new Set(spots.flatMap(([x, y]) => [0, 1].flatMap((a) => [0, 1].map((b) => `${Math.floor((x + a) / 256)}/${Math.floor((y + b) / 256)}`))));
  const queue = [...wanted];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t; (t = queue.pop()); ) tiles.set(t, await sharp(await getBytes(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${t}.png`)).removeAlpha().raw().toBuffer());
  }));
  const read = (x, y) => { const t = tiles.get(`${Math.floor(x / 256)}/${Math.floor(y / 256)}`), k = ((y % 256) * 256 + (x % 256)) * 3; return t[k] * 256 + t[k + 1] + t[k + 2] / 256 - 32768; };
  return spots.map(([x, y]) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; return (read(i, j) * (1 - u) + read(i + 1, j) * u) * (1 - v) + (read(i, j + 1) * (1 - u) + read(i + 1, j + 1) * u) * v; });
}

/** Heights as whole decimeters above `low`, each written as the change from the one before it. */
export function stepsOf(up, low) {
  let before = 0;
  return Array.from(up, (v) => { const d = Math.round((v - low) * 10), s = d - before; before = d; return s; });
}

/** Real ground heights on a square grid. `known` gives the bare ground where a city publishes it: null over water, and undefined where the world's heights should stay. Flat places return null, which draws sharper streets. With `survey`, the US survey is asked first. */
export async function hillsFor(center, half, step = 32, { survey = false, known = null, tall = null, lakes = [], say = () => {} } = {}) {
  const across = Math.round((2 * half) / step) + 1;
  let up = survey ? await surveyed(center, half, across).catch((e) => (say(`The US survey's ground heights couldn't be read, so coarser ones are used: ${e.message}`), null)) : null;
  const sharpest = Boolean(up);
  up = up ?? (await tiled(center, half, across));
  if (known) { const cell = (2 * half) / (across - 1), kx = METERS * Math.cos((center[0] * Math.PI) / 180); up = Array.from(up, (v, k) => { const z = known(center[0] - (Math.floor(k / across) * cell - half) / METERS, center[1] + ((k % across) * cell - half) / kx); return z === undefined ? v : z ?? Math.min(v, 2); }); }
  if (tall && !known) up = levelWater(bareGround(up, across, half, center, tall), across, half, center, lakes);
  up = Array.from(up, (v) => Math.max(v, -5));
  const sorted = [...up].sort((a, b) => a - b), low = sorted[0], relief = sorted[Math.floor(up.length * 0.98)] - sorted[Math.floor(up.length * 0.02)];
  if (relief < 25) return { hills: null, relief };
  return { relief, survey: sharpest, hills: { half, across, low: Math.round(low * 10) / 10, steps: stepsOf(up, low) } };
}

/** Sinks the coarse country around a map wherever the coastline says there is sea, because those heights blur the shore. `onLand` takes half meters, and gives null where it can't tell. */
export function sinkSea(beyond, low, onLand) {
  const { half, across, steps } = beyond, cell = (2 * half) / (across - 1);
  let sum = 0;
  const up = steps.map((s, k) => { sum += s; const v = low + sum / 10, land = onLand([((k % across) * cell - half) * 2, (half - Math.floor(k / across) * cell) * 2]); return land === null ? v : land ? Math.max(v, 1.5) : Math.min(v, -6); });
  return { ...beyond, steps: stepsOf(up, low) };
}

/** The country around a mountain map, seen but never visited: coarse heights that line up with the map's edge, above the same `low`. */
export async function beyondFor(center, hills, { reach = 20_000, step = 210 } = {}) {
  const inner = Math.round((2 * hills.half) / step), cell = (2 * hills.half) / inner, ring = Math.ceil((reach - hills.half) / cell), across = inner + 2 * ring + 1, half = hills.half + ring * cell;
  return { half, across, ring, steps: stepsOf(await tiled(center, half, across, 11), hills.low) };
}

/** Evens out the color between flights, and takes the blue out of deep shade. A mountain photo is stitched from days with different light. `across` is how much of the far photo's width this one covers. */
export function toneOf(small, n) {
  const at = (k, c) => small[k * 3 + c] + 1, mean = [0, 2].map((c) => { let s = 0; for (let k = 0; k < n * n; k++) s += at(k, c) / at(k, 1); return s / (n * n); });
  const gain = [0, 2].map((c, i) => Float32Array.from({ length: n * n }, (_, k) => Math.min(1.18, Math.max(0.85, (mean[i] / (at(k, c) / at(k, 1))) ** 0.5))));
  return (rgb, size, across) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [u, v] = [x, y].map((p) => Math.min(n - 1.001, Math.max(0, (((p + 0.5) / size - 0.5) * across + 0.5) * n - 0.5))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i, q = (y * size + x) * 3;
      const [gr, gb] = gain.map((g) => (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + n] * (1 - a) + g[k + n + 1] * a) * b);
      let r = rgb[q] * gr, bl = rgb[q + 2] * gb;
      const g = rgb[q + 1], dark = Math.min(1, Math.max(0, (105 - (r + g + bl) / 3) / 55)) * 0.85;
      r += (Math.max(r, g * 0.88) - r) * dark;
      bl += (Math.min(bl, g * 0.8) - bl) * dark;
      rgb[q] = Math.min(255, r); rgb[q + 2] = Math.min(255, bl);
    }
    return rgb;
  };
}

/** Where open aerial photos come from, by country. `box` is for a photo of one city only, `[south, west, north, east]`, and `leaves` for photos with infrared light, which shows treetops. Each answers with the address of one square photo between two corners, [west, south, east, north], or makes the photo itself with `read`, which also covers the country past the map's edge. */
export const PHOTOS = {
  us: {
    leaves: true,
    at: (box, size) => `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?${new URLSearchParams({ bbox: box.join(","), bboxSR: "4326", imageSR: "4326", size: `${size},${size}`, adjustAspectRatio: "false", format: "jpg", compressionQuality: "92", interpolation: "RSP_BilinearInterpolation", f: "image" })}`,
    source: { name: "USDA NAIP through USGS", license: "Public domain", url: "https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip" },
  },
  // `year` picks an older photo, because the newest may show a building site or a passing event.
  fr: {
    leaves: true,
    at: ([w, s, e, n], size, { year = "", infrared } = {}) => `https://data.geopf.fr/wms-r/wms?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: `ORTHOIMAGERY.ORTHOPHOTOS${infrared ? `.IRC${year && `.${year}`}` : year}`, STYLES: "", CRS: "EPSG:4326", BBOX: [s, w, n, e].join(","), WIDTH: size, HEIGHT: size, FORMAT: "image/jpeg" })}`,
    source: { name: "IGN, BD ORTHO", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/bdortho" },
  },
  // The city of Rio de Janeiro's own, in which buildings don't lean. The open sea has no photo, and comes back see-through.
  br: {
    box: [-23.09, -43.8, -22.74, -43.09],
    at: (box, size) => `https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer/exportImage?${new URLSearchParams({ bbox: box.join(","), bboxSR: "4326", imageSR: "4326", size: `${size},${size}`, adjustAspectRatio: "false", format: "png32", noData: "255,255,255", noDataInterpretation: "esriNoDataMatchAll", interpolation: "RSP_BilinearInterpolation", f: "image" })}`,
    source: { name: "Instituto Pereira Passos, Prefeitura da Cidade do Rio de Janeiro, Mosaico 2024", license: "CC BY 4.0", url: "https://www.arcgis.com/home/item.html?id=64ca106e893945ce9657af09cc7c34f5" },
  },
  // Around Milford Sound.
  nz: { box: MILFORD, leaves: true, read: milfordPhoto, source: PHOTO },
};

/** Gets one square photo. */
const photoOf = (country, box, size, options, net) => (PHOTOS[country].read ? PHOTOS[country].read(box, size) : getBytes(PHOTOS[country].at(box, size, options), net));
/** Whether the photos are one city's own, which end at its border and have gaps to fill. */
export const endsAtBorder = (from) => Boolean(from?.box && !from.read);

/** The open photos that cover a spot, or null. */
export function photosAt(country, [lat, lon]) {
  const from = PHOTOS[country], [s, w, n, e] = from?.box ?? [-90, -180, 90, 180];
  return from && lat > s && lat < n && lon > w && lon < e ? from : null;
}

/** Brightens deep shade, and holds back sand and white roofs, which would burn out. Takes and gives a brightness from 0 to 255. */
export const evenLight = (l) => (l < 90 ? 34 + l * 0.86 : l < 170 ? 111.4 + (l - 90) * 1.05 : 195.4 + (l - 170) * 0.5);

/** Fills the parts of a photo that were never taken: deep water, or plain country where `onLand` says there is land. Evens out the light in the rest, and takes out its yellow cast. Deep shade has no color of its own, so it turns green where `wooded` says there are trees and gray elsewhere. The spots are given from 0 to 1, from the left and the top. */
export async function fillGaps(photo, { onLand = () => false, wooded = () => false, sea = [58, 82, 88], land = [112, 118, 94] } = {}) {
  const { data, info } = await sharp(photo).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { width, height } = info, out = Buffer.alloc(width * height * 3), STEP = 8, known = new Map();
  /** What a small square is: whether it is land or wooded, and how to fill a gap in it. The server also leaves out pure white, so a small gap on land is a white roof. */
  const square = (x, y) => {
    const c = Math.floor(x / STEP), r = Math.floor(y / STEP), k = r * 10000 + c;
    if (!known.has(k)) {
      const spot = [((c + 0.5) * STEP) / width, ((r + 0.5) * STEP) / height], dry = onLand(...spot);
      let seen = 0, all = 0;
      for (let b = Math.max(0, (r - 1) * STEP); b < Math.min(height, (r + 2) * STEP); b++) for (let a = Math.max(0, (c - 1) * STEP); a < Math.min(width, (c + 2) * STEP); a++) { all++; if (data[(b * width + a) * 4 + 3] > 127) seen++; }
      known.set(k, { fill: !dry ? sea : seen > all * 0.4 ? [236, 234, 230] : land, shade: wooded(...spot) ? [0.84, 1.1, 0.8] : [1, 1, 1.02] });
    }
    return known.get(k);
  };
  for (let y = 0, i = 0, k = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4, k += 3) {
    const { fill, shade } = square(x, y);
    if (data[i + 3] <= 127) { for (let c = 0; c < 3; c++) out[k + c] = fill[c]; continue; }
    const l = (data[i] + data[i + 1] + data[i + 2]) / 3, to = evenLight(l), own = Math.min(1, Math.max(0, (l - 25) / 60)), blue = l < 150 ? 1.1 : Math.max(1, 1.1 - (l - 150) / 500);
    for (let c = 0; c < 3; c++) out[k + c] = Math.min(255, to * (own * (data[i + c] / Math.max(l, 1)) * [0.99, 0.97, blue][c] + (1 - own) * shade[c]));
  }
  return sharp(out, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer();
}

/** Aerial photos of the ground, where a country shares them openly. */
export async function photosFor([lat0, lon0], reach, folder, { country = "us", year, beyond = null, onLand, wooded } = {}) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), widths = [reach * 0.2, reach * 0.46, reach * 1.05].map(Math.round);
  let brighter = 1;
  const shots = await Promise.all(["near", "mid", "far"].map(async (name, k) => {
    // The widest photo of a large map needs more detail.
    const wide = (name === "far" && (reach > 6000 || country === "fr")) || (name === "mid" && Boolean(beyond)), size = wide ? 4096 : 2048;
    // x and y count pieces from the left and the top, when the photo is asked for in several.
    const w = widths[k], ask = (net, size, across = 1, x = 0, y = 0) => photoOf(country, [lon0 + (-w + (2 * w * x) / across) / kx, lat0 + (w - (2 * w * (y + 1)) / across) / METERS, lon0 + (-w + (2 * w * (x + 1)) / across) / kx, lat0 + (w - (2 * w * y) / across) / METERS], size, { year }, net);
    const get = (tries, ...what) => ask({ timeout: 45_000, tries }, ...what);
    // A large photo can be slow, so it is asked for again in quarters, and then at half the size.
    const quarters = async () => {
      const at = [[0, 0], [1, 0], [0, 1], [1, 1]], pieces = [];
      for (const [x, y] of at) pieces.push({ input: await get(3, size / 2, 2, x, y), left: (x * size) / 2, top: (y * size) / 2 });
      return sharp({ create: { width: size, height: size, channels: 4, background: "#0000" } }).composite(pieces).png().toBuffer();
    };
    const got = await (wide ? quarters() : get(1, size).catch(quarters).catch(() => get(2, size))).catch(() => get(3, size / 2)), own = endsAtBorder(PHOTOS[country]), photo = sharp(own ? await fillGaps(got, { onLand: onLand && ((u, v) => onLand([(u * 2 - 1) * w * 2, (1 - v * 2) * w * 2])), wooded: wooded && ((u, v) => wooded([(u * 2 - 1) * w * 2, (1 - v * 2) * w * 2])) }) : got);
    const { channels } = await photo.stats();
    if (channels[0].stdev < 3) throw new Error("The photo came back blank.");
    // Photos are darker and bluer than the scene's afternoon light.
    const lift = own ? 1 : Math.min(1.25, 118 / ((channels[0].mean + channels[1].mean + channels[2].mean) / 3));
    if (name === "far") brighter = lift;
    const lit = own ? photo : photo.linear([lift * 1.03, lift, lift * 0.95], [4, 3, 0]);
    return { name, wide, lit: await lit.removeAlpha().png({ compressionLevel: 1 }).toBuffer() };
  }));
  const EVEN = 40, raw = (b, size) => (size ? sharp(b).resize(size, size, { fit: "fill" }) : sharp(b)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const tone = beyond && toneOf((await raw(shots[2].lit, EVEN)).data, EVEN);
  const toned = async (png, across, even) => { const { data, info } = await raw(png); return sharp(even(data, info.width, across), { raw: { width: info.width, height: info.height, channels: 3 } }); };
  const saved = await Promise.all(shots.map(async ({ name, wide, lit: png }, k) => {
    const lit = tone ? await toned(png, widths[k] / widths[2], tone) : sharp(png);
    return [name, await lit.clone().resize({ width: 3584, withoutEnlargement: true }).webp({ quality: wide ? 60 : 68 }).toBuffer(), await lit.clone().resize({ width: wide ? 2048 : 1024, withoutEnlargement: true }).webp({ quality: 66 }).toBuffer()];
  }));
  if (beyond && !endsAtBorder(PHOTOS[country])) {
    // As bright as the far photo, so the map's edge doesn't show.
    const w = beyond.half, box = [lon0 - w / kx, lat0 - w / METERS, lon0 + w / kx, lat0 + w / METERS];
    const plain = await sharp(await photoOf(country, box, 2048, { year }, { timeout: 90_000 })).linear([brighter * 1.03, brighter, brighter * 0.95], [4, 3, 0]).png().toBuffer(), wide = await (await toned(plain, 1, toneOf((await raw(plain, EVEN)).data, EVEN))).png().toBuffer();
    writeFileSync(`${folder}/beyond.webp`, await sharp(wide).webp({ quality: 60 }).toBuffer());
    writeFileSync(`${folder}/beyond-small.webp`, await sharp(wide).resize(1024).webp({ quality: 60 }).toBuffer());
  }
  // Saved together, so a place never ends up with only some of its photos.
  for (const [name, large, small] of saved) { writeFileSync(`${folder}/${name}.webp`, large); writeFileSync(`${folder}/${name}-small.webp`, small); }
  return widths;
}
