// Building heights and trees that cities publish themselves. Heights are used only for buildings whose height the map doesn't have.
import { AUSTRALIA, australiaGround } from "./australia.mjs";
import { addRoofs, bavariaHouses } from "./bavaria.mjs";
import { addFrance } from "./france.mjs";
import { boxOf, inside, METERS, middle } from "./geo.mjs";
import { GEDTM, townGround } from "./gedtm.mjs";
import { COUNTRY, MILFORD, milfordGround, milfordRoofs, SCAN } from "./newzealand.mjs";
import { DBGT, lazioGround, lazioTrees, lazioVolumes, newer, roofOver, tiers, tooTall } from "./lazio.mjs";
import { getJson } from "./net.mjs";
import { overturePieces } from "./overture.mjs";
import { plateau, plateauGround } from "./plateau.mjs";
import { doubtful, polandBlocks } from "./poland.mjs";
import { PORTUGAL, portugalGround } from "./portugal.mjs";
import { IPR, PRAGUE, pragueGround, pragueRoofs, pragueTrees } from "./prague.mjs";
import { rioGround, rioPieces, setbacks, unmapped } from "./rio.mjs";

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
    // Tokyo's 23 wards. The outlines come with heights measured from the air, but the map doesn't record their numbers.
    box: [35.52, 139.56, 35.82, 139.92], outlines: plateau, ground: plateauGround,
    source: { name: "Project PLATEAU, Ministry of Land, Infrastructure, Transport and Tourism (Japan), edited by OpenCities", license: "CC BY 4.0, also usable under the ODbL", url: "https://www.mlit.go.jp/plateau/", used: "Ground heights, shapes of some landmarks, and heights of buildings that the map has no height for" },
  },
  {
    // Hong Kong, around the harbor. Its towers stand so close that satellite heights put a 40 m hill on Nathan Road.
    box: [22.15, 113.98, 22.4, 114.32], ground: townGround, groundSource: GEDTM,
  },
  {
    // Mumbai's island city. The usual heights flatten Malabar Hill and hold the tops of buildings elsewhere. `hilly`: so much of the map is sea that its hills, up to 55 m, would count as flat.
    box: [18.88, 72.76, 19.32, 73.0], ground: townGround, groundSource: GEDTM, hilly: true,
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
  {
    // Rio de Janeiro without Niterói, which is another city across the bay. `mountains` draws finer ground, bare rock and the hills past the map's edge.
    box: [-23.09, -43.8, -22.74, -43.09], outlines: rioPieces, ground: rioGround, sections: (pieces) => setbacks(pieces), houses: unmapped, mountains: true,
    source: { name: "Instituto Pereira Passos, Prefeitura da Cidade do Rio de Janeiro, edited by OpenCities", license: "CC BY 4.0", url: "https://www.arcgis.com/home/item.html?id=124f1607b57d4292af5c0dfc2ff8572c", used: "Bare ground (2019), heights and setbacks of buildings (2013), and houses that the map doesn't have" },
  },
  {
    // Greater Sydney. The City of Sydney's trees cover only its own council area, around the center.
    box: [-34.1, 150.7, -33.6, 151.35], ground: australiaGround, groundSource: AUSTRALIA,
    trees: {
      source: { name: "City of Sydney, Trees", license: "CC BY 4.0", url: "https://services1.arcgis.com/cNVyNtjGVZybOQWZ/arcgis/rest/services/Trees/FeatureServer", used: "Positions and heights of trees in the City of Sydney council area" },
      async read([s, w, n, e]) {
        const out = [], PAGE = 2000;
        for (let from = 0; ; from += PAGE) {
          const { features, error, exceededTransferLimit } = await getJson(`https://services1.arcgis.com/cNVyNtjGVZybOQWZ/arcgis/rest/services/Trees/FeatureServer/0/query?${new URLSearchParams({ where: "Tree_Status='Tree'", geometry: [w, s, e, n].join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", outFields: "TreeHeight", orderByFields: "OBJECTID", resultOffset: from, resultRecordCount: PAGE, f: "json" })}`);
          if (!features) throw new Error(error?.message ?? "no trees came back");
          for (const { attributes: a, geometry: g } of features) if (g) out.push({ lon: g.x, lat: g.y, tall: a.TreeHeight > 1 && a.TreeHeight <= 45 ? Math.max(3, a.TreeHeight) : 6 });
          if (!exceededTransferLimit && features.length < PAGE) return out;
        }
      },
    },
  },
  // Milford Sound, in New Zealand's Fiordland. The laser scan covers the village and the valleys to the east.
  { box: MILFORD, ground: milfordGround, groundSource: COUNTRY, whole: true, roofs: milfordRoofs, source: SCAN },
  // Bariloche stands on a lake in the Andes, with Cerro Otto inside its map. The world's heights are fine there, because it has few tall buildings.
  // The map lacks most houses uphill, so Overture's outlines fill them in. They have no heights, so each gets the usual one for its size.
  {
    box: [-41.35, -71.85, -40.95, -71.1], outlines: overturePieces, houses: unmapped, mountains: true,
    source: { name: "Overture Maps Foundation, from Microsoft Global ML Building Footprints and Google Open Buildings", license: "ODbL-1.0 (Microsoft); CC BY 4.0, also offered under ODbL-1.0 (Google)", url: "https://docs.overturemaps.org/attribution/", used: "Houses that OpenStreetMap doesn't have" },
  },
  // Singapore shares no bare ground heights or building heights that fit this project's license, so tall buildings are taken out of the world's.
  { box: [1.15, 103.59, 1.48, 104.1], bare: true },
  // Dubai's urban coast is nearly flat; inland sand dunes and sea depth otherwise trip terrain mode and blur wide-map streets.
  { box: [24.95, 55.05, 25.4, 55.55], bare: true, flat: true },
  // Champaign and Urbana, Illinois. Their 23 m of relief would count as flat, and `npm run measure` needs ground heights to use the laser scan.
  { box: [40.04, -88.34, 40.18, -88.14], hilly: true },
  // Warsaw. The world's heights put a false hill of 13 m under the Palace of Culture. The Old Town stands on the edge of a real 25 m slope, so only towers are taken out, not its four-story houses.
  // The laser heights are the middle of each roof, so `middle` keeps them out of the panel of a church or a pitched roof, whose top is higher.
  {
    box: [52.09, 20.85, 52.37, 21.28], bare: 40, outlines: (box, say) => polandBlocks(["1465"], box, say), doubt: doubtful, middle: true,
    source: { name: "Główny Urząd Geodezji i Kartografii (GUGiK), 3D building models LoD1 2024, edited by OpenCities", license: "Free for any use, with the source named", url: "https://www.geoportal.gov.pl/pl/dane/inne-dane/modele-3d-budynkow/", used: "Heights of buildings that the map has no height for, from a 2023 laser scan" },
  },
  // Geisenfeld. Bavaria's survey office measured nearly every house in the state, so a wider box is all another Bavarian town needs.
  {
    box: [48.62, 11.5, 48.75, 11.73], outlines: bavariaHouses, sections: addRoofs,
    source: { name: "Bayerische Vermessungsverwaltung, www.geodaten.bayern.de, 3D building models LoD2, edited by OpenCities", license: "CC BY 4.0", url: "https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2", used: "Heights of buildings that the map has no height for, and the shapes of roofs, with typical colors" },
  },
  // Prague. Every roof's gutter, ridge and color are measured, so roofs are drawn as they stand.
  {
    box: PRAGUE, ground: pragueGround, whole: true, roofs: pragueRoofs,
    source: { ...IPR, used: "Bare ground, heights, shapes and colors of roofs, and towers that the map has no sections for" },
    trees: { source: { ...IPR, used: "Positions of trees. Their heights are typical, not recorded" }, read: pragueTrees },
  },
  // Rome inside its ring road. The heights stop at the gutter, so `roof` puts a typical one on top, and the panel never shows the total.
  {
    box: [41.81, 12.36, 41.99, 12.65], outlines: (box, say) => lazioVolumes([374], box, say), sections: tiers, doubt: newer, wrong: tooTall, roof: roofOver, ground: (box, say) => lazioGround([374], box, say),
    source: { ...DBGT, used: "Ground heights, heights of buildings that the map has no height for, up to the gutter, and the tiers of tall ones" },
    trees: { source: { ...DBGT, used: "Positions of trees. Their heights are typical, not recorded" }, read: (box) => lazioTrees([374], box) },
  },
  // Tel Aviv, Kfar Saba and the cities between them. The world's heights put a false hill of 112 m under the Azrieli Center, on a coast that is nearly flat.
  { box: [31.98, 34.7, 32.26, 35.0], bare: 40 },
  // Nazaré, whose old town stands on a sea cliff 110 m high, so it needs bare rock although it has no mountains, and a height every 10 m, or the cliff becomes a slope. The laser scan covers all of mainland Portugal, and another town only needs a box of its own.
  // The map lacks about half of its houses.
  {
    box: [39.55, -9.12, 39.66, -9.0], ground: portugalGround, groundSource: PORTUGAL, outlines: overturePieces, houses: unmapped, mountains: true, step: 10,
    source: { name: "Overture Maps Foundation, from Microsoft Global ML Building Footprints", license: "ODbL-1.0", url: "https://docs.overturemaps.org/attribution/", used: "Houses that OpenStreetMap doesn't have" },
  },
  // Honolulu climbs from the beach into the Koʻolau Range, which goes on past the map's edge. The map lacks most houses in neighborhoods such as Kaimukī.
  {
    box: [21.22, -157.97, 21.42, -157.7], outlines: overturePieces, houses: unmapped, mountains: true,
    source: { name: "Overture Maps Foundation, from Microsoft Global ML Building Footprints", license: "ODbL-1.0", url: "https://docs.overturemaps.org/attribution/", used: "Houses that OpenStreetMap doesn't have" },
  },
];
const cityAt = ([lat, lon]) => CITIES.find(({ box: [s, w, n, e] }) => lat > s && lat < n && lon > w && lon < e);

/** The city's own list of trees inside a box, or null if it doesn't publish one we know of. */
export async function cityTrees(center, box) {
  const trees = cityAt(center)?.trees;
  return trees ? { list: await trees.read(box), source: trees.source } : null;
}

/** Whether mountains stand inside this city, so it needs finer ground and the country around it. */
export const hasMountains = (center) => Boolean(cityAt(center)?.mountains);

/** How far apart this city's ground heights are, in meters, where a cliff needs them closer than usual. */
export const groundStep = (center) => cityAt(center)?.step ?? null;

/** Whether this city's hills are kept although they cover little of its map. */
export const keepsHills = (center) => Boolean(cityAt(center)?.hilly);

/** The bare ground's height, where a city publishes it. Satellite heights include the tops of tall buildings, which look like hills. */
export async function cityGround(center, box, say, ways) { return (await cityAt(center)?.ground?.(box, say, ways)) ?? null; }

/** Whom to credit for the bare ground, where that isn't already the source of the building heights. */
export const groundCredit = (center) => cityAt(center)?.groundSource ?? null;
/** Whether that ground covers the whole map, so the world's heights are used only beyond it. */
export const wholeGround = (center) => Boolean(cityAt(center)?.whole);
/** Whether a coastal plain should stay flat so streets stay sharp instead of blurring across a wide terrain grid. */
export const isFlat = (center) => Boolean(cityAt(center)?.flat);
/** Whether tall buildings must be taken out of the world's ground heights here. A number is how tall they must be, in meters, for a city with ordinary houses on a real slope. */
export const needsBare = (center) => cityAt(center)?.bare ?? false;

const lineOf = (b) => (b.geometry ?? b.members?.filter((m) => m.role === "outer").flatMap((m) => m.geometry ?? []) ?? []).filter(Boolean).map((q) => [q.lon, q.lat]);

const sizeOf = (r) => { const [x0, y0] = r[0]; return Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + (x - x0) * (b - y0) - (a - x0) * (y - y0); }, 0)); };

/** Looks up heights by where a building stands: the middle height over the ground it covers, when at least half of it is known. A shop at the foot of a tower can lie inside the tower's own outline, so a tall outline counts only for a building that fills a good part of it. */
export function heightsFrom(outlines) {
  const CELL = 0.0005, grid = new Map(), cells = ([a, b, c, d], on) => { for (let i = Math.floor(a / CELL); i <= Math.floor(c / CELL); i++) for (let j = Math.floor(b / CELL); j <= Math.floor(d / CELL); j++) on(i * 1e6 + j); };
  for (const o of outlines) { const q = { ...o, box: boxOf(o.ring), size: sizeOf(o.ring) }; cells(q.box, (k) => (grid.get(k) ?? grid.set(k, []).get(k)).push(q)); }
  return (line) => {
    const box = boxOf(line), size = sizeOf(line), near = new Set(), found = [];
    cells(box, (k) => { for (const q of grid.get(k) ?? []) if (q.box[0] <= box[2] && q.box[2] >= box[0] && q.box[1] <= box[3] && q.box[3] >= box[1] && (q.m < 25 || size > q.size * 0.35)) near.add(q); });
    if (!near.size) return null;
    let all = 0;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const p = [box[0] + ((i + 0.5) / 6) * (box[2] - box[0]), box[1] + ((j + 0.5) / 6) * (box[3] - box[1])];
      if (!inside(p, line)) continue;
      all++;
      let m = 0;
      for (const q of near) if (q.m > m && p[0] >= q.box[0] && p[0] <= q.box[2] && p[1] >= q.box[1] && p[1] <= q.box[3] && inside(p, q.ring)) m = q.m;
      if (m) found.push(m);
    }
    return all && found.length >= all / 2 ? found.sort((a, b) => a - b)[found.length >> 1] : null;
  };
}

/** Cities often record a mall and the tower beside it as one building. A wide building with few floors can't be that tall, so its floors are the better guide. */
export function towers(tags, line, m) {
  const floors = parseFloat(tags?.["building:levels"]), wide = sizeOf(line) / 2 * METERS ** 2 * Math.cos((line[0][1] * Math.PI) / 180);
  return floors > 0 && wide > 3000 && m > floors * 8 + 40;
}

/** Adds the city's height to buildings without one. Returns the city's credit line, or null if nothing was added. */
export async function addRecords(buildings, center, box, country, say, drawn = []) {
  if (country === "fr") return addFrance(buildings, center, box);
  const city = cityAt(center);
  if (!city) return null;
  // Heights measured inside each outline on the map.
  if (city.roofs) { const got = await city.roofs(buildings, box, { center, drawn, say }); return { ...(typeof got === "number" ? { added: got } : got), source: city.source }; }
  if (city.outlines) {
    const pieces = await city.outlines(box, say), heightAt = heightsFrom(pieces.filter((q) => q.m)), differ = [];
    let added = 0;
    for (const b of buildings) {
      const line = lineOf(b), m = line.length > 3 ? heightAt(line) : null; let said = parseFloat(b.tags?.height);
      if (!m || towers(b.tags, line, m)) continue;
      // A height that can't be right makes way for the city's, or for the floors where those are the better guide.
      if (said > 0 && city.wrong?.(b.tags, said, m)) { delete b.tags.height; said = NaN; }
      if (!(said > 0)) { if (city.doubt?.(b.tags, m)) continue; if (city.roof) { b.official = city.roof(b.tags, line, m); added++; continue; } b.tags.height = m.toFixed(1); if (city.middle) b.middle = true; added++; } else if (Math.abs(said - m) > Math.max(15, m * 0.3)) differ.push([Math.abs(said - m), `${b.type[0]}${b.id} ${b.tags["name:en"] ?? b.tags.name ?? ""} (map ${said} m, city ${m} m)`]);
    }
    const extra = { sections: city.sections?.(pieces, buildings, drawn) ?? [], houses: city.houses?.(pieces, buildings.map(lineOf).filter((l) => l.length > 3)) ?? [] };
    return added || extra.houses.length ? { added, source: city.source, ...extra, differ: differ.sort((a, b) => b[0] - a[0]).map(([, d]) => d) } : null;
  }
  if (!city.read) return null;
  // Numbers ending in 000000 stand for "not known" and are shared by many buildings.
  const missing = buildings.filter((b) => !b.tags?.height && /^\d{7}$/.test(b.tags?.[city.tag] ?? "") && !/000000$/.test(b.tags[city.tag]));
  const found = await city.read([...new Set(missing.map((b) => b.tags[city.tag]))].sort());
  let added = 0;
  for (const b of missing) { const m = found.get(b.tags[city.tag]); if (m) { b.tags.height = m.toFixed(1); added++; } }
  // A stadium's height on the map is often its field or its lowest stand.
  const low = (b) => b.tags?.building === "stadium" && !(parseFloat(b.tags.height) >= 16);
  const unknown = buildings.filter((b) => (!b.tags?.height && !b.tags?.["building:levels"]) || low(b)), large = city.large ? await city.large(box) : [];
  for (const b of unknown) {
    const line = lineOf(b);
    if (line.length < 4) continue;
    const c = middle(line), [x0, y0, x1, y1] = boxOf(line), size = (x1 - x0) * (y1 - y0);
    const same = large.find(({ ring, box: [a, d, f, g] }) => { const other = (f - a) * (g - d); return c[0] >= a && c[0] <= f && c[1] >= d && c[1] <= g && size > other * 0.6 && size < other * 1.6 && inside(c, ring); });
    if (same) { b.tags.height = same.m.toFixed(1); added++; }
  }
  return added ? { added, source: city.source } : null;
}
