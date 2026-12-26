// Ground heights and aerial photos from free public services.
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { bareGround, levelWater } from "./bare.mjs";
import { DALLAS, DALLAS_DAY, DALLAS_PHOTO, dallasPhoto } from "./dallas.mjs";
import { CANYON, CANYON_CURVE, CANYON_DAY, CANYON_PHOTO, canyonPhoto } from "./canyon.mjs";
import { METERS } from "./geo.mjs";
import { FUJI, FUJI_PHOTO, fujiPhoto } from "./japan.mjs";
import { getBytes } from "./net.mjs";
import { MILFORD, milfordPhoto, PHOTO } from "./newzealand.mjs";
import { PRAGUE_PHOTO } from "./prague.mjs";
import { TURKU_PHOTO } from "./turku.mjs";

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

/** Heights in meters above the sea on a square grid: from the US survey in the US, and from the world's terrain tiles elsewhere. The two differ a little, so one never stands in for the other. */
export const worldHeights = (center, half, across, { us = false } = {}) => (us ? surveyed : tiled)(center, half, across);

/** Heights as whole decimeters above `low`, each written as the change from the one before it. */
export function stepsOf(up, low) {
  let before = 0;
  return Array.from(up, (v) => { const d = Math.round((v - low) * 10), s = d - before; before = d; return s; });
}

/** The most heights along one side of the grid. A wide map spaces them further apart, because twice as wide would take four times the memory. */
const ALONG = 841;
export const stepFor = (half, step) => Math.max(step, Math.ceil((2 * half) / (ALONG - 1)));

/** How far around a summit the ground is raised with it, and the largest difference that is still blur and not a mistake on the map, in meters. */
const SHOULDER = 600, BLUR = 150;
/** The world's heights cut the tips off sharp mountains: Everest came out 98 m too low. This raises the ground around each named peak until its top is as high as the map says. Only ever up. Where two peaks are close, the larger rise counts, never both. */
export function raisePeaks(up, across, half, [lat0, lon0], peaks) {
  const cell = (2 * half) / (across - 1), kx = METERS * Math.cos((lat0 * Math.PI) / 180), rise = new Float32Array(across * across);
  const around = (c, r, far, on) => { for (let j = Math.max(0, Math.ceil(r - far)); j <= Math.min(across - 1, r + far); j++) for (let i = Math.max(0, Math.ceil(c - far)); i <= Math.min(across - 1, c + far); i++) { const d = Math.hypot(i - c, j - r); if (d <= far) on(j * across + i, d * cell); } };
  for (const { lat, lon, height } of peaks) {
    const c = ((lon - lon0) * kx + half) / cell, r = (half - (lat - lat0) * METERS) / cell;
    let top = -1;
    around(c, r, BLUR / cell, (k) => { if (top < 0 || up[k] > up[top]) top = k; });
    const more = top < 0 ? 0 : height - up[top];
    if (!(more > 0 && more <= BLUR)) continue;
    around(top % across, Math.floor(top / across), SHOULDER / cell, (k, d) => { const t = 1 - d / SHOULDER; rise[k] = Math.max(rise[k], more * t * t * (3 - 2 * t)); });
  }
  return Array.from(up, (v, k) => v + rise[k]);
}

/** Real ground heights on a square grid. `known` gives the bare ground where a city publishes it: null over water, and undefined where the world's heights should stay. Flat places return null, which draws sharper streets, with the heights in `flat`, so the map can still say how high it is. `keep` keeps low hills, such as Mumbai's island; `forceFlat` levels a wide coastal plain whose coarse heights would blur the streets. With `survey`, the US survey is asked first. `peaks` are summits with a recorded height, for the world's heights only. */
export async function hillsFor(center, half, step = 32, { survey = false, keep = false, forceFlat = false, known = null, tall = null, lakes = [], peaks = [], say = () => {} } = {}) {
  const across = Math.round((2 * half) / step) + 1;
  let up = survey ? await surveyed(center, half, across).catch((e) => (say(`The US survey's ground heights couldn't be read, so coarser ones are used: ${e.message}`), null)) : null;
  const sharpest = Boolean(up);
  up = up ?? (await tiled(center, half, across));
  if (known) { const cell = (2 * half) / (across - 1), kx = METERS * Math.cos((center[0] * Math.PI) / 180); up = Array.from(up, (v, k) => { const z = known(center[0] - (Math.floor(k / across) * cell - half) / METERS, center[1] + ((k % across) * cell - half) / kx); return z === undefined ? v : z ?? Math.min(v, 2); }); }
  if (tall && !known) up = levelWater(bareGround(up, across, half, center, tall), across, half, center, lakes);
  if (peaks.length && !sharpest && !known) up = raisePeaks(up, across, half, center, peaks);
  up = Array.from(up, (v) => Math.max(v, -5));
  const sorted = [...up].sort((a, b) => a - b), low = sorted[0], relief = sorted[Math.floor(up.length * 0.98)] - sorted[Math.floor(up.length * 0.02)];
  if (forceFlat || (relief < 25 && !keep)) return { hills: null, relief, flat: { up, half, across } };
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
export async function beyondFor(center, hills, { reach = Math.max(20_000, hills.half + 12_000), step = 210 } = {}) {
  const inner = Math.round((2 * hills.half) / step), cell = (2 * hills.half) / inner, ring = Math.ceil((reach - hills.half) / cell), across = inner + 2 * ring + 1, half = hills.half + ring * cell;
  return { half, across, ring, steps: stepsOf(await tiled(center, half, across, 11), hills.low) };
}

/** Evens out the color between flights, and takes the blue out of deep shade. A mountain photo is stitched from days with different light. `across` is how much of the far photo's width this one covers, and the last pair how far its middle is from the far photo's, east and south, in the same measure. */
export function toneOf(small, n) {
  const at = (k, c) => small[k * 3 + c] + 1, mean = [0, 2].map((c) => { let s = 0; for (let k = 0; k < n * n; k++) s += at(k, c) / at(k, 1); return s / (n * n); });
  const gain = [0, 2].map((c, i) => Float32Array.from({ length: n * n }, (_, k) => Math.min(1.18, Math.max(0.85, (mean[i] / (at(k, c) / at(k, 1))) ** 0.5))));
  return (rgb, size, across, [east, south] = [0, 0]) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [u, v] = [[x, east], [y, south]].map(([p, off]) => Math.min(n - 1.001, Math.max(0, (((p + 0.5) / size - 0.5) * across + off + 0.5) * n - 0.5))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i, q = (y * size + x) * 3;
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

/** One day's pictures from the Sentinel-2 satellites, as kept by Microsoft's Planetary Computer: a layer for each of the satellite's own tiles. The curve keeps detail in both sunlit snow and dark rock, which the ready-made color picture burns out. */
const satellite = (items, { range = "1000,12500", gamma = 1.9, bands = ["B04", "B03", "B02"] } = {}) => (box, size) => items.map((item) => `https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/${box.map((v) => v.toFixed(6)).join(",")}/${size}x${size}.png?${new URLSearchParams([["collection", "sentinel-2-l2a"], ["item", item], ...bands.map((b) => ["assets", b]), ["rescale", range], ["nodata", "0"], ["resampling", "bilinear"], ["color_formula", `Gamma RGB ${gamma}`]])}`);

/** Where open aerial photos come from, by country. `box` is for a photo of one city only, `[south, west, north, east]`, `area` is the same for photos that need no filling or brightening, `leaves` is for photos with infrared light, which shows treetops, and `snowy` keeps the photo's own light, because evening it out turns snow gray and its shade yellow. Each answers with the address of one square photo between two corners, [west, south, east, north], or with several to lay over each other. With `read` it makes the photo itself instead, also of the country past the map's edge. */
export const PHOTOS = {
  us: {
    leaves: true,
    at: (box, size) => `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?${new URLSearchParams({ bbox: box.join(","), bboxSR: "4326", imageSR: "4326", size: `${size},${size}`, adjustAspectRatio: "false", format: "jpg", compressionQuality: "92", interpolation: "RSP_BilinearInterpolation", f: "image" })}`,
    source: { name: "USDA NAIP through USGS", license: "Public domain", url: "https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip" },
  },
  // Only around the Grand Canyon, where low sun hides the red walls in the photo above. Treetops still come from its infrared.
  canyon: { country: "us", area: CANYON, leaves: true, snowy: true, read: (box, size) => canyonPhoto(box, size, { space: satellite(CANYON_DAY, CANYON_CURVE), air: PHOTOS.us.at }), source: CANYON_PHOTO },
  // Only around Dallas, where the photo above was taken in a drought.
  dallas: { country: "us", area: DALLAS, leaves: true, read: (box, size) => dallasPhoto(box, size, { space: satellite(DALLAS_DAY, { range: "1000,6000", gamma: 1, bands: ["B08", "B04", "B03"] }), air: PHOTOS.us.at }), source: DALLAS_PHOTO },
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
  // Mainland Portugal, from the spring and summer of 2025. The photos end a little way out to sea, and come back see-through there. The agency's other server, cartografia.dgterritorio.gov.pt, paints that part white.
  pt: {
    box: [36.9, -9.55, 42.16, -6.18], leaves: true, cast: [1.03, 1, 0.95],
    at: ([w, s, e, n], size, { infrared } = {}) => `https://geo.dgterritorio.gov.pt/wms/ortos2025?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: `Ortos2025-${infrared ? "IRG" : "RGB"}`, STYLES: "", CRS: "EPSG:4326", BBOX: [s, w, n, e].join(","), WIDTH: size, HEIGHT: size, FORMAT: "image/png", TRANSPARENT: "TRUE" })}`,
    source: { name: "Direção-Geral do Território, Ortofotos 25 cm, Portugal Continental, 2025", license: "CC BY 4.0", url: "https://dados.gov.pt/pt/datasets/ortofotos-25-cm-portugal-continental-2025/" },
  },
  // Only around Mount Fuji.
  jp: { area: FUJI, snowy: true, read: fujiPhoto, source: FUJI_PHOTO },
  // Around Milford Sound.
  nz: { box: MILFORD, leaves: true, read: milfordPhoto, source: PHOTO },
  // Only Turku's own.
  fi: TURKU_PHOTO,
  // Only Prague's own.
  cz: PRAGUE_PHOTO,
  // Only around Everest. A pixel is 10 m, which is enough for mountains and far too coarse for a city. March 18, 2022 had no clouds, short shadows and little fresh snow.
  np: {
    area: [27.75, 86.6, 28.25, 87.15], snowy: true,
    at: satellite(["S2B_MSIL2A_20220318T044659_R076_T45RVL_20240525T223128", "S2B_MSIL2A_20220318T044659_R076_T45RVM_20240525T223128"]),
    source: { name: "Contains modified Copernicus Sentinel data 2022", license: "Copernicus Sentinel data terms (free, full and open)", url: "https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice" },
  },
  // Only around Bariloche, for the forests and mountains. January 9, 2026 had no clouds, and little snow was left. The curve is brighter than Everest's, because little here is white.
  ar: {
    area: [-41.2, -71.4, -41.07, -71.22],
    at: satellite(["S2C_MSIL2A_20260109T142721_R053_T19GBQ_20260109T180225", "S2C_MSIL2A_20260109T142721_R053_T19GCQ_20260109T180225"], { range: "1000,5000", gamma: 1.6 }),
    source: { name: "Contains modified Copernicus Sentinel data 2026", license: "Copernicus Sentinel data terms (free, full and open)", url: "https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice" },
  },
};

/** Gets one square photo. */
const photoOf = (country, box, size, options, net) => (PHOTOS[country].read ? PHOTOS[country].read(box, size) : photoFrom(PHOTOS[country].at(box, size, options), net));
/** Whether the photos are one city's own, which end at its border and have gaps to fill. */
export const endsAtBorder = (from) => Boolean(from?.box && !from.read);

/** Which photos a spot uses: its country's, unless a smaller area in that country has its own. */
export const photoKey = (country, [lat, lon]) => Object.keys(PHOTOS).find((k) => { const { country: of, area: [s, w, n, e] = [] } = PHOTOS[k]; return of === country && lat > s && lat < n && lon > w && lon < e; }) ?? country;
/** The open photos that cover a spot, or null. */
export function photosAt(country, [lat, lon]) {
  const from = PHOTOS[photoKey(country, [lat, lon])], [s, w, n, e] = from?.box ?? from?.area ?? [-90, -180, 90, 180];
  return from && lat > s && lat < n && lon > w && lon < e ? from : null;
}

/** One photo, from one address or from several layers. */
async function photoFrom(address, options) {
  if (!Array.isArray(address)) return getBytes(address, options);
  const layers = await Promise.all(address.map((a) => getBytes(a, options))), { width, height } = await sharp(layers[0]).metadata();
  return sharp({ create: { width, height, channels: 4, background: "#0000" } }).composite(layers.map((input) => ({ input }))).png({ compressionLevel: 1 }).toBuffer();
}

/** Brightens deep shade, and holds back sand and white roofs, which would burn out. Takes and gives a brightness from 0 to 255. */
export const evenLight = (l) => (l < 90 ? 34 + l * 0.86 : l < 170 ? 111.4 + (l - 90) * 1.05 : 195.4 + (l - 170) * 0.5);

/** Fills the parts of a photo that were never taken: deep water, or plain country where `onLand` says there is land. Evens out the light in the rest, and multiplies red, green and blue by `cast`, which takes the yellow out of Rio's photos unless another is given. Deep shade has no color of its own, so it turns green where `wooded` says there are trees and gray elsewhere. The spots are given from 0 to 1, from the left and the top. */
export async function fillGaps(photo, { onLand = () => false, wooded = () => false, sea = [58, 82, 88], land = [112, 118, 94], cast = [0.99, 0.97, 1.1] } = {}) {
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
    const l = (data[i] + data[i + 1] + data[i + 2]) / 3, to = evenLight(l), own = Math.min(1, Math.max(0, (l - 25) / 60)), blue = l < 150 ? cast[2] : cast[2] + (Math.min(1, cast[2]) - cast[2]) * Math.min(1, (l - 150) / 50);
    for (let c = 0; c < 3; c++) out[k + c] = Math.min(255, to * (own * (data[i + c] / Math.max(l, 1)) * [cast[0], cast[1], blue][c] + (1 - own) * shade[c]));
  }
  return sharp(out, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer();
}

/** Aerial photos of the ground, where a country shares them openly. `at` can move the middle of the `near` and `mid` photos to another spot, as [lat, lon]. */
export async function photosFor([lat0, lon0], reach, folder, { country = "us", year, beyond = null, onLand, wooded, at = {} } = {}) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), widths = [reach * 0.2, reach * 0.46, reach * 1.05].map(Math.round);
  // Meters east and north of the map's center.
  const middles = ["near", "mid", "far"].map((name) => (at[name] ? [(at[name][1] - lon0) * kx, (at[name][0] - lat0) * METERS] : [0, 0]));
  const { snowy = false } = PHOTOS[country];
  let brighter = 1;
  const shots = await Promise.all(["near", "mid", "far"].map(async (name, k) => {
    // The widest photo of a large map needs more detail.
    const wide = (name === "far" && (reach > 6000 || country === "fr")) || (name === "mid" && Boolean(beyond)), size = wide ? 4096 : 2048;
    // x and y count pieces from the left and the top, when the photo is asked for in several.
    const w = widths[k], [mx, my] = middles[k], ask = (net, size, across = 1, x = 0, y = 0) => photoOf(country, [lon0 + (mx - w + (2 * w * x) / across) / kx, lat0 + (my + w - (2 * w * (y + 1)) / across) / METERS, lon0 + (mx - w + (2 * w * (x + 1)) / across) / kx, lat0 + (my + w - (2 * w * y) / across) / METERS], size, { year }, net);
    const get = (tries, ...what) => ask({ timeout: 45_000, tries }, ...what);
    // A large photo can be slow, so it is asked for again in quarters, and then at half the size.
    const quarters = async () => {
      const at = [[0, 0], [1, 0], [0, 1], [1, 1]], pieces = [];
      for (const [x, y] of at) pieces.push({ input: await get(3, size / 2, 2, x, y), left: (x * size) / 2, top: (y * size) / 2 });
      return sharp({ create: { width: size, height: size, channels: 4, background: "#0000" } }).composite(pieces).png().toBuffer();
    };
    const got = await (wide ? quarters() : get(1, size).catch(quarters).catch(() => get(2, size))).catch(() => get(3, size / 2)), own = endsAtBorder(PHOTOS[country]), photo = sharp(own ? await fillGaps(got, { cast: PHOTOS[country].cast, onLand: onLand && ((u, v) => onLand([((u * 2 - 1) * w + mx) * 2, ((1 - v * 2) * w + my) * 2])), wooded: wooded && ((u, v) => wooded([((u * 2 - 1) * w + mx) * 2, ((1 - v * 2) * w + my) * 2])) }) : got);
    const { channels } = await photo.stats();
    if (channels[0].stdev < 3) throw new Error("The photo came back blank.");
    // Photos are darker and bluer than the scene's afternoon light.
    const lift = own || snowy ? 1 : Math.min(1.25, 118 / ((channels[0].mean + channels[1].mean + channels[2].mean) / 3));
    if (name === "far") brighter = lift;
    const lit = own || snowy ? photo : photo.linear([lift * 1.03, lift, lift * 0.95], [4, 3, 0]);
    return { name, wide, lit: await lit.removeAlpha().png({ compressionLevel: 1 }).toBuffer() };
  }));
  const EVEN = 40, raw = (b, size) => (size ? sharp(b).resize(size, size, { fit: "fill" }) : sharp(b)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const tone = beyond && !snowy && toneOf((await raw(shots[2].lit, EVEN)).data, EVEN);
  const toned = async (png, across, even, off) => { const { data, info } = await raw(png); return sharp(even(data, info.width, across, off), { raw: { width: info.width, height: info.height, channels: 3 } }); };
  const saved = await Promise.all(shots.map(async ({ name, wide, lit: png }, k) => {
    const lit = tone ? await toned(png, widths[k] / widths[2], tone, [middles[k][0] / (2 * widths[2]), -middles[k][1] / (2 * widths[2])]) : sharp(png);
    return [name, await lit.clone().resize({ width: 3584, withoutEnlargement: true }).webp({ quality: wide ? 60 : 68 }).toBuffer(), await lit.clone().resize({ width: wide ? 2048 : 1024, withoutEnlargement: true }).webp({ quality: 66 }).toBuffer()];
  }));
  if (beyond && !endsAtBorder(PHOTOS[country])) {
    // As bright as the far photo, so the map's edge doesn't show.
    const w = beyond.half, box = [lon0 - w / kx, lat0 - w / METERS, lon0 + w / kx, lat0 + w / METERS];
    const taken = await photoOf(country, box, 2048, { year }, { timeout: 90_000 }), plain = snowy ? await sharp(taken).removeAlpha().png().toBuffer() : await sharp(taken).linear([brighter * 1.03, brighter, brighter * 0.95], [4, 3, 0]).png().toBuffer(), wide = snowy ? plain : await (await toned(plain, 1, toneOf((await raw(plain, EVEN)).data, EVEN))).png().toBuffer();
    writeFileSync(`${folder}/beyond.webp`, await sharp(wide).webp({ quality: 60 }).toBuffer());
    writeFileSync(`${folder}/beyond-small.webp`, await sharp(wide).resize(1024).webp({ quality: 60 }).toBuffer());
  }
  // Saved together, so a place never ends up with only some of its photos.
  for (const [name, large, small] of saved) { writeFileSync(`${folder}/${name}.webp`, large); writeFileSync(`${folder}/${name}-small.webp`, small); }
  return widths;
}
