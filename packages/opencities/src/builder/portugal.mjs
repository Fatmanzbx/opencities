// Bare ground of mainland Portugal from the national laser scan of 2024 and 2025 (Direção-Geral do Território, CC BY 4.0).
// The agency's own downloads need an account, so this reads the copy that Mapterhorn, an open terrain project, shares as map tiles.
import sharp from "sharp";
import { getBytes } from "./net.mjs";

const ZOOM = 15, SIZE = 512, TILES = "https://tiles.mapterhorn.com";
export const PORTUGAL = { name: "Direção-Geral do Território, LiDAR 2024, through Mapterhorn", license: "CC BY 4.0", url: "https://dados.gov.pt/pt/datasets/dados-lidar-de-portugal-continental/", used: "Ground heights on land" };

/** Reads between the four nearest heights, which can lie in different tiles. `tileAt` gives a tile's raw colors. The answer is null over the sea, where the tiles hold exactly zero, and where there is no tile. */
export const groundOf = (tileAt, zoom = ZOOM, size = SIZE) => (lat, lon) => {
  const n = 2 ** zoom * size, x = ((lon + 180) / 360) * n - 0.5, y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n - 0.5, i = Math.floor(x), j = Math.floor(y);
  let sum = 0, weight = 0;
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const c = i + a, r = j + b, t = tileAt(Math.floor(c / size), Math.floor(r / size)), at = ((r % size) * size + (c % size)) * 3;
    const z = t ? t[at] * 256 + t[at + 1] + t[at + 2] / 256 - 32768 : 0, k = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j);
    if (z !== 0) { sum += z * k; weight += k; }
  }
  return weight > 0.3 ? sum / weight : null;
};

/** The bare ground inside a box of [south, west, north, east], as a function of latitude and longitude. */
export async function portugalGround([s, w, n, e], say = () => {}) {
  const px = (lon) => Math.floor(((lon + 180) / 360) * 2 ** ZOOM), py = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** ZOOM), edge = 0.001, tiles = new Map(), wanted = [];
  for (let x = px(w - edge); x <= px(e + edge); x++) for (let y = py(n + edge); y <= py(s - edge); y++) wanted.push([x, y]);
  say(`Reading ${wanted.length} squares of bare ground from Portugal's laser scan...`);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t; (t = wanted.pop()); ) {
      const b = await getBytes(`${TILES}/${ZOOM}/${t.join("/")}.webp`).catch((err) => { if (/answered 404/.test(err.message)) return null; throw err; });
      if (!b) continue;
      const { data, info } = await sharp(b).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      if (info.width !== SIZE || info.height !== SIZE) throw new Error("The ground heights came back in another form.");
      tiles.set(t.join(), data);
    }
  }));
  return groundOf((x, y) => tiles.get(`${x},${y}`));
}
