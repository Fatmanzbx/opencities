// Building heights and trees that cities publish themselves. Heights are used only for buildings whose height the map doesn't have.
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
    trees: {
      source: { name: "NYC Parks, Forestry Tree Points", license: "No restrictions (NYC Administrative Code 23-502)", url: "https://data.cityofnewyork.us/d/hn5i-inap", used: "Positions of trees. Their heights are estimated from the trunk size" },
      async read([s, w, n, e]) {
        const rows = await getJson(`https://data.cityofnewyork.us/resource/hn5i-inap.json?${new URLSearchParams({ $select: "dbh,location", $limit: "400000", $where: `tpstructure='Full' and within_box(location,${n},${w},${s},${e})` })}`);
        // Trunk width in inches. City trees grow quickly at first, then mostly wider.
        return rows.filter((r) => r.location).map((r) => ({ lon: r.location.coordinates[0], lat: r.location.coordinates[1], tall: Math.min(24, 3 + 3.4 * Math.sqrt(Math.max(0, Number(r.dbh) || 4)) * 0.95) }));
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
export async function addRecords(buildings, center) {
  const city = cityAt(center);
  if (!city) return null;
  // Numbers ending in 000000 stand for "not known" and are shared by many buildings.
  const missing = buildings.filter((b) => !b.tags?.height && /^\d{7}$/.test(b.tags?.[city.tag] ?? "") && !/000000$/.test(b.tags[city.tag]));
  const found = await city.read([...new Set(missing.map((b) => b.tags[city.tag]))].sort());
  let added = 0;
  for (const b of missing) { const m = found.get(b.tags[city.tag]); if (m) { b.tags.height = m.toFixed(1); added++; } }
  return added ? { added, source: city.source } : null;
}
