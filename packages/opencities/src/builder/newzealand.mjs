// New Zealand's open surveys, which Toitū Te Whenua Land Information New Zealand (LINZ) keeps as public files (CC BY 4.0): laser scans, aerial photos and satellite photos.
import * as Lerc from "lerc";
import sharp from "sharp";
import { inside, METERS } from "./geo.mjs";
import { getBytes } from "./net.mjs";

const HEIGHTS = "https://nz-elevation.s3-ap-southeast-2.amazonaws.com", IMAGES = "https://nz-imagery.s3-ap-southeast-2.amazonaws.com";
/** Each survey is cut into files by the national map sheets. `scale` is how finely, and `cell` the size of its smallest pixel in meters. */
const SURVEYS = {
  ground: { from: `${HEIGHTS}/southland/southland_2020-2023/dem_1m/2193`, scale: 10000, cell: 1 },
  surface: { from: `${HEIGHTS}/southland/southland_2020-2023/dsm_1m/2193`, scale: 10000, cell: 1 },
  country: { from: `${HEIGHTS}/new-zealand/new-zealand-contour/dem_8m/2193`, cell: 8 },
  photo: { from: `${IMAGES}/southland/southland_2005-2011_0.75m/rgb/2193`, scale: 10000, cell: 0.75 },
  satellite: { from: `${IMAGES}/new-zealand/new-zealand_2024-2025_10m/rgb/2193`, cell: 10 },
};
/** Where Southland's surveys were checked: around Milford Sound, [south, west, north, east]. */
export const MILFORD = [-44.8, 167.7, -44.5, 168.1];
export const SCAN = { name: "Environment Southland and Toitū Te Whenua LINZ, Southland LiDAR 1 m (2020-2024)", license: "CC BY 4.0", url: "https://github.com/linz/elevation", used: "Ground heights around Milford village, heights of buildings, and where trees stand there" };
export const COUNTRY = { name: "Toitū Te Whenua LINZ, New Zealand 8 m Digital Elevation Model", license: "CC BY 4.0", url: "https://github.com/linz/elevation", used: "Ground heights" };
export const PHOTO = { name: "The Southland Consortium and Toitū Te Whenua LINZ, Southland 0.75 m Rural Aerial Photos (2005-2011), with deep shade colored from the LINZ 10 m Satellite Imagery (2024-2025)", license: "CC BY 4.0", url: "https://github.com/linz/imagery" };

/** From latitude and longitude to meters east and north on New Zealand's own grid, NZTM2000. */
export function nztm(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), k = 0.9996, r = Math.PI / 180, p = lat * r, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p) ** 2;
  const n = a / Math.sqrt(1 - e2 * s * s), rho = (a * (1 - e2)) / (1 - e2 * s * s) ** 1.5, q = n / rho, w = (lon - 173) * r * c;
  const m = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p - (3 / 8) * (e2 + e2 ** 2 / 4 + (15 * e2 ** 3) / 128) * Math.sin(2 * p) + (15 / 256) * (e2 ** 2 + (3 * e2 ** 3) / 4) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p));
  const east = n * k * w * (1 + (w ** 2 / 6) * (q - t) + (w ** 4 / 120) * (4 * q ** 3 * (1 - 6 * t) + q ** 2 * (1 + 8 * t) - 2 * q * t + t * t));
  const north = k * (m + n * Math.tan(p) * (w ** 2 / 2 + (w ** 4 / 24) * (4 * q * q + q - t) + (w ** 6 / 720) * (8 * q ** 4 * (11 - 24 * t) - 28 * q ** 3 * (1 - 6 * t) + q * q * (1 - 32 * t) - 2 * q * t + t * t)));
  return [1600000 + east, 10000000 + north];
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ", two = (n) => String(n).padStart(2, "0");
/** The name of the file that holds a spot. Sheets are 24 by 36 km, and are divided evenly for finer scales. */
export function sheetAt(east, north, scale) {
  const col = Math.floor((east - 988000) / 24000), row = Math.floor((6234000 - north) / 36000), n = LETTERS.indexOf("S") + row, sheet = `${LETTERS[Math.floor(n / 24)]}${LETTERS[n % 24]}${two(col)}`;
  if (!scale) return sheet;
  const parts = 50000 / scale, x = east - 988000 - col * 24000, y = 6234000 - row * 36000 - north;
  return `${sheet}_${scale}_${two(Math.floor((y * parts) / 36000) + 1)}${two(Math.floor((x * parts) / 24000) + 1)}`;
}

/** Reads the sizes a picture is stored in, largest first, from the start of a cloud optimized TIFF. `more` fetches a list that lies further on. */
export async function levelsOf(b, more) {
  if (b.toString("latin1", 0, 2) !== "II" || b.readUInt16LE(2) !== 42) throw new Error("A survey file came back in another form.");
  const WIDE = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }, out = [];
  for (let at = b.readUInt32LE(4); at; ) {
    const tags = {}, n = b.readUInt16LE(at);
    for (let i = 0; i < n; i++) { const p = at + 2 + i * 12, kind = b.readUInt16LE(p + 2), count = b.readUInt32LE(p + 4); tags[b.readUInt16LE(p)] = { kind, count, at: count * (WIDE[kind] ?? 1) <= 4 ? p + 8 : b.readUInt32LE(p + 8) }; }
    const values = async (tag) => { const t = tags[tag]; if (!t) return []; const w = WIDE[t.kind], long = w * t.count, d = t.at + long <= b.length ? b.subarray(t.at, t.at + long) : await more(t.at, long); return Array.from({ length: t.count }, (_, i) => (w === 1 ? d[i] : w === 2 ? d.readUInt16LE(i * 2) : w === 4 ? d.readUInt32LE(i * 4) : d.readDoubleLE(i * 8))); };
    const [[width], [height], [packing], [tile]] = await Promise.all([256, 257, 259, 322].map(values));
    out.push({ width, height, packing, tile, starts: await values(324), sizes: await values(325), scale: await values(33550), tie: await values(33922) });
    at = b.readUInt32LE(at + 2 + n * 12);
  }
  const [{ scale: [cell], tie, width }] = out;
  return out.map((l) => ({ ...l, cell: (cell * width) / l.width, west: tie[3], north: tie[4] }));
}

let lerc = null;
/** Opens one tile. Heights become one number for each pixel, and photos four. What was never surveyed is NaN, or see-through. */
async function unpackTile(b, packing) {
  if (packing === 50001) return sharp(b).ensureAlpha().raw().toBuffer();
  if (packing !== 34887) throw new Error(`A survey file is packed in a way that can't be read here (${packing}).`);
  const L = Lerc.default ?? Lerc;
  await (lerc ??= L.load());
  const { pixels: [up], mask } = L.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  return Float32Array.from(up, (v, i) => ((mask && !mask[i]) || v < -100 || v > 4000 ? NaN : v));
}

/** Everything of a survey inside a box of [south, west, north, east], at pixels of about `cell` meters. Answers with a pixel's values at a spot on the grid, or null where there is none. */
export async function openSurvey(name, [s, w, n, e], cell) {
  const { from, scale, cell: finest } = SURVEYS[name], corners = [[s, w], [s, e], [n, w], [n, e], [s, (w + e) / 2], [n, (w + e) / 2]].map(([a, b]) => nztm(a, b)), PAD = cell * 2 + 1;
  const [x0, x1] = [Math.min(...corners.map((c) => c[0])) - PAD, Math.max(...corners.map((c) => c[0])) + PAD], [y0, y1] = [Math.min(...corners.map((c) => c[1])) - PAD, Math.max(...corners.map((c) => c[1])) + PAD];
  const parts = scale ? 50000 / scale : 1, wide = 24000 / parts, tall = 36000 / parts, bands = finest && /photo|satellite/.test(name) ? 4 : 1, files = new Map(), jobs = [];
  for (let x = Math.floor((x0 - 988000) / wide); 988000 + x * wide < x1; x++) for (let y = Math.floor((6234000 - y1) / tall); 6234000 - y * tall > y0; y++) {
    const sheet = sheetAt(988000 + (x + 0.5) * wide, 6234000 - (y + 0.5) * tall, scale), url = `${from}/${sheet}.tiff`;
    jobs.push(async () => {
      const piece = (at, long) => getBytes(url, { range: [at, long], timeout: 60_000 }), head = await piece(0, 65536).catch((err) => { if (/answered 404/.test(err.message)) return null; throw err; });
      if (!head) return;
      const levels = await levelsOf(head, piece), l = levels.filter((v) => v.cell <= cell * 1.01).at(-1) ?? levels[0], row = Math.ceil(l.width / l.tile), size = l.cell * l.tile, tiles = new Map();
      files.set(`${x},${y}`, { ...l, row, tiles });
      for (let i = 0; i < l.starts.length; i++) {
        const a = l.west + (i % row) * size, b = l.north - Math.floor(i / row) * size;
        if (l.sizes[i] && a < x1 && a + size > x0 && b > y0 && b - size < y1) jobs.push(async () => { tiles.set(i, await unpackTile(await piece(l.starts[i], l.sizes[i]), l.packing)); });
      }
    });
  }
  // Six at a time, to be polite. A file adds its own tiles to the list.
  let busy = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length || busy) { const job = jobs.pop(); if (!job) { await new Promise((r) => setTimeout(r, 20)); continue; } busy++; try { await job(); } finally { busy--; } } }));
  const pixel = (east, north, out) => {
    const f = files.get(`${Math.floor((east - 988000) / wide)},${Math.floor((6234000 - north) / tall)}`);
    if (!f) return false;
    const c = Math.min(f.width - 1, Math.floor((east - f.west) / f.cell)), r = Math.min(f.height - 1, Math.floor((f.north - north) / f.cell)), t = f.tiles.get(Math.floor(r / f.tile) * f.row + Math.floor(c / f.tile));
    if (!t) return false;
    const at = ((r % f.tile) * f.tile + (c % f.tile)) * bands;
    if (bands === 1) { if (Number.isNaN(t[at])) return false; out[0] = t[at]; return true; }
    if (t[at + 3] < 128) return false;
    out[0] = t[at]; out[1] = t[at + 1]; out[2] = t[at + 2];
    return true;
  };
  const step = files.values().next().value?.cell ?? cell, near = [0, 0, 0];
  return (east, north) => {
    // Between the four pixels around the spot, as far as they are known.
    const u = east / step - 0.5, v = north / step - 0.5, i = Math.floor(u), j = Math.floor(v), sum = [0, 0, 0];
    let all = 0;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const k = (a ? u - i : 1 - u + i) * (b ? v - j : 1 - v + j);
      if (k > 0 && pixel((i + a + 0.5) * step, (j + b + 0.5) * step, near)) { all += k; for (let m = 0; m < 3; m++) sum[m] += near[m] * k; }
    }
    return all > 0.3 ? sum.map((q) => q / all) : null;
  };
}

/** How much a survey counts at a spot: fully inside it, and less over the last hundred meters before its edge, so no step shows there. `known` says whether it has a height at a spot. */
export function trust(known, east, north, near = 100) {
  let n = 0;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (known(east + (i * near) / 3, north + (j * near) / 3)) n++;
  return Math.min(1, Math.max(0, (n / 49 - 0.5) * 2));
}

/** The bare ground: the laser scan where there is one, blended into the country's own 8 m heights where it ends. The usual world heights put false spikes of up to 43 m along these shores. */
export async function milfordGround(box, say = () => {}) {
  say("Reading bare ground from New Zealand's laser scan...");
  const [at, country] = await Promise.all([openSurvey("ground", box, 8), openSurvey("country", box, 8)]), seen = new Map();
  const known = (e, n) => { const k = `${Math.round(e / 16)},${Math.round(n / 16)}`; if (!seen.has(k)) seen.set(k, Boolean(at(Math.round(e / 16) * 16, Math.round(n / 16) * 16))); return seen.get(k); };
  return (lat, lon) => {
    // The country's heights leave out the sea.
    const [e, n] = nztm(lat, lon), z = at(e, n), usual = Math.max(0, country(e, n)?.[0] ?? 0);
    if (!z) return usual;
    // The scan leaves out the sea, which is no reason to doubt it on the shore.
    const k = usual < 15 && z[0] < 15 ? 1 : trust(known, e, n);
    // Never below the sea: the lowest height becomes the map's zero, and would lift every shore above the water.
    return Math.max(0, z[0] * k + usual * (1 - k));
  };
}

/** A building's height: how far most of its roof stands above the ground. Null where the scan has too little of it. The edges are left out, where a point may belong to a wall or a tree. */
export function roofOf(ring, above) {
  const [x0, y0, x1, y1] = ring.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]), found = [];
  let all = 0;
  for (let x = x0 + 0.5; x < x1; x++) for (let y = y0 + 0.5; y < y1; y++) {
    if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => inside([x + a, y + b], ring))) continue;
    all++;
    const m = above(x, y);
    if (m !== null) found.push(m);
  }
  if (found.length < 6 || found.length < all / 2) return null;
  const m = found.sort((a, b) => a - b)[Math.floor(found.length * 0.8)];
  return m >= 2 && m < 40 ? Math.round(m * 10) / 10 : null;
}

/** Heights for buildings that the map has none for. Returns how many. */
export async function milfordRoofs(buildings, box) {
  const [ground, surface] = await Promise.all(["ground", "surface"].map((k) => openSurvey(k, box, 1)));
  let added = 0;
  for (const b of buildings) {
    const line = b.geometry ?? b.members?.find((m) => m.role === "outer")?.geometry;
    if (!line || b.tags?.height) continue;
    const m = roofOf(line.filter(Boolean).slice(0, -1).map((q) => nztm(q.lat, q.lon)), (e, n) => { const z = ground(e, n), top = surface(e, n); return z && top ? top[0] - z[0] : null; });
    if (m) { b.tags.height = m.toFixed(1); added++; }
  }
  return added;
}

/** Holds back snow and sunlit rock, which would burn out in the scene's own sunlight. */
const soften = (c) => { const l = (c[0] + c[1] + c[2]) / 3, over = Math.max(0, l - 105); return over ? c.map((v) => (v + (l - v) * Math.min(0.45, over / 120)) * ((105 + over * 0.55) / l)) : c; };
/** The satellite's greens are stronger than any leaf's. */
const calm = (c) => { const l = (c[0] + c[1] + c[2]) / 3, k = c[1] > Math.max(c[0], c[2]) ? 0.45 : 0.15; return c.map((v) => v + (l - v) * k); };
/** Rainforest in soft daylight, as a tint. */
const FOREST = [0.95, 1.1, 0.78];

/** A photo's color, with the light evened out. Deep shade takes its color from the satellite, which saw those slopes in better light, and keeps the photo's own detail. */
export function lightUp([r, g, b], sky) {
  const l = (r + g + b) / 3, dark = Math.min(1, Math.max(0, (92 - l) / 50));
  if (!dark) return soften([r, g, b]);
  let shade = FOREST;
  if (sky) { const m = (sky[0] + sky[1] + sky[2]) / 3 + 6; shade = sky.map((v) => 0.52 + (0.48 * (v + 6)) / m); if (shade[2] > shade[1]) shade = [0.94, 1.03, 0.95]; else shade = shade.map((v, i) => (v + FOREST[i]) / 2); }
  const to = 50 + l * 0.6;
  return [r, g, b].map((v, i) => v * (1 - dark) + to * shade[i] * dark);
}

const SEA = [58, 82, 88];
/** One square photo between two corners, [west, south, east, north]. Anything wider than 25 km comes from the satellite. */
export async function milfordPhoto([w, s, e, n], size) {
  const tall = (n - s) * METERS, cell = tall / size, far = tall > 25000, box = [s, w, n, e], [photo, sky] = await Promise.all([far ? null : openSurvey("photo", box, cell), openSurvey("satellite", box, Math.max(10, cell))]), out = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [a, b] = nztm(n - ((y + 0.5) / size) * (n - s), w + ((x + 0.5) / size) * (e - w)), own = photo?.(a, b), up = sky(a, b);
    out.set((own ? lightUp(own, up) : up ? lightUp(calm(up), up) : SEA).map((v) => Math.min(255, Math.round(v))), (y * size + x) * 3);
  }
  return sharp(out, { raw: { width: size, height: size, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer();
}

/** Whether a color is a leaf's, not rock's, snow's or water's. */
export const leafy = ([r, g, b]) => g > r * 1.04 && g > b * 1.04 && r + g + b < 400;

/** Whether a spot, in half meters from the center, is under a tree: from the laser scan where there is one, and by its green color elsewhere. */
export async function milfordTrees([lat0, lon0], half) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), box = [lat0 - half / METERS, lon0 - half / kx, lat0 + half / METERS, lon0 + half / kx];
  const [ground, surface, sky] = await Promise.all([openSurvey("ground", box, 4), openSurvey("surface", box, 4), openSurvey("satellite", box, 10)]);
  return ([x, y]) => {
    const [e, n] = nztm(lat0 + y / 2 / METERS, lon0 + x / 2 / kx), z = ground(e, n), top = z && surface(e, n);
    if (top) return top[0] - z[0] > 3;
    const c = sky(e, n);
    return Boolean(c && leafy(c));
  };
}
