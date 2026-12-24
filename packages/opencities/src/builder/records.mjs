// Building heights and trees that cities publish themselves. Heights are used only for buildings whose height the map doesn't have.
import { addFrance } from "./france.mjs";
import { boxOf, inside, middle } from "./geo.mjs";
import { getJson } from "./net.mjs";

/** Each entry covers a box of [south, west, north, east], and gives heights in meters by the city's own building number, which the map records in `tag`. */
export const CITIES = [
  {
    box: [40.49, -74.26, 40.92, -73.7], tag: "nycdoitt:bin",
    source: { name: "NYC Office of Technology and Innovation, Building Footprints", license: "No restrictions (NYC Administrative Code 23-502)", url: "https://data.cityofnewyork.us/d/5zhs-2jue", used: "Heights of buildings that the map has no height for" },
    async read(numbers) {
      const out = new Map();
      for (let i = 0; i < numbers.length; i += 300) {
        const rows = await getJson(`https://data.cityofnewyork.us/resource/5zhs-2jue.json?${new URLSearchParams({ $select: "bin,height_roof", $limit: "5000", $where: `bin in (${numbers.slice(i, i + 300).map((n) => `'${n}'`).join(",")})` })}`);
        for (const r of rows) { const m = Number(r.height_roof) * 0.3048; if (m > 2) out.set(r.bin, Math.max(out.get(r.bin) ?? 0, m)); }
      }
      return out;
    },
    /** Large buildings by where they stand, for those the map gives no number. */
    async large([s, w, n, e]) {
      const rows = await getJson(`https://data.cityofnewyork.us/resource/5zhs-2jue.json?${new URLSearchParams({ $select: "height_roof,the_geom", $limit: "50000", $where: `shape_area > 1500 and within_box(the_geom,${n},${w},${s},${e})` })}`, { timeout: 60_000 });
      return rows.flatMap((r) => { const ring = r.the_geom?.coordinates?.[0]?.[0], m = Number(r.height_roof) * 0.3048; return ring && m > 2 ? [{ ring, box: boxOf(ring), m }] : []; });
    },
    trees: {
      source: { name: "NYC Parks, Forestry Tree Points", license: "No restrictions (NYC Administrative Code 23-502)", url: "https://data.cityofnewyork.us/d/hn5i-inap", used: "Positions of trees. Their heights are estimated from the trunk size" },
      async read([s, w, n, e]) {
        const rows = await getJson(`https://data.cityofnewyork.us/resource/hn5i-inap.json?${new URLSearchParams({ $select: "dbh,location", $limit: "400000", $where: `tpstructure='Full' and within_box(location,${n},${w},${s},${e})` })}`);
        // Trunk width in inches. City trees grow quickly at first, then mostly wider.
        return rows.filter((r) => r.location).map((r) => ({ lon: r.location.coordinates[0], lat: r.location.coordinates[1], tall: Math.min(24, 3 + 3.4 * Math.sqrt(Math.max(0, Number(r.dbh) || 4)) * 0.95) }));
      },
    },
  },
  {
    box: [48.81, 2.22, 48.91, 2.47],
    trees: {
      source: { name: "Ville de Paris, Les arbres", license: "ODbL-1.0", url: "https://opendata.paris.fr/explore/dataset/les-arbres/", used: "Positions and heights of trees" },
      async read([s, w, n, e]) {
        const rows = await getJson(`https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/les-arbres/exports/json?${new URLSearchParams({ select: "geo_point_2d,hauteurenm", where: `in_bbox(geo_point_2d,${s},${w},${n},${e})` })}`);
        // A few heights are typing mistakes, and new trees often have none.
        return rows.filter((r) => r.geo_point_2d).map((r) => ({ lon: r.geo_point_2d.lon, lat: r.geo_point_2d.lat, tall: r.hauteurenm > 1 && r.hauteurenm <= 35 ? Math.max(3, r.hauteurenm) : 6 }));
      },
    },
  },
];
const cityAt = ([lat, lon]) => CITIES.find(({ box: [s, w, n, e] }) => lat > s && lat < n && lon > w && lon < e);

/** The city's own list of trees inside a box, or null if it doesn't publish one we know of. */
export async function cityTrees(center, box) {
  const trees = cityAt(center)?.trees;
  return trees ? { list: await trees.read(box), source: trees.source } : null;
}

/** Adds the city's height to buildings without one. Returns the city's credit line, or null if nothing was added. */
export async function addRecords(buildings, center, box, country) {
  if (country === "fr") return addFrance(buildings, center, box);
  const city = cityAt(center);
  if (!city?.read) return null;
  // Numbers ending in 000000 stand for "not known" and are shared by many buildings.
  const missing = buildings.filter((b) => !b.tags?.height && /^\d{7}$/.test(b.tags?.[city.tag] ?? "") && !/000000$/.test(b.tags[city.tag]));
  const found = await city.read([...new Set(missing.map((b) => b.tags[city.tag]))].sort());
  let added = 0;
  for (const b of missing) { const m = found.get(b.tags[city.tag]); if (m) { b.tags.height = m.toFixed(1); added++; } }
  // A stadium's height on the map is often its field or its lowest stand.
  const low = (b) => b.tags?.building === "stadium" && !(parseFloat(b.tags.height) >= 16);
  const unknown = buildings.filter((b) => (!b.tags?.height && !b.tags?.["building:levels"]) || low(b)), large = city.large ? await city.large(box) : [];
  for (const b of unknown) {
    const line = (b.geometry ?? b.members?.filter((m) => m.role === "outer").flatMap((m) => m.geometry ?? []) ?? []).filter(Boolean).map((q) => [q.lon, q.lat]);
    if (line.length < 4) continue;
    const c = middle(line), [x0, y0, x1, y1] = boxOf(line), size = (x1 - x0) * (y1 - y0);
    const same = large.find(({ ring, box: [a, d, f, g] }) => { const other = (f - a) * (g - d); return c[0] >= a && c[0] <= f && c[1] >= d && c[1] <= g && size > other * 0.6 && size < other * 1.6 && inside(c, ring); });
    if (same) { b.tags.height = same.m.toFixed(1); added++; }
  }
  return added ? { added, source: city.source } : null;
}
