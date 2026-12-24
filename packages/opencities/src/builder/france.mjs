// France's national map, BD TOPO, by the mapping agency IGN: how high each building's gutter is, and what its roof and walls are made of.
import { boxOf, inside, METERS } from "./geo.mjs";
import { getJson } from "./net.mjs";

const SERVICE = "https://data.geopf.fr/wfs/ows", PAGE = 5000, CELL = 60;
export const TOPO = { name: "IGN, BD TOPO", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/bdtopo", used: "Heights of buildings up to the gutter, and what their roofs and walls are made of" };

/** The tax office's codes, up to two for each building. */
const ROOFS = { 1: "tile", 2: "slate", 3: "zinc", 4: "flat" }, WALLS = { 1: "stone", 2: "millstone", 3: "concrete", 4: "brick", 5: "plaster", 6: "wood" };
const first = (codes, names) => names[[...(codes ?? "")].find((c) => names[c])] ?? null;

/** One building of the national map, in meters from the center, or null when it has no height. */
export function readBuilding({ geometry, properties: p }, to) {
  if (!(p.hauteur > 1.5) || !geometry) return null;
  const ring = (geometry.type === "MultiPolygon" ? geometry.coordinates[0] : geometry.coordinates)[0].map(([lon, lat]) => to(lon, lat));
  const holes = (geometry.type === "MultiPolygon" ? geometry.coordinates[0] : geometry.coordinates).slice(1).map((h) => h.map(([lon, lat]) => to(lon, lat)));
  return { ring, holes, box: boxOf(ring), eaves: p.hauteur, roof: first(p.materiaux_de_la_toiture, ROOFS), wall: first(p.materiaux_des_murs, WALLS), year: parseInt(p.date_d_apparition) || null };
}

const size = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0)) / 2;
/** How much of one outline lies inside another, from 0 to 1. */
const share = (ring, other) => {
  const [x0, y0, x1, y1] = boxOf(ring);
  let all = 0, both = 0;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const q = [x0 + ((i + 0.5) / 9) * (x1 - x0), y0 + ((j + 0.5) / 9) * (y1 - y0)]; if (inside(q, ring)) { all++; if (inside(q, other)) both++; } }
  return all ? both / all : 0;
};

/** Gives each building of the map the national map's record that covers most of it, as `official`. */
export function match(buildings, records, to) {
  const grid = new Map(), known = new Map(), key = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  for (const r of records) for (let x = Math.floor(r.box[0] / CELL); x <= Math.floor(r.box[2] / CELL); x++) for (let y = Math.floor(r.box[1] / CELL); y <= Math.floor(r.box[3] / CELL); y++) { const k = `${x},${y}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r); }
  let added = 0;
  for (const b of buildings) {
    const line = (b.geometry ?? b.members?.filter((m) => m.role === "outer").sort((p, q) => (q.geometry?.length ?? 0) - (p.geometry?.length ?? 0))[0]?.geometry ?? []).filter(Boolean).map((q) => to(q.lon, q.lat));
    if (line.length < 4) continue;
    const [x0, y0, x1, y1] = boxOf(line), n = Math.min(14, Math.max(5, Math.round(Math.max(x1 - x0, y1 - y0) / 2))), hits = new Map();
    let all = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const q = [x0 + ((i + 0.5) / n) * (x1 - x0), y0 + ((j + 0.5) / n) * (y1 - y0)];
      if (!inside(q, line)) continue;
      all++;
      const r = grid.get(key(...q))?.find((r) => q[0] >= r.box[0] && q[0] <= r.box[2] && q[1] >= r.box[1] && q[1] <= r.box[3] && inside(q, r.ring));
      if (r) hits.set(r, (hits.get(r) ?? 0) + 1);
    }
    const ranked = [...hits].sort((p, q) => q[1] - p[1]), covered = ranked.reduce((s, [, v]) => s + v, 0);
    if (!all || covered < all * 0.4) continue;
    // Where several records share one building, the height that half of it reaches is used.
    let left = covered / 2, eaves = ranked[0][0].eaves;
    for (const [r, v] of [...ranked].sort((p, q) => p[0].eaves - q[0].eaves)) { left -= v; if (left <= 0) { eaves = r.eaves; break; } }
    const { roof, wall, year } = ranked[0][0];
    b.official = { eaves, roof, wall, year };
    // A palace is one building on the map, and several of different heights in the national one. Its courtyards count as not covered.
    const pieces = [...hits.keys()];
    if (size(line) > 3000 && covered > all * 0.55 && pieces.length > 1 && Math.max(...pieces.map((r) => r.eaves)) - Math.min(...pieces.map((r) => r.eaves)) > 3) b.official.pieces = records.filter((r) => r.box[0] < x1 && r.box[2] > x0 && r.box[1] < y1 && r.box[3] > y0 && share(r.ring, line) > 0.6);
    added++;
    const at = [(x0 + x1) / 2, (y0 + y1) / 2];
    b.official.at = at;
    if (roof) { const k = key(...at); if (!known.has(k)) known.set(k, []); known.get(k).push(b.official); }
  }
  // A roof nobody recorded is most often like its neighbors'. Buildings from after the war mostly have flat ones.
  for (const { official: o } of buildings) {
    if (!o || o.roof) continue;
    if (o.year >= 1945) { o.roof = "flat"; continue; }
    const votes = {}, [i, j] = o.at.map((v) => Math.floor(v / CELL));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of known.get(`${i + a},${j + b}`) ?? []) votes[q.roof] = (votes[q.roof] ?? 0) + 1;
    o.likely = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }
  for (const b of buildings) if (b.official) delete b.official.at;
  return added;
}

export async function addFrance(buildings, [lat0, lon0], [s, w, n, e]) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), to = (lon, lat) => [(lon - lon0) * kx, (lat - lat0) * METERS], records = new Map(), across = Math.max(1, Math.ceil(((n - s) * METERS) / 1200)), boxes = [];
  for (let i = 0; i < across; i++) for (let j = 0; j < across; j++) boxes.push([s + ((n - s) * i) / across, w + ((e - w) * j) / across, s + ((n - s) * (i + 1)) / across, w + ((e - w) * (j + 1)) / across]);
  await Promise.all([0, 1, 2].map(async () => {
    for (let box; (box = boxes.pop()); ) for (let from = 0; ; from += PAGE) {
      const page = await getJson(`${SERVICE}?${new URLSearchParams({ SERVICE: "WFS", VERSION: "2.0.0", REQUEST: "GetFeature", TYPENAMES: "BDTOPO_V3:batiment", OUTPUTFORMAT: "application/json", SRSNAME: "EPSG:4326", SORTBY: "cleabs", COUNT: String(PAGE), STARTINDEX: String(from), BBOX: `${box.map((v) => v.toFixed(6)).join(",")},urn:ogc:def:crs:EPSG::4326` })}`);
      for (const f of page.features) { const r = records.has(f.id) ? null : readBuilding(f, to); if (r) records.set(f.id, r); }
      if (page.features.length < PAGE) break;
    }
  }));
  const added = match(buildings, [...records.values()], to);
  return added ? { added, source: TOPO } : null;
}
