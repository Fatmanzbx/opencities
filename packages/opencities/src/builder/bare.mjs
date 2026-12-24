// Bare ground from GEDTM30, an open model of the world's ground every 30 m with buildings and trees taken off. It is one very large file, so only the tiles a place needs are read.
import { inflateSync, zstdDecompressSync } from "node:zlib";
import { getBytes } from "./net.mjs";

const FILE = "https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif";
/** The credit for it. */
export const BARE = { name: "OpenGeoHub, GEDTM30 v1.2, edited by OpenCities", license: "CC BY 4.0", url: "https://zenodo.org/records/18887460", used: "Ground heights" };

/** Reads a picture's description in a BigTIFF: its values' kind, their count, and where they are, by tag. A few small values sit in the description itself, which starts at byte `from`. */
export function describe(b, from) {
  const tags = {};
  for (let i = 0, n = Number(b.readBigUInt64LE(0)); i < n; i++) {
    const p = 8 + i * 20, kind = b.readUInt16LE(p + 2), count = Number(b.readBigUInt64LE(p + 4));
    tags[b.readUInt16LE(p)] = { kind, count, at: count * WIDE[kind] <= 8 ? from + p + 12 : Number(b.readBigUInt64LE(p + 12)) };
  }
  return tags;
}
const WIDE = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8, 16: 8 }, READ = { 1: "readUInt8", 3: "readUInt16LE", 4: "readUInt32LE", 12: "readDoubleLE", 16: "readBigUInt64LE" };

/** Undoes the two ways neighboring numbers are stored as differences. Returns whole or floating numbers, row by row. */
export function unpack(raw, size, { predictor, bytes, float, signed }) {
  const out = new Float64Array(size * size), row = size * bytes;
  for (let y = 0; y < size; y++) {
    const r = Buffer.from(raw.subarray(y * row, (y + 1) * row));
    if (predictor === 3) {
      for (let i = 1; i < row; i++) r[i] = (r[i] + r[i - 1]) & 255;
      const f = Buffer.alloc(row);
      for (let x = 0; x < size; x++) for (let k = 0; k < bytes; k++) f[x * bytes + bytes - 1 - k] = r[k * size + x];
      for (let x = 0; x < size; x++) out[y * size + x] = f.readFloatLE(x * bytes);
      continue;
    }
    for (let x = 0, before = 0; x < size; x++) {
      let v = bytes === 2 ? r.readUInt16LE(x * 2) : r.readUInt32LE(x * 4);
      if (predictor === 2) {
        before = v = bytes === 2 ? (v + before) & 65535 : (v + before) >>> 0;
        if (float) r.writeUInt32LE(v, x * 4);
      }
      out[y * size + x] = float ? r.readFloatLE(x * 4) : !signed ? v : bytes === 2 ? (v << 16) >> 16 : v | 0;
    }
  }
  return out;
}

const piece = (from, long) => getBytes(FILE, { range: [from, long], timeout: 60_000 });

/** The bare ground inside a box of [south, west, north, east], as a function of latitude and longitude. Null where it isn't known, such as over the sea. */
export async function bareGround([south, west, north, east]) {
  const first = await piece(0, 16);
  if (first.toString("latin1", 0, 2) !== "II" || first.readUInt16LE(2) !== 43) throw new Error("The ground file came in another form.");
  const start = Number(first.readBigUInt64LE(8)), tags = describe(await piece(start, 4096), start);
  const values = async (tag, from = 0, n = tags[tag].count) => { const { kind, at } = tags[tag], w = WIDE[kind], b = await piece(at + from * w, n * w); return Array.from({ length: n }, (_, i) => Number(b[READ[kind]](i * w))); };
  const one = async (tag, usual) => (tags[tag] ? (await values(tag, 0, 1))[0] : usual), text = async (tag) => (tags[tag] ? (await piece(tags[tag].at, tags[tag].count)).toString("latin1").split("\0")[0] : "");
  const [wide, size, packing, predictor, bits, sample] = [await one(256), await one(322), await one(259), await one(317, 1), await one(258), await one(339, 1)], [cell] = await values(33550), tie = await values(33922);
  // The file says its numbers are tenths of a meter, but they are meters: Victoria Peak, 552 m high, reads 535.
  const nothing = Number((await text(42113)) || NaN), across = Math.ceil(wide / size);
  const px = (lon) => (lon - tie[3]) / cell - 0.5, py = (lat) => (tie[4] - lat) / cell - 0.5, tiles = new Map(), jobs = [];
  for (let j = Math.floor(py(north) / size); j <= Math.floor((py(south) + 1) / size); j++) for (let i = Math.floor(px(west) / size); i <= Math.floor((px(east) + 1) / size); i++) jobs.push((async () => {
    const [[at], [long]] = await Promise.all([values(324, j * across + i, 1), values(325, j * across + i, 1)]);
    if (!long) return;
    const b = await piece(at, long), raw = packing === 50000 ? zstdDecompressSync(b) : packing === 8 || packing === 32946 ? inflateSync(b) : packing === 1 ? b : null;
    if (!raw) throw new Error(`The ground file is packed in a way that can't be read here (${packing}).`);
    tiles.set(`${i}/${j}`, unpack(raw, size, { predictor, bytes: bits / 8, float: sample === 3, signed: sample === 2 }));
  })());
  await Promise.all(jobs);
  const read = (x, y) => { const v = tiles.get(`${Math.floor(x / size)}/${Math.floor(y / size)}`)?.[(y % size) * size + (x % size)]; return v === undefined || v === nothing || !Number.isFinite(v) || v > 9000 ? null : v; };
  return (lat, lon) => {
    const x = px(lon), y = py(lat), i = Math.floor(x), j = Math.floor(y);
    let z = 0, n = 0;
    for (const a of [0, 1]) for (const b of [0, 1]) { const v = read(i + a, j + b), w = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j); if (v !== null) { z += v * w; n += w; } }
    return n > 0.25 ? z / n : null;
  };
}

/** Bare ground for a dense city, with the false hills that remain taken out of its streets. */
export async function townGround(box, say = () => {}, ways = []) {
  say("Reading bare ground from GEDTM30...");
  const ground = settle(await bareGround(box), ways);
  return Object.assign((lat, lon) => { const z = ground(lat, lon); return z === null ? null : Math.max(0, z); }, { source: BARE });
}

/** The steepest that each kind of road usually climbs. A steeper stretch is a sign of a building left in the ground. */
const CLIMB = { motorway: 0.06, trunk: 0.06, primary: 0.06, secondary: 0.08, tertiary: 0.1, unclassified: 0.12, residential: 0.12, living_street: 0.12 };

/** Takes false hills out of a town. Its ground may still hold part of the tall buildings on it, which makes streets climb where they are flat. Heights are only ever lowered, and only until each road is no steeper than its kind usually is, so real slopes stay. `ways` are roads from the map. */
export function settle(ground, ways, { near = 50 } = {}) {
  const spots = new Map(), KY = 111320, first = ways.flatMap((w) => w.geometry ?? []).find(Boolean);
  if (!first) return ground;
  const KX = KY * Math.cos((first.lat * Math.PI) / 180), key = (q) => `${q.lat.toFixed(6)},${q.lon.toFixed(6)}`;
  const spot = (q) => { const k = key(q); let s = spots.get(k); if (!s) { const z = ground(q.lat, q.lon); spots.set(k, (s = { lat: q.lat, lon: q.lon, was: z, z: z ?? Infinity, next: [] })); } return s; };
  for (const w of ways) {
    const climb = CLIMB[(w.tags?.highway ?? "").replace(/_link$/, "")], t = w.tags ?? {};
    if (!climb || (t.bridge && t.bridge !== "no") || (t.tunnel && t.tunnel !== "no")) continue;
    const line = (w.geometry ?? []).filter(Boolean);
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]], long = Math.hypot((b.lon - a.lon) * KX, (b.lat - a.lat) * KY), n = Math.max(1, Math.ceil(long / 25));
      let before = spot(a);
      for (let k = 1; k <= n; k++) { const s = spot(k === n ? b : { lat: a.lat + ((b.lat - a.lat) * k) / n, lon: a.lon + ((b.lon - a.lon) * k) / n }), rise = (long / n) * climb; before.next.push([s, rise]); s.next.push([before, rise]); before = s; }
    }
  }
  // Lowest first, so each spot is settled once: its own height, or what it can climb to from a neighbor.
  const line = [...spots.values()].filter((s) => Number.isFinite(s.z)).map((s) => [s.z, s]).sort((a, b) => a[0] - b[0]), heap = [];
  const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ; ) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top; };
  for (let i = 0; i < line.length || heap.length; ) {
    const [z, s] = heap.length && (i >= line.length || heap[0][0] < line[i][0]) ? pop() : line[i++];
    if (z > s.z || s.done) continue;
    s.done = true;
    for (const [o, rise] of s.next) if (z + rise < o.z) { o.z = z + rise; push([o.z, o]); }
  }
  // Ground beside a road comes down with it, and less so further away.
  const CELL = 0.001, grid = new Map();
  for (const s of spots.values()) if (s.was !== null) { const k = `${Math.floor(s.lat / CELL)},${Math.floor(s.lon / CELL)}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }
  return (lat, lon) => {
    const z = ground(lat, lon);
    if (z === null) return null;
    let low = 0, all = 0, close = Infinity;
    const i = Math.floor(lat / CELL), j = Math.floor(lon / CELL), reach = near * 2;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const s of grid.get(`${i + a},${j + b}`) ?? []) { const d = Math.hypot((s.lat - lat) * KY, (s.lon - lon) * KX); if (d > reach) continue; const w = 1 / (d + 8) ** 2; low += s.z * w; all += w; close = Math.min(close, d); }
    if (!all) return z;
    // Hillsides above a town are left alone: roads there really are steep, and towers are few.
    const fade = Math.min(1, Math.max(0, (reach - close) / near)) * Math.min(1, Math.max(0, (80 - z) / 30));
    return Math.min(z, z + (low / all - z) * fade);
  };
}
