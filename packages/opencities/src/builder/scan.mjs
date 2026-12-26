// Public laser scans, as square meter grids of what stands where: the US (USGS 3D Elevation Program), and cities elsewhere that share their own.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { EARTH, inside } from "./geo.mjs";
import { cacheDir, getJson } from "./net.mjs";
import { TURKU_SCAN } from "./turku.mjs";

export const EMPTY = -32768;
const KINDS = ["ground", "roof", "plant", "bridge", "other"], STORE = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/";
const yearOf = (name) => Math.max(0, ...(name.match(/(?:19|20)\d\d/g) ?? []).map(Number), ...(name.match(/_[A-Z]?(\d\d)$/) ? [2000 + Number(name.slice(-2))] : []));

/** Scans that a city shares as plain files. Each has a `box` of [south, west, north, east], lists the names of its files around a spot in `tiles`, and says in `placer` where a file's own coordinates are. To add one, its points must be sorted into ground, roofs and plants with the usual numbers. */
const OWN = [TURKU_SCAN];
const US = { name: "US Geological Survey 3DEP", license: "Public domain", url: "https://www.usgs.gov/3d-elevation-program" };

/** Scans that mark everything high above the street as noise (18), tall towers included. Dallas's stops at about 45 m and Minneapolis's at about 77 m, so their skylines are only in those points. */
const LOFTY = new Set(["TX_Pecos_Dallas_B3_2018", "MN_CentralMissRiver_4_B22"]);

/** Adds the high points of a scan like that to its other points. A roof has points at its own height all around it, and a bird or a speck of dust doesn't. */
export function withHigh(other, high, n) {
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const k = r * n + c, v = high[k];
    if (v === EMPTY || v <= other[k]) continue;
    let near = 0;
    for (let j = Math.max(0, r - 2); j <= Math.min(n - 1, r + 2); j++) for (let i = Math.max(0, c - 2); i <= Math.min(n - 1, c + 2); i++) { const o = high[j * n + i]; if (o !== EMPTY && Math.abs(o - v) < 40) near++; }
    if (near >= 5) other[k] = v;
  }
  return other;
}

/** The newest public scan that covers a spot, or null. */
export async function newestScan([lat, lon]) {
  const own = OWN.find(({ box: [s, w, n, e] }) => lat > s && lat < n && lon > w && lon < e);
  if (own) return { name: own.name, year: own.year, source: own.source };
  const all = await getJson("https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson");
  const holds = (g) => (g.type === "MultiPolygon" ? g.coordinates : [g.coordinates]).some(([outer]) => inside([lon, lat], outer));
  const found = all.features.filter((f) => holds(f.geometry)).map((f) => ({ name: f.properties.name, year: yearOf(f.properties.name), source: US }));
  return found.sort((a, b) => b.year - a.year)[0] ?? null;
}

/** The pieces of a US scan that touch a square map. */
async function piecesOf(root, center, half, depth) {
  const { bounds: box } = await getJson(`${root}ept.json`), size = box[3] - box[0];
  const stretch = 1 / Math.cos((center[0] * Math.PI) / 180), mx = ((center[1] * Math.PI) / 180) * EARTH, my = Math.asinh(Math.tan((center[0] * Math.PI) / 180)) * EARTH, k = half * stretch;
  const near = (key) => { const [d, x, y] = key.split("-").map(Number), w = size / 2 ** d, e = box[0] + x * w, u = box[1] + y * w; return d <= depth && e < mx + k && e + w > mx - k && u < my + k && u + w > my - k; };
  const tiles = new Set();
  for (let pages = ["0-0-0-0"]; pages.length; ) {
    const more = [];
    await Promise.all(pages.map(async (p) => { for (const [key, count] of Object.entries(await getJson(`${root}ept-hierarchy/${p}.json`))) if (near(key)) { if (count === -1) more.push(key); else if (count > 0) tiles.add(key); } }));
    pages = more.filter((p) => !tiles.has(p));
  }
  return tiles;
}

/** Heights in decimeters above the sea for every square meter, row by row from the northwest. `depth` 10 is a few points per square meter. */
export async function readScan(name, center, half, { depth = 10, say = () => {} } = {}) {
  const n = half * 2, key = createHash("sha256").update(JSON.stringify([name, center, half, depth, LOFTY.has(name) ? "high" : 1])).digest("hex").slice(0, 20), file = (k) => join(cacheDir, `scan-${key}-${k}.bin`);
  if (KINDS.every((k) => existsSync(file(k)))) return { n, half, ...Object.fromEntries(KINDS.map((k) => { const b = readFileSync(file(k)); return [k, new Int16Array(b.buffer, b.byteOffset, n * n)]; })) };
  const own = OWN.find((o) => o.name === name), root = `${STORE}${name}/`, tiles = own ? new Set(own.tiles(center, half)) : await piecesOf(root, center, half, depth);
  const grids = Object.fromEntries([...KINDS, ...(LOFTY.has(name) ? ["high"] : [])].map((k) => [k, new Int16Array(new SharedArrayBuffer(n * n * 2)).fill(EMPTY)]));
  const queue = [...tiles], total = queue.length, crew = Math.max(2, Math.min(8, availableParallelism() - (own ? 1 : 3)));
  say(`Reading ${total} tiles of the laser scan ${name}...`);
  let done = 0, told = 0;
  await Promise.all(Array.from({ length: crew }, () => new Promise((finish, fail) => {
    const worker = new Worker(new URL("./scan-worker.mjs", import.meta.url), { workerData: { root, center, half, n, grids, own: own?.name } });
    let out = 0;
    const next = () => { const key = queue.pop(); if (key) { out++; worker.postMessage(key); } else if (!out) worker.terminate().then(() => finish()); };
    worker.on("error", fail);
    worker.on("message", (m) => {
      if (m.failed) { queue.length = 0; worker.terminate(); return fail(new Error(m.failed)); }
      out--; done++;
      if (done / total >= told + 0.2) { told = Math.floor((done / total) * 5) / 5; say(`  ${Math.round(told * 100)}%`); }
      next();
    });
    // Several downloads wait at once while one tile is being read. A city's own files are a hundred times larger.
    for (let i = 0; i < (own ? 2 : 6); i++) next();
  })));
  if (grids.high) withHigh(grids.other, grids.high, n);
  mkdirSync(cacheDir, { recursive: true });
  for (const k of KINDS) writeFileSync(file(k), Buffer.from(grids[k].buffer));
  return { n, half, ...Object.fromEntries(KINDS.map((k) => [k, grids[k]])) };
}
