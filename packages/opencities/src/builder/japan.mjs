// The photo around Mount Fuji. Japan's aerial photos are sharp but pieced together from many years and seasons, so their seams would cross the whole mountain.
// One clear day from a satellite gives the color, the forest and the snow, and the aerial photos add only the fine detail that a satellite can't see.
import sharp from "sharp";
import { getBytes } from "./net.mjs";

/** Around Mount Fuji, [south, west, north, east]. */
export const FUJI = [35.1, 138.4, 35.75, 139.1];
export const FUJI_PHOTO = {
  name: "Contains modified Copernicus Sentinel data 2023, and GSI Japan photos edited by OpenCities",
  license: "Copernicus Sentinel data terms (free, full and open), and Public Data License 1.0 (Japan), compatible with CC BY 4.0", url: "https://maps.gsi.go.jp/development/ichiran.html",
};
/** May 17, 2023: no clouds, fresh leaves, and snow still on the summit. Each of the satellite's own tiles covers a part. */
const DAY = ["S2A_MSIL2A_20230517T012701_R074_T54SUE_20240904T105804", "S2A_MSIL2A_20230517T012701_R074_T54STE_20240904T105804"];
/** The zoom levels that hold aerial photos. Further out, the same address answers with satellite pictures from another season. */
const ZOOMS = [14, 17];
/** The satellite sees about this much, in meters. Anything smaller comes from the aerial photo. */
const SEES = 10;

/** One square photo between two corners, [west, south, east, north], put together from the small pieces a map server shares. `least` and `most` are the zoom levels to use. */
export async function fromTiles(address, [w, s, e, n], size, [least, most], read = getBytes) {
  const z = Math.min(most, Math.max(least, Math.ceil(Math.log2((size * 360) / ((e - w) * 256))))), all = 256 * 2 ** z;
  const px = (lon) => ((lon + 180) / 360) * all, py = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * all;
  const [x0, x1] = [px(w), px(e)].map((v) => Math.floor(v / 256)), [y0, y1] = [py(n), py(s)].map((v) => Math.floor(v / 256));
  const wide = (x1 - x0 + 1) * 256, high = (y1 - y0 + 1) * 256, whole = Buffer.alloc(wide * high * 3, 128), queue = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) queue.push([x, y]);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t; (t = queue.pop()); ) {
      const piece = await sharp(await read(address(z, ...t), { timeout: 45_000 })).toColourspace("srgb").removeAlpha().raw().toBuffer(), left = (t[0] - x0) * 256, top = (t[1] - y0) * 256;
      for (let r = 0; r < 256; r++) piece.copy(whole, ((top + r) * wide + left) * 3, r * 768, (r + 1) * 768);
    }
  }));
  // The pieces are stretched toward the poles, so each row finds its own latitude. Four spots a pixel keep it smooth.
  const out = Buffer.alloc(size * size * 3), sum = new Uint32Array(size * 3);
  for (let j = 0; j < size; j++) {
    sum.fill(0);
    for (const b of [0.25, 0.75]) {
      const y = Math.min(high - 1, Math.max(0, Math.floor(py(n - ((j + b) / size) * (n - s)) - y0 * 256)));
      for (let i = 0; i < size; i++) for (const a of [0.25, 0.75]) {
        const x = Math.min(wide - 1, Math.max(0, Math.floor(px(w + ((i + a) / size) * (e - w)) - x0 * 256))), k = (y * wide + x) * 3;
        for (let c = 0; c < 3; c++) sum[i * 3 + c] += whole[k + c];
      }
    }
    for (let k = 0; k < sum.length; k++) out[j * size * 3 + k] = sum[k] / 4;
  }
  return out;
}

/** The satellite's picture of one square. Where a tile holds nothing it answers with see-through, so a failed request must stop the build and not leave a black strip. The curve keeps detail in both sunlit snow and dark forest. */
async function fromSpace(box, size) {
  const ask = (item) => `https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/${box.map((v) => v.toFixed(6)).join(",")}/${size}x${size}.png?${new URLSearchParams([["collection", "sentinel-2-l2a"], ["item", item], ["assets", "B04"], ["assets", "B03"], ["assets", "B02"], ["rescale", "1000,11500"], ["nodata", "0"], ["resampling", "cubic"], ["color_formula", "Gamma RGB 2.1"]])}`;
  const layers = await Promise.all(DAY.map((item) => getBytes(ask(item), { timeout: 90_000 })));
  return sharp({ create: { width: size, height: size, channels: 4, background: "#0000" } }).composite(layers.map((input) => ({ input }))).removeAlpha().png({ compressionLevel: 1 }).toBuffer();
}

/** Puts the fine detail of a sharp picture on a blurred one, and leaves its colors. `soft` is the sharp one without that detail. */
export function sharpen(base, fine, soft) {
  const out = Buffer.alloc(base.length);
  for (let k = 0; k < base.length; k += 3) {
    // Snow hides the rocks and paths that a summer photo shows.
    const snow = Math.min(1, Math.max(0, (Math.min(base[k], base[k + 1], base[k + 2]) - 120) / 60));
    for (let c = 0; c < 3; c++) out[k + c] = Math.min(255, base[k + c] * (1 + (Math.min(1.8, Math.max(0.5, (fine[k + c] + 12) / (soft[k + c] + 12))) - 1) * (1 - 0.75 * snow)));
  }
  return out;
}

/** Lifts dark forest and leaves snow as bright as it was. */
const LIFT = Array.from({ length: 256 }, (_, v) => Math.round(255 * (v / 255) ** 0.72));

/** One square photo between two corners, [west, south, east, north]. */
export async function fujiPhoto(box, size) {
  const pixel = ((box[3] - box[1]) * 111320) / size, from = Math.min(size, Math.ceil((size * pixel) / 8));
  const small = await fromSpace(box, Math.max(256, Math.min(2048, from))), base = await sharp(small).resize(size, size, { kernel: "cubic", fit: "fill" }).modulate({ saturation: 0.86 }).raw().toBuffer().then((b) => b.map((v) => LIFT[v])), raw = { raw: { width: size, height: size, channels: 3 } };
  if (pixel > SEES / 2) return sharp(base, raw).png({ compressionLevel: 1 }).toBuffer();
  const fine = await fromTiles((z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`, box, size, ZOOMS), soft = await sharp(fine, raw).blur(SEES / pixel).raw().toBuffer();
  return sharp(sharpen(base, fine, soft), raw).png({ compressionLevel: 1 }).toBuffer();
}
