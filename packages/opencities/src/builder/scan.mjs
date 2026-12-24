// Public laser scans of the US (USGS 3D Elevation Program), as square meter grids of what stands where.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { EARTH, inside } from "./geo.mjs";
import { cacheDir, getJson } from "./net.mjs";

export const EMPTY = -32768;
const KINDS = ["ground", "roof", "plant", "bridge", "other"], STORE = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/";
const yearOf = (name) => Math.max(0, ...(name.match(/(?:19|20)\d\d/g) ?? []).map(Number), ...(name.match(/_[A-Z]?(\d\d)$/) ? [2000 + Number(name.slice(-2))] : []));

/** The newest public scan that covers a spot, or null. */
export async function newestScan([lat, lon]) {
  const all = await getJson("https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson");
  const holds = (g) => (g.type === "MultiPolygon" ? g.coordinates : [g.coordinates]).some(([outer]) => inside([lon, lat], outer));
  const found = all.features.filter((f) => holds(f.geometry)).map((f) => ({ name: f.properties.name, year: yearOf(f.properties.name) }));
  return found.sort((a, b) => b.year - a.year)[0] ?? null;
}

/** Heights in decimeters above the sea for every square meter, row by row from the northwest. `depth` 10 is a few points per square meter. */
export async function readScan(name, center, half, { depth = 10, say = () => {} } = {}) {
  const n = half * 2, key = createHash("sha256").update(JSON.stringify([name, center, half, depth, 1])).digest("hex").slice(0, 20), file = (k) => join(cacheDir, `scan-${key}-${k}.bin`);
  if (KINDS.every((k) => existsSync(file(k)))) return { n, half, ...Object.fromEntries(KINDS.map((k) => { const b = readFileSync(file(k)); return [k, new Int16Array(b.buffer, b.byteOffset, n * n)]; })) };
  const root = `${STORE}${name}/`, { bounds: box } = await getJson(`${root}ept.json`), size = box[3] - box[0];
  const stretch = 1 / Math.cos((center[0] * Math.PI) / 180), mx = ((center[1] * Math.PI) / 180) * EARTH, my = Math.asinh(Math.tan((center[0] * Math.PI) / 180)) * EARTH, k = half * stretch;
  const near = (key) => { const [d, x, y] = key.split("-").map(Number), w = size / 2 ** d, e = box[0] + x * w, u = box[1] + y * w; return d <= depth && e < mx + k && e + w > mx - k && u < my + k && u + w > my - k; };
  const tiles = new Set();
  for (let pages = ["0-0-0-0"]; pages.length; ) {
    const more = [];
    await Promise.all(pages.map(async (p) => { for (const [key, count] of Object.entries(await getJson(`${root}ept-hierarchy/${p}.json`))) if (near(key)) { if (count === -1) more.push(key); else if (count > 0) tiles.add(key); } }));
    pages = more.filter((p) => !tiles.has(p));
  }
  const grids = Object.fromEntries(KINDS.map((k) => [k, new Int16Array(new SharedArrayBuffer(n * n * 2)).fill(EMPTY)]));
  const queue = [...tiles], total = queue.length, crew = Math.max(2, Math.min(8, availableParallelism() - 3));
  say(`Reading ${total} tiles of the laser scan ${name}...`);
  let done = 0, told = 0;
  await Promise.all(Array.from({ length: crew }, () => new Promise((finish, fail) => {
    const worker = new Worker(new URL("./scan-worker.mjs", import.meta.url), { workerData: { root, center, half, n, grids } });
    let out = 0;
    const next = () => { const key = queue.pop(); if (key) { out++; worker.postMessage(key); } else if (!out) worker.terminate().then(() => finish()); };
    worker.on("error", fail);
    worker.on("message", (m) => {
      if (m.failed) { queue.length = 0; worker.terminate(); return fail(new Error(m.failed)); }
      out--; done++;
      if (done / total >= told + 0.2) { told = Math.floor((done / total) * 5) / 5; say(`  ${Math.round(told * 100)}%`); }
      next();
    });
    // Several downloads wait at once while one tile is being read.
    for (let i = 0; i < 6; i++) next();
  })));
  mkdirSync(cacheDir, { recursive: true });
  for (const k of KINDS) writeFileSync(file(k), Buffer.from(grids[k].buffer));
  return { n, half, ...grids };
}
