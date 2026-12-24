// Reads laser scan tiles and keeps, for every square meter, the highest or lowest point of each kind.
import { parentPort, workerData } from "node:worker_threads";
import { createLazPerf } from "laz-perf";
import { EARTH, METERS } from "./geo.mjs";

const { root, center: [lat0, lon0], half, n, grids, wasm } = workerData;
const kx = METERS * Math.cos((lat0 * Math.PI) / 180), L = await createLazPerf(wasm ? { wasmBinary: wasm } : {});
// Several workers write to the same grid, so each change is made in one step.
const keep = (grid, i, v, better) => { for (let was = Atomics.load(grid, i); better(v, was); ) { const now = Atomics.compareExchange(grid, i, was, v); if (now === was) return; was = now; } };
const higher = (v, was) => v > was, lower = (v, was) => was === EMPTY || v < was;
const EMPTY = -32768;
const KIND = { 1: "other", 2: "ground", 3: "plant", 4: "plant", 5: "plant", 6: "roof", 17: "bridge" };

async function bytesOf(key) {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(`${root}ept-data/${key}.laz`, { signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`The laser scan server answered ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) { if (tries > 3) throw e; await new Promise((r) => setTimeout(r, 1000 * (tries + 1))); }
  }
}

function read(file) {
  const at = L._malloc(file.length), zip = new L.LASZip();
  L.HEAPU8.set(file, at);
  zip.open(at, file.length);
  const head = new DataView(file.buffer, file.byteOffset), scale = [131, 139, 147].map((o) => head.getFloat64(o, true)), offset = [155, 163, 171].map((o) => head.getFloat64(o, true));
  const count = zip.getCount(), newer = zip.getPointFormat() >= 6, point = L._malloc(zip.getPointLength());
  for (let i = 0; i < count; i++) {
    zip.getPoint(point);
    const v = L.HEAP32 ? L.HEAP32.subarray(point >> 2, (point >> 2) + 3) : new Int32Array(L.HEAPU8.buffer, point, 3), flags = L.HEAPU8[point + (newer ? 16 : 15)];
    // Older files mark noise and withheld points with the top bits.
    if (!newer && flags & 128) continue;
    const kind = KIND[newer ? flags : flags & 31];
    if (!kind) continue;
    const x = v[0] * scale[0] + offset[0], y = v[1] * scale[1] + offset[1], z = v[2] * scale[2] + offset[2];
    const e = ((x / EARTH) * (180 / Math.PI) - lon0) * kx, u = (Math.atan(Math.sinh(y / EARTH)) * (180 / Math.PI) - lat0) * METERS;
    const c = Math.floor(e + half), r = Math.floor(half - u);
    if (c < 0 || r < 0 || c >= n || r >= n || z < -400 || z > 3000) continue;
    keep(grids[kind], r * n + c, Math.round(z * 10), kind === "ground" ? lower : higher);
  }
  zip.delete(); L._free(point); L._free(at);
}

parentPort.on("message", async (key) => {
  try { read(await bytesOf(key)); parentPort.postMessage({ done: key }); } catch (e) { parentPort.postMessage({ failed: `${key}: ${e.message}` }); }
});
