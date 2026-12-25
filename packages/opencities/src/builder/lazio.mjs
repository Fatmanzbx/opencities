// Buildings and trees from the topographic database (DBGT, 1:5,000, 2014) of Italy's Lazio region, under CC BY 4.0.
// Each building is cut into volumes with a flat top. A volume says how high its gutter is above the ground, and above the sea.
import { fromMercator, inside, middle } from "./geo.mjs";
import { getBytes } from "./net.mjs";
import { doubtful, filesIn } from "./poland.mjs";

export const DBGT = { name: "Regione Lazio, Database Geotopografico 1:5.000 (2014), edited by OpenCities", license: "CC BY 4.0", url: "https://dati.lazio.it/en/dataset/2014-carta-tecnica-regionale-numerica-scala-1-5-000-provincia-di-roma" };
const FILES = "https://geoportale.regione.lazio.it/cartografia/api";
/** Anyone may read the region's files, but its server first hands out a pass, without asking for a name. */
const pass = async () => ({ "X-Auth": (await (await fetch(`${FILES}/login`, { method: "POST", signal: AbortSignal.timeout(60_000) })).text()).trim() });

/** The region's grid (UTM zone 33, ETRS89), in meters east and north, as [longitude, latitude]. */
export const fromUtm33 = (east, north) => fromMercator(east - 500000, north, 15, 0.9996);

/** The rows of a dBase table, as a function that gives one field of one row. */
export function readTable(b) {
  const from = b.readUInt16LE(8), long = b.readUInt16LE(10), fields = {};
  for (let at = 32, off = 1; b[at] !== 13; at += 32) { fields[b.toString("latin1", at, at + 11).split("\0")[0]] = [off, b[at + 16]]; off += b[at + 16]; }
  return (row, name) => { const [off, n] = fields[name], at = from + row * long + off; return b.toString("latin1", at, at + n).trim(); };
}

/** The shapes in a shapefile, each as its number and its rings of [x, y]. A point is one ring with one corner. `near` says from a first corner whether a shape is worth reading. */
export function* readShapes(b, near = () => true) {
  for (let at = 100, row = 0; at < b.length; row++) {
    const q = at + 8, kind = b.readInt32LE(q) % 10, xy = (i) => [b.readDoubleLE(i), b.readDoubleLE(i + 8)];
    at = q + b.readInt32BE(at + 4) * 2;
    if (kind === 1) { const p = xy(q + 4); if (near(p)) yield [row, [[p]]]; continue; }
    if (kind !== 5 && kind !== 3) continue;
    if (!near(xy(q + 4))) continue;
    const parts = b.readInt32LE(q + 36), points = b.readInt32LE(q + 40), first = q + 44 + parts * 4, starts = Array.from({ length: parts }, (_, i) => b.readInt32LE(q + 44 + i * 4));
    yield [row, starts.map((s, i) => Array.from({ length: (starts[i + 1] ?? points) - s }, (_, j) => xy(first + (s + j) * 16)))];
  }
}

const sheets = new Map();
/** One sheet of the region's map, such as 374 for the middle of Rome. Unpacked it is over two gigabytes, so only the files asked for are opened. */
async function sheet(number, say) {
  if (!sheets.has(number)) {
    say(`Reading buildings and trees from the Lazio region's own map, sheet ${number}...`);
    sheets.set(number, getBytes(`${FILES}/raw/2014_DBGT_5K_SHP/strati-informativi/Roma/DBT_Lazio_RM${number}.zip`, { headers: pass, timeout: 1_800_000 }).then(filesIn));
  }
  const files = await sheets.get(number);
  return (name) => { const f = files.find((q) => q.name.endsWith(`/${name}`)); if (!f) throw new Error(`Sheet ${number} has no ${name}`); return f.read(); };
}
/** Whether a corner in the region's grid lies in a box of [south, west, north, east], or up to `more` degrees outside it. */
const within = ([s, w, n, e], more = 0) => (p) => { const [lon, lat] = fromUtm33(...p); return lat > s - more && lat < n + more && lon > w - more && lon < e + more; };

/** Every volume of a building in a box: its height, its outline and courtyards, the number of its building, and how high the ground under it is above the sea. */
export async function lazioVolumes(numbers, box, say = () => {}) {
  const out = [];
  for (const number of numbers) {
    const open = await sheet(number, say), field = readTable(open("UN_VOL.dbf"));
    for (const [row, rings] of readShapes(open("UN_VOL.shp"), within(box, 0.003))) {
      const m = Number(field(row, "UN_VOL_AV")), top = Number(field(row, "UN_VOL_QE"));
      if (!(m >= 2 && m <= 200)) continue;
      const [ring, ...holes] = rings.map((r) => r.slice(0, -1).map((p) => fromUtm33(...p)));
      if (ring.length > 2) out.push({ m: Math.round(m * 10) / 10, ring, holes: holes.filter((h) => h.length > 2), home: Number(field(row, "CEDIUV").split("_")[1]) || 0, ground: top - m });
    }
  }
  return out;
}

/** Trees on the region's map. It gives no heights, so each gets a usual one for a city street or park. */
export async function lazioTrees(numbers, box) {
  const out = [];
  for (const number of numbers) for (const [, [[p]]] of readShapes((await sheet(number, () => {}))("ALBERO.shp"), within(box))) { const [lon, lat] = fromUtm33(...p); out.push({ lon, lat, tall: 10 }); }
  return out;
}

/** The ground from the region's spot heights, as a function of latitude and longitude. `spots` are [longitude, latitude, height]. Undefined where none is within about 600 m. */
export function groundOf(spots) {
  const CELL = 0.0005, FAR = 11, KY = 111320, KX = KY * Math.cos((spots[0][1] * Math.PI) / 180), grid = new Map(), key = (i, j) => i * 1e6 + j;
  for (const q of spots) { const k = key(Math.floor(q[1] / CELL), Math.floor(q[0] / CELL)); (grid.get(k) ?? grid.set(k, []).get(k)).push(q); }
  return (lat, lon) => {
    const i = Math.floor(lat / CELL), j = Math.floor(lon / CELL), near = [];
    for (let r = 0, more = 1; r <= FAR && more >= 0; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r) for (const q of grid.get(key(i + a, j + b)) ?? []) near.push([Math.hypot((q[1] - lat) * KY, (q[0] - lon) * KX), q[2]]);
      // One ring more than the first with enough spots, because a spot in the next square can be closer.
      if (near.length >= 8) more--;
    }
    if (!near.length) return undefined;
    let sum = 0, all = 0;
    for (const [d, z] of near.sort((a, b) => a[0] - b[0]).slice(0, 12)) { const w = 1 / (d * d + 60); sum += z * w; all += w; }
    return sum / all;
  };
}
/** Where a spot height was measured: open ground, a road, or the foot of a building. The others are roofs (0302), bridges (02) and water (03). */
const ON_GROUND = new Set(["01", "0101", "0301"]);
/** The bare ground of a box. The world's heights hold the rooftops of Rome's dense center, which put its streets up to 19 m too high. */
export async function lazioGround(numbers, box, say = () => {}) {
  const spots = [];
  for (const number of numbers) {
    const open = await sheet(number, say), field = readTable(open("PT_QUO.dbf"));
    for (const [row, [[p]]] of readShapes(open("PT_QUO.shp"), within(box, 0.006))) { const z = Number(field(row, "PT_QUO_Q")); if (ON_GROUND.has(field(row, "PT_QUO_SED")) && z > -5 && z < 400) spots.push([...fromUtm33(...p), z]); }
  }
  return spots.length ? groundOf(spots) : null;
}

const KY = 111320, isChurch = (tags) => /^(church|chapel|basilica|cathedral)$/.test(tags?.building ?? "") || tags?.amenity === "place_of_worship";
/** How big an outline is in square meters, how round it is (a circle is 1 and a square 0.79), how much of the box along its longest side it fills, and how wide and long that box is. */
export function formOf(ring) {
  const kx = KY * Math.cos((ring[0][1] * Math.PI) / 180), p = ring.map(([lon, lat]) => [(lon - ring[0][0]) * kx, (lat - ring[0][1]) * KY]), next = (i) => p[(i + 1) % p.length];
  let twice = 0, around = 0, longest = 0, along = [1, 0];
  p.forEach((a, i) => { const b = next(i), l = Math.hypot(b[0] - a[0], b[1] - a[1]); twice += a[0] * b[1] - b[0] * a[1]; around += l; if (l > longest) [longest, along] = [l, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]]; });
  const reach = ([x, y]) => { const at = p.map((q) => q[0] * x + q[1] * y); return Math.max(...at) - Math.min(...at); }, long = reach(along), wide = reach([-along[1], along[0]]), size = Math.abs(twice) / 2;
  return { size, round: (4 * Math.PI * size) / around ** 2, full: size / (long * wide || 1), wide: Math.min(long, wide), long: Math.max(long, wide) };
}
/** The roof of one volume of a church. A round one that stands above the rest is a dome, and its height is the dome's top. The others stop at the gutter, so a long one gets a typical tiled gable on top. */
function churchRoof(q, list) {
  const { size, round, full, wide, long } = formOf(q.ring), lower = list.filter((o) => o.m < q.m - 4);
  // Buttresses and columns make a drum's outline longer, so one that fills its box like a circle counts too.
  const drum = round > 0.87 || (q.ring.length >= 12 && long < wide * 1.2 && full > 0.62 && full < 0.86);
  if (drum && size > 40 && size < 1200 && lower.length) return { height: String(q.m), "roof:shape": "dome", "roof:height": String(Math.round(Math.min(wide * 0.45, (q.m - Math.max(...lower.map((o) => o.m))) * 0.7) * 10) / 10), "roof:colour": "#8f9aa0" };
  if (size < 60 || q.holes.length || full < 0.8) return { height: String(q.m), "roof:material": "roof_tiles" };
  const rise = Math.round(Math.min(5, wide * 0.2) * 10) / 10;
  return { height: String(Math.round((q.m + rise) * 10) / 10), "roof:shape": "gabled", "roof:height": String(rise), "roof:material": "roof_tiles", typical: true };
}
/** The volumes of a building with more than one height, written like sections on the map: a church with its dome, the towers of a front, or the tiers of a castle. Other buildings need to be tall. `drawn` holds the sections the map already has, and a church with heights for some keeps them. */
export function tiers(volumes, buildings = [], drawn = [], tall = 40, step = 10, most = 60) {
  const homes = new Map(), out = [], line = (r) => [...r, r[0]].map(([lon, lat]) => ({ lon, lat })), corners = (e) => (e.geometry ?? e.members?.filter((m) => m.role === "outer").sort((p, q) => (q.geometry?.length ?? 0) - (p.geometry?.length ?? 0))[0]?.geometry ?? []).filter(Boolean).map((p) => [p.lon, p.lat]);
  const add = (list, tagsOf) => { for (const q of list) { const { typical, ...tags } = tagsOf(q); out.push({ type: "relation", id: 9e12 + out.length, typical, tags: { "building:part": "yes", ...tags }, members: [{ type: "way", role: "outer", geometry: line(q.ring) }, ...q.holes.map((h) => ({ type: "way", role: "inner", geometry: line(h) }))] }); } };
  const uneven = (list, by) => { const all = list.map((q) => q.m); return list.length > 1 && list.length <= most && Math.max(...all) - Math.min(...all) >= by; };
  // The region numbers a dome and its nave as two buildings, so a church is put together from its outline on the map.
  const spots = volumes.map((q) => [q, middle(q.ring)]), done = new Set(), shown = drawn.filter((e) => parseFloat(e.tags?.height) > 0 || parseFloat(e.tags?.["building:levels"]) > 0).map(corners).filter((r) => r.length > 2).map(middle);
  for (const b of buildings) {
    const ring = isChurch(b.tags) ? corners(b) : [];
    if (ring.length < 4) continue;
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], here = (p) => p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3] && inside(p, ring);
    if (shown.some(here)) continue;
    const list = spots.filter(([q, p]) => !done.has(q) && here(p)).map(([q]) => q);
    if (!uneven(list, 4) || list.reduce((n, q) => n + formOf(q.ring).size, 0) < formOf(ring).size * 0.7) continue;
    list.forEach((q) => done.add(q));
    add(list, (q) => churchRoof(q, list));
  }
  for (const q of volumes) if (q.home && !done.has(q)) (homes.get(q.home) ?? homes.set(q.home, []).get(q.home)).push(q);
  for (const list of homes.values()) if (uneven(list, step) && Math.max(...list.map((q) => q.m)) >= tall) add(list, (q) => ({ height: String(q.m) }));
  return out;
}

/** Rome inside the Aurelian Walls, with Trastevere, Borgo and Prati's edge, as [longitude, latitude]. Drawn roughly by hand along the walls. */
const OLD_TOWN = [[12.4570, 41.9068], [12.4665, 41.9070], [12.4705, 41.9110], [12.4760, 41.9118], [12.4850, 41.9100], [12.4935, 41.9090], [12.5020, 41.9095], [12.5075, 41.9040], [12.5130, 41.8985], [12.5140, 41.8915], [12.5090, 41.8850], [12.5010, 41.8790], [12.4990, 41.8735], [12.4890, 41.8735], [12.4800, 41.8755], [12.4745, 41.8790], [12.4700, 41.8840], [12.4620, 41.8880], [12.4600, 41.8960], [12.4555, 41.8990]];
/** What the region's height means for the roof. It stops at the gutter, so a typical roof goes on top: clay tiles in the old town and on churches, and a terrace elsewhere, as on most of Rome's newer apartment houses. The region doesn't record roofs. */
export function roofOver(tags, line, m) {
  const church = isChurch(tags);
  return { eaves: m, roof: church || inside(middle(line), OLD_TOWN) ? "tile" : "flat", wall: null, year: null, ...(church && { church }) };
}

/** Whether the map's height of an ordinary building can't be right. Around Via Tiburtina, homes of 5 floors are 37 m on the map, and homes of 9 floors 58 m. */
export const tooTall = (tags, said, m) => !tags.name && /^(apartments|residential|house|retail|yes)$/.test(tags.building) && said > m * 1.5 && said - m > 8;

/** Palaces have far taller floors than homes, so their floors never count against the region's height. The map is from 2014. */
export const newer = (tags, m) => tags?.building !== "palace" && doubtful(tags, m, 2014);
