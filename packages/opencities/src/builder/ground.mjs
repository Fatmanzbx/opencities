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

/** Where open aerial photos come from, by country. Each answers with the address of one square photo between two corners, [west, south, east, north]. */
export const PHOTOS = {
  us: {
    at: (box, size) => `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?${new URLSearchParams({ bbox: box.join(","), bboxSR: "4326", imageSR: "4326", size: `${size},${size}`, adjustAspectRatio: "false", format: "jpg", compressionQuality: "92", interpolation: "RSP_BilinearInterpolation", f: "image" })}`,
    source: { name: "USDA NAIP through USGS", license: "Public domain", url: "https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip" },
  },
  // `year` picks an older photo, because the newest may show a building site or a passing event.
  fr: {
    at: ([w, s, e, n], size, { year = "", infrared } = {}) => `https://data.geopf.fr/wms-r/wms?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: `ORTHOIMAGERY.ORTHOPHOTOS${infrared ? `.IRC${year && `.${year}`}` : year}`, STYLES: "", CRS: "EPSG:4326", BBOX: [s, w, n, e].join(","), WIDTH: size, HEIGHT: size, FORMAT: "image/jpeg" })}`,
    source: { name: "IGN, BD ORTHO", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/bdortho" },
  },
};

/** Aerial photos of the ground, where a country shares them openly. */
export async function photosFor([lat0, lon0], reach, folder, { country = "us", year } = {}) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), widths = [reach * 0.2, reach * 0.46, reach * 1.05].map(Math.round);
  const shots = await Promise.all(["near", "mid", "far"].map(async (name, k) => {
    // The widest photo of a large map needs more detail.
    const wide = name === "far" && (reach > 6000 || country === "fr"), size = wide ? 4096 : 2048;
    // x and y count pieces from the left and the top, when the photo is asked for in several.
    const w = widths[k], ask = (size, across = 1, x = 0, y = 0) => PHOTOS[country].at([lon0 + (-w + (2 * w * x) / across) / kx, lat0 + (w - (2 * w * (y + 1)) / across) / METERS, lon0 + (-w + (2 * w * (x + 1)) / across) / kx, lat0 + (w - (2 * w * y) / across) / METERS], size, { year });
    const get = (tries, ...what) => getBytes(ask(...what), { timeout: 45_000, tries });
    // A large photo can be slow, so it is asked for again in quarters, and then at half the size.
    const quarters = async () => {
      const at = [[0, 0], [1, 0], [0, 1], [1, 1]], pieces = [];
      for (const [x, y] of at) pieces.push({ input: await get(3, size / 2, 2, x, y), left: (x * size) / 2, top: (y * size) / 2 });
      return sharp({ create: { width: size, height: size, channels: 3, background: "#000" } }).composite(pieces).png().toBuffer();
    };
    const photo = sharp(await (wide ? quarters() : get(1, size).catch(quarters)).catch(() => get(3, size / 2)));
    const { channels } = await photo.stats();
    if (channels[0].stdev < 3) throw new Error("The photo came back blank.");
    // Photos are darker and bluer than the scene's afternoon light.
    const lift = Math.min(1.25, 118 / ((channels[0].mean + channels[1].mean + channels[2].mean) / 3));
    const lit = photo.linear([lift * 1.03, lift, lift * 0.95], [4, 3, 0]);
    return [name, await lit.clone().resize({ width: 3584, withoutEnlargement: true }).webp({ quality: wide ? 60 : 68 }).toBuffer(), await lit.clone().resize({ width: wide ? 2048 : 1024, withoutEnlargement: true }).webp({ quality: 66 }).toBuffer()];
  }));
  // Saved together, so a place never ends up with only some of its photos.
  for (const [name, large, small] of shots) { writeFileSync(`${folder}/${name}.webp`, large); writeFileSync(`${folder}/${name}-small.webp`, small); }
  return widths;
}
