// The photo of Dallas. The survey's sharp aerial photo is from July 4, 2022, in a drought, so lawns, parks and the river's meadows look like bare dirt.
// A clear spring day from a satellite shows what really grows, and only that ground turns green. The aerial photo keeps all its detail.
import sharp from "sharp";
import { getBytes } from "./net.mjs";

/** Around downtown, [south, west, north, east]. */
export const DALLAS = [32.7, -96.89, 32.85, -96.7];
export const DALLAS_PHOTO = {
  name: "USDA NAIP photos through USGS, and contains modified Copernicus Sentinel data 2026, edited by OpenCities",
  license: "Public domain, and Copernicus Sentinel data terms (free, full and open)", url: "https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice",
};
/** May 3, 2026: no clouds, and the grass has grown. Each of the satellite's own tiles covers a part. */
export const DALLAS_DAY = ["SPB", "SQB"].map((t) => `S2C_MSIL2A_20260503T170851_R112_T14${t}_20260503T204816`);

const step = (from, to, v) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
/** The color of spring grass for its brightness, from the satellite's picture of the river meadows. */
const GRASS = [0.94, 1.1, 0.71];
/** Pavement's color for its brightness. The builder warms every photo a little afterward. */
const PAVED = [0.98, 1, 1.03];

/** Turns dry grass green where the satellite sees leaves, makes pavement grayer, and opens the towers' long blue shadows. `alive` has infrared, red and green light for each spot, from 0 to 255. */
export function springColor(fine, alive) {
  const out = Buffer.alloc(fine.length);
  for (let k = 0; k < fine.length; k += 3) {
    const l = fine[k] * 0.3 + fine[k + 1] * 0.59 + fine[k + 2] * 0.11, leaves = step(0.18, 0.42, (alive[k] - alive[k + 1]) / Math.max(1, alive[k] + alive[k + 1]));
    // Roofs and concrete are pale or gray, and dry grass is neither.
    const warm = (fine[k] + fine[k + 1]) / 2 - fine[k + 2], grass = leaves * step(4, 22, warm) * (1 - step(185, 220, l)), shade = (1 - leaves) * (1 - step(45, 105, l)) * 0.75;
    // Low sun and haze stain streets and parking lots brown, so what isn't alive loses half its color.
    const gray = (1 - leaves) * 0.55;
    for (let c = 0; c < 3; c++) {
      const own = fine[k + c] + (l * PAVED[c] - fine[k + c]) * gray, green = own + (l * 0.8 * GRASS[c] - own) * grass * 0.85;
      out[k + c] = Math.min(255, green + (112 + l * 0.2 - green) * shade);
    }
  }
  return out;
}

/** One square photo between two corners, [west, south, east, north]. `space` gives the addresses of the satellite's layers, and `air` the address of the aerial photo. */
export async function dallasPhoto(box, size, { space, air }) {
  const small = Math.min(2048, Math.ceil(((box[3] - box[1]) * 111320) / 8)), raw = { raw: { width: size, height: size, channels: 3 } };
  const [photo, ...layers] = await Promise.all([getBytes(air(box, size), { timeout: 60_000 }), ...space(box, small).map((a) => getBytes(a, { timeout: 90_000 }))]);
  const day = await sharp({ create: { width: small, height: small, channels: 4, background: "#0000" } }).composite(layers.map((input) => ({ input }))).removeAlpha().png({ compressionLevel: 1 }).toBuffer();
  const alive = await sharp(day).resize(size, size, { kernel: "cubic", fit: "fill" }).raw().toBuffer(), fine = await sharp(photo).resize(size, size, { fit: "fill" }).removeAlpha().raw().toBuffer();
  return sharp(springColor(fine, alive), raw).png({ compressionLevel: 1 }).toBuffer();
}
