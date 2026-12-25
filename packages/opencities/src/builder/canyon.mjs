// The photo around the Grand Canyon. The survey's aerial photo was taken in low sun, so black shadows fill the side canyons and the red layers look beige.
// One clear day near midsummer from a satellite gives the color, and the aerial photo adds only the fine detail that a satellite can't see, as around Mount Fuji.
import sharp from "sharp";
import { getBytes } from "./net.mjs";

/** Around Grand Canyon Village and the temples across the river, [south, west, north, east]. */
export const CANYON = [36.02, -112.22, 36.18, -112.02];
export const CANYON_PHOTO = {
  name: "Contains modified Copernicus Sentinel data 2026, and USDA NAIP photos through USGS, edited by OpenCities",
  license: "Copernicus Sentinel data terms (free, full and open), and public domain", url: "https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice",
};
/** June 10, 2026: no clouds, and the sun 19 degrees from straight up, so even the deep side canyons are lit. Each of the satellite's own tiles covers a part. */
export const CANYON_DAY = ["SVF", "SVE", "SUF", "SUE"].map((t) => `S2C_MSIL2A_20260610T180911_R084_T12${t}_20260610T231558`);
/** Light from 0 to half of what falls on the ground, with a screen's usual curve, so the rock keeps the color that was measured. */
export const CANYON_CURVE = { range: "1000,6000", gamma: 2.2 };
/** The satellite sees about this much, in meters. Anything smaller comes from the aerial photo. */
const SEES = 10;

/** Adds only the brightness of the fine detail, so the color stays the satellite's. Fuji's version holds back on pale ground, which is snow there and rock here. */
export function detail(base, fine, soft) {
  const out = Buffer.alloc(base.length), light = (b, k) => b[k] * 0.3 + b[k + 1] * 0.59 + b[k + 2] * 0.11 + 12;
  for (let k = 0; k < base.length; k += 3) {
    const by = Math.min(1.5, Math.max(0.65, light(fine, k) / light(soft, k)));
    for (let c = 0; c < 3; c++) out[k + c] = Math.min(255, base[k + c] * by);
  }
  return out;
}

/** One square photo between two corners, [west, south, east, north]. `space` gives the addresses of the satellite's layers, and `air` the address of the aerial photo. */
export async function canyonPhoto(box, size, { space, air }) {
  const pixel = ((box[3] - box[1]) * 111320) / size, small = Math.max(256, Math.min(2048, Math.ceil((size * pixel) / 8))), raw = { raw: { width: size, height: size, channels: 3 } };
  const layers = await Promise.all(space(box, small).map((a) => getBytes(a, { timeout: 90_000 })));
  const day = await sharp({ create: { width: small, height: small, channels: 4, background: "#0000" } }).composite(layers.map((input) => ({ input }))).removeAlpha().png({ compressionLevel: 1 }).toBuffer();
  const base = await sharp(day).resize(size, size, { kernel: "cubic", fit: "fill" }).raw().toBuffer();
  if (pixel > SEES / 2) return sharp(base, raw).png({ compressionLevel: 1 }).toBuffer();
  const fine = await sharp(await getBytes(air(box, size), { timeout: 45_000 })).resize(size, size, { fit: "fill" }).removeAlpha().raw().toBuffer(), soft = await sharp(fine, raw).blur(SEES / pixel).raw().toBuffer();
  return sharp(detail(base, fine, soft), raw).png({ compressionLevel: 1 }).toBuffer();
}
