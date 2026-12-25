// Buildings measured from the air by Bavaria's survey office (LDBV), shared under CC BY 4.0.
// One file covers a square of 2 by 2 km. Each building has the shape of its roof, and its height up to the highest point of it.
import { boxOf, fromMercator, inside, METERS, middle } from "./geo.mjs";
import { getBytes } from "./net.mjs";

/** The survey office's grid is UTM zone 32 (EPSG:25832), in meters east and north, as [longitude, latitude]. */
const fromGrid = (east, north) => fromMercator(east - 500000, north, 9, 0.9996);
const SIDE = 2;

/** The names of the files that cover a box of [south, west, north, east]: the southwest corner of each, in even kilometers east and north. */
export function filesFor([s, w, n, e]) {
  const out = [];
  // Zone 32 covers Bavaria from about 500 to 860 km east and 5234 to 5604 km north.
  for (let x = 500; x < 860; x += SIDE) for (let y = 5234; y < 5604; y += SIDE) {
    const b = boxOf([[x, y], [x + SIDE, y], [x + SIDE, y + SIDE], [x, y + SIDE]].map(([a, c]) => fromGrid(a * 1000, c * 1000)));
    if (b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s) out.push(`${x}_${y}`);
  }
  return out;
}

/** The survey's roof types, as the map names them. Flat roofs and rare ones need no name. */
const ROOF = { 2100: "skillion", 3100: "gabled", 3200: "hipped", 3300: "half-hipped", 3400: "mansard", 3500: "pyramidal", 3600: "cone" };
const corners = (list) => { const n = list.trim().split(/\s+/).map(Number), out = []; for (let i = 0; i + 5 < n.length; i += 3) out.push(n.slice(i, i + 3)); return out; };

/** How a roof is described on the map, from its planes: its shape, how much of the height it takes, and which way it runs or faces. `floor` and `planes` hold corners as [east, north, height], in meters. */
export function roofOf(type, floor, planes) {
  const shape = ROOF[type], top = Math.max(...planes.flat().map((c) => c[2])), size = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + (x - r[0][0]) * (b - r[0][1]) - (a - r[0][0]) * (y - r[0][1]); }, 0));
  // The largest plane that reaches the top belongs to the main roof, not to a porch or a dormer.
  const main = planes.filter((r) => r.some((c) => c[2] > top - 0.3)).sort((a, b) => size(b) - size(a))[0];
  if (!shape || !main) return {};
  const low = Math.min(...main.map((c) => c[2])), tags = { "roof:shape": shape, "roof:height": (top - low).toFixed(1) };
  if (top - low < 0.6) return {};
  if (shape === "skillion") {
    const mid = (r) => [0, 1].map((k) => r.reduce((s, c) => s + c[k], 0) / r.length), a = mid(main.filter((c) => c[2] > top - 0.3)), b = mid(main.filter((c) => c[2] < low + 0.3));
    tags["roof:direction"] = String(Math.round((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360);
  } else if (shape === "gabled" || shape === "half-hipped") {
    const high = planes.flat().filter((c) => c[2] > top - 0.3);
    let ridge = [0, 0, 0];
    for (const a of high) for (const b of high) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > ridge[2]) ridge = [b[0] - a[0], b[1] - a[1], d]; }
    if (ridge[2] > 1) {
      // The house measured along its ridge and across it.
      const [u, v] = [ridge[0] / ridge[2], ridge[1] / ridge[2]], wide = (f) => { const all = floor.map(f); return Math.max(...all) - Math.min(...all); };
      if (wide(([x, y]) => x * u + y * v) < wide(([x, y]) => y * u - x * v) * 0.95) tags["roof:orientation"] = "across";
    }
  }
  return tags;
}

/** Typical clay tiles of the region, new and weathered. The survey doesn't record colors, so these are a guess, picked by the roof's place in the list. */
const TILES = ["#a0523c", "#8a4836", "#b0634a", "#96503c", "#7a4a3c", "#6b5a52"];
const painted = (roof, i) => (roof["roof:shape"] ? { ...roof, "roof:colour": TILES[(i * 7919) % TILES.length] } : roof);

/** Moves the corners that lie a little outside an outline onto it, because the survey and the map never agree to the last meter. */
function fitted(ring, line) {
  const kx = METERS * Math.cos((line[0][1] * Math.PI) / 180), at = ([x, y]) => [(x - line[0][0]) * kx, (y - line[0][1]) * METERS], walls = line.map(at);
  const c = at(middle(line));
  return ring.map((q) => {
    if (inside(q, line)) return q;
    const p = at(q);
    let best = null, near = 4;
    walls.forEach((a, i) => {
      const b = walls[(i + 1) % walls.length], d = [b[0] - a[0], b[1] - a[1]], long = d[0] ** 2 + d[1] ** 2;
      const t = long ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / long)) : 0, on = [a[0] + d[0] * t, a[1] + d[1] * t], far = Math.hypot(on[0] - p[0], on[1] - p[1]);
      if (far < near) [near, best] = [far, on];
    });
    if (!best) return q;
    // A hand's width inside, so the scene counts it as part of the building.
    const away = Math.hypot(c[0] - best[0], c[1] - best[1]) || 1;
    return [best[0] + ((c[0] - best[0]) / away) * 0.15, best[1] + ((c[1] - best[1]) / away) * 0.15].map((v, k) => line[0][k] + v / (k ? METERS : kx));
  });
}

/** Whether the scene will count a section as part of a building: most of its corners are inside. */
const standsIn = (ring, line) => { const c = middle(ring); return ring.filter(([x, y]) => inside([x + (c[0] - x) * 0.06, y + (c[1] - y) * 0.06], line)).length >= ring.length * 0.62; };

/** Gives the map's buildings their measured roofs. One that is mostly a single house gets that roof itself. One that the map draws around several gets each of them as a section, which this returns. */
export function addRoofs(houses, buildings) {
  const CELL = 0.0005, grid = new Map(), cells = ([a, b, c, d], on) => { for (let i = Math.floor(a / CELL); i <= Math.floor(c / CELL); i++) for (let j = Math.floor(b / CELL); j <= Math.floor(d / CELL); j++) on(i * 1e6 + j); };
  houses.forEach((h, i) => { const q = { ...h, i, box: boxOf(h.ring) }; cells(q.box, (k) => (grid.get(k) ?? grid.set(k, []).get(k)).push(q)); });
  const out = [], N = 14;
  for (const b of buildings) {
    const line = (b.geometry ?? []).map((q) => [q.lon, q.lat]);
    // A roof that a mapper recorded wins. A church has more than one roof, so it keeps its plain block.
    if (line.length < 4 || b.tags?.["roof:shape"] || /^(church|chapel|cathedral)$/.test(b.tags?.building ?? "")) continue;
    const box = boxOf(line), near = new Set(), share = new Map();
    cells(box, (k) => { for (const q of grid.get(k) ?? []) if (q.box[0] <= box[2] && q.box[2] >= box[0] && q.box[1] <= box[3] && q.box[3] >= box[1]) near.add(q); });
    let all = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const p = [box[0] + ((i + 0.5) / N) * (box[2] - box[0]), box[1] + ((j + 0.5) / N) * (box[3] - box[1])];
      if (!inside(p, line)) continue;
      all++;
      for (const q of near) if (p[0] >= q.box[0] && p[0] <= q.box[2] && p[1] >= q.box[1] && p[1] <= q.box[3] && inside(p, q.ring)) { share.set(q, (share.get(q) ?? 0) + 1); break; }
    }
    const mine = [...share].sort((x, y) => y[1] - x[1]), covered = mine.reduce((s, [, n]) => s + n, 0);
    if (!mine.length || covered < all * 0.65) continue;
    const [[main, most]] = mine;
    if (most >= all * 0.8) { Object.assign(b.tags, painted(main.roof, main.i)); continue; }
    const rows = mine.filter(([, n]) => n >= all * 0.03).map(([q, n]) => ({ q, n, ring: fitted(q.ring, line) })).filter(({ ring }) => standsIn(ring, line));
    // The scene leaves out sections that cover too little of a building. The roof of its largest house is then the best guide to the rest.
    if (rows.reduce((s, r) => s + r.n, 0) < all * 0.68) { if (most >= all * 0.4) Object.assign(b.tags, painted(main.roof, main.i)); continue; }
    for (const { q, ring } of rows) out.push({ type: "way", id: q.i + 1, tags: { "building:part": "yes", height: q.m.toFixed(1), ...painted(q.roof, q.i) }, geometry: [...ring, ring[0]].map(([lon, lat]) => ({ lon, lat })) });
  }
  return out;
}

/** Every building in one file: its height in meters above the ground, its outline, and its roof. */
export function readHouses(text) {
  const out = [];
  for (const [b] of text.matchAll(/<bldg:Building [\s\S]*?<\/bldg:Building>/g)) {
    const m = Number(b.match(/<bldg:measuredHeight[^>]*>([^<]+)</)?.[1]);
    const list = b.match(/<bldg:GroundSurface [\s\S]*?<gml:exterior>\s*<gml:LinearRing>\s*<gml:posList[^>]*>([^<]+)</)?.[1];
    if (!(m >= 2 && m <= 350) || !list) continue;
    // East, north and height, over and over. The last corner repeats the first.
    const floor = corners(list), ring = floor.map(([x, y]) => fromGrid(x, y));
    if (ring.length < 3) continue;
    const planes = [...b.matchAll(/<bldg:RoofSurface [\s\S]*?<gml:posList[^>]*>([^<]+)</g)].map(([, l]) => corners(l));
    out.push({ m, ring, roof: roofOf(b.match(/<bldg:roofType>(\d+)/)?.[1], floor, planes) });
  }
  return out;
}

/** Every measured building that touches a box of [south, west, north, east]. */
export async function bavariaHouses(box, say = () => {}) {
  const [s, w, n, e] = box, files = filesFor(box), out = [];
  say(`Reading buildings that Bavaria's survey office measured from the air, ${files.length} files...`);
  for (const f of files) {
    const bytes = await getBytes(`https://download1.bayernwolke.de/a/lod2/citygml/${f}.gml`, { timeout: 600_000 });
    for (const q of readHouses(bytes.toString("utf8"))) { const b = boxOf(q.ring); if (b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s) out.push(q); }
  }
  return out;
}
