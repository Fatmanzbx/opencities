// Ground heights from Geoscience Australia's 5 meter model of the bare ground, made from laser scans.
import { getBytes } from "./net.mjs";

const SERVICE = "https://services.ga.gov.au/gis/services/DEM_LiDAR_5m_2025/MapServer/WCSServer";
export const AUSTRALIA = { name: "Geoscience Australia, 5 m Digital Elevation Model from LiDAR", license: "CC BY 4.0", url: "https://services.ga.gov.au/gis/rest/services/DEM_LiDAR_5m_2025/MapServer", used: "Ground heights on land" };

/** Reads an uncompressed picture of 32-bit heights, stored in tiles. Tiles of open sea are left out of the file, so their heights are null. */
export function readHeights(b) {
  const little = b.toString("latin1", 0, 2) === "II", u16 = (at) => (little ? b.readUInt16LE(at) : b.readUInt16BE(at)), u32 = (at) => (little ? b.readUInt32LE(at) : b.readUInt32BE(at)), f32 = (at) => (little ? b.readFloatLE(at) : b.readFloatBE(at));
  if (!/^(II|MM)$/.test(b.toString("latin1", 0, 2)) || u16(2) !== 42) throw new Error("The ground heights came back in another form.");
  const tags = new Map(), from = u32(4);
  for (let i = 0; i < u16(from); i++) {
    const at = from + 2 + i * 12, kind = u16(at + 2), count = u32(at + 4), size = kind === 3 ? 2 : kind === 4 ? 4 : 0;
    if (size) { const start = size * count > 4 ? u32(at + 8) : at + 8; tags.set(u16(at), Array.from({ length: count }, (_, k) => (size === 2 ? u16 : u32)(start + k * size))); }
  }
  const one = (tag, usual) => tags.get(tag)?.[0] ?? usual, width = one(256), height = one(257), across = one(322), down = one(323), starts = tags.get(324), sizes = tags.get(325);
  if (one(259, 1) !== 1 || one(258) !== 32 || one(339) !== 3 || !across || !down || !starts || !sizes) throw new Error("The ground heights came back in another form.");
  const up = new Float32Array(width * height).fill(NaN), row = Math.ceil(width / across);
  starts.forEach((start, t) => {
    if (!start || !sizes[t]) return;
    const left = (t % row) * across, top = Math.floor(t / row) * down;
    for (let y = 0; y < down && top + y < height; y++) for (let x = 0; x < across && left + x < width; x++) {
      const v = f32(start + (y * across + x) * 4);
      if (v > -100 && v < 2300) up[(top + y) * width + left + x] = v;
    }
  });
  return { width, height, up };
}

/** Reads the bare ground inside a box, and returns a way to ask for its height in meters. The answer is null where it isn't known, such as over water. */
export async function australiaGround([s, w, n, e], say = () => {}) {
  say("Reading bare ground heights from Geoscience Australia...");
  // A little wider than the map, so that its edges are known too.
  const box = [w - 0.001, s - 0.001, e + 0.001, n + 0.001], STEP = 0.0001, size = [box[2] - box[0], box[3] - box[1]].map((v) => Math.round(v / STEP));
  // The service only answers in its own coordinates, EPSG:4283, which are within 2 m of the map's.
  const ask = new URLSearchParams({ SERVICE: "WCS", VERSION: "1.0.0", REQUEST: "GetCoverage", COVERAGE: "1", CRS: "EPSG:4283", RESPONSE_CRS: "EPSG:4283", BBOX: box.map((v) => v.toFixed(5)).join(","), WIDTH: size[0], HEIGHT: size[1], FORMAT: "GeoTIFF" });
  const { width, height, up } = readHeights(await getBytes(`${SERVICE}?${ask}`, { timeout: 180_000 }));
  return (lat, lon) => {
    const x = ((lon - box[0]) / (box[2] - box[0])) * width - 0.5, y = ((box[3] - lat) / (box[3] - box[1])) * height - 0.5, i = Math.floor(x), j = Math.floor(y);
    let z = 0, all = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const c = i + a, r = j + b, v = c >= 0 && r >= 0 && c < width && r < height ? up[r * width + c] : NaN, k = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j);
      if (!Number.isNaN(v)) { z += v * k; all += k; }
    }
    return all > 0.01 ? z / all : null;
  };
}
