// Which places belong on the shared map, and how to look one up.
import { boxOf, METERS } from "./geo.mjs";
import { LANGUAGES, reads } from "./languages.mjs";
import { getJson } from "./net.mjs";

export const MIN_PEOPLE = 5000;
const count = (n) => n.toLocaleString("en-US");

/** The size rule. Pass what is known about a place and get a yes or no, with the reason in plain words. */
export function qualifies({ name, kind, population = null, colleges = 0 }) {
  if (kind === "park") return { ok: true, why: `${name} is a protected national or major park.` };
  if (kind !== "city") return { ok: false, why: `${name} is not a city, a town or a major protected park. OpenCities doesn't take open countryside, single buildings or small local parks yet.` };
  if (population >= MIN_PEOPLE) return { ok: true, why: `${name} has about ${count(population)} people.` };
  if (colleges > 0) return { ok: true, why: `${name} is a college town.` };
  if (population === null) return { ok: false, why: `No population figure was found for ${name}. Open an issue with an official source, and a maintainer can approve it.` };
  return { ok: false, why: `${name} has about ${count(population)} people. The shared map takes towns of ${count(MIN_PEOPLE)} or more, college towns and major parks.` };
}

const TOWNS = new Set(["city", "town", "village", "borough", "suburb", "municipality", "hamlet", "quarter", "neighbourhood", "statistical", "city_district", "county"]);
/** National parks and wilderness areas: classes 1 and 2 of the international list of protected areas. */
export const isPark = (r) => { const t = r.extratags ?? {}; return r.type === "national_park" || t.boundary === "national_park" || (t.boundary === "protected_area" && /^(1|1a|1b|2)$/i.test(t.protect_class ?? "")) || /national park/i.test(t.protection_title ?? ""); };
/** Tokyo is a province on the map, linked to the city it is. */
const isTown = (r) => (TOWNS.has(r.addresstype) || /^(city|town)$/.test(r.extratags?.linked_place ?? "")) && (r.category === "place" || r.category === "boundary");
const people = (r) => parseInt((r.extratags?.population ?? "").replace(/[ ,.]/g, ""), 10) || null;
const search = (q) => getJson(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "jsonv2", limit: "8", extratags: "1", addressdetails: "1", "accept-language": "en" })}`);

/** Hong Kong has a country code of its own, which the map leaves out. The code decides the folder, the side of the road and the name in each language. */
export const countryOf = (a) => (a["ISO3166-2-lvl3"] === "CN-HK" ? { code: "hk", country: "Hong Kong SAR, China", region: null } : { code: a.country_code ?? "xx", country: a.country ?? null, region: a.state ?? a.province ?? a.region ?? null });

/** Finds a place by name in OpenStreetMap, with its people count from OpenStreetMap or Wikidata. */
export async function lookUp(query) {
  const found = await search(query), towns = found.filter(isTown);
  const wantsPark = /\b(park|parc|parque|parco|nationalpark)\b/i.test(query);
  const hit = (wantsPark && found.find(isPark)) || towns.find(people) || towns[0] || found.find(isPark) || found[0];
  if (!hit) return null;
  const kind = isTown(hit) && !(wantsPark && isPark(hit)) ? "city" : isPark(hit) ? "park" : "other";
  const wikidata = hit.extratags?.wikidata ?? null;
  let population = people(hit), populationSource = population ? `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}` : null;
  if (!population && wikidata && kind === "city") {
    const item = await getJson(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: "wbgetclaims", entity: wikidata, property: "P1082", format: "json" })}`).catch(() => null);
    const year = (c) => c.qualifiers?.P585?.[0]?.datavalue?.value?.time ?? "";
    const best = (item?.claims?.P1082 ?? []).filter((c) => c.mainsnak.datavalue).sort((a, b) => (b.rank === "preferred") - (a.rank === "preferred") || year(b).localeCompare(year(a)))[0];
    if (best) [population, populationSource] = [Math.round(Number(best.mainsnak.datavalue.value.amount)), `https://www.wikidata.org/wiki/${wikidata}`];
  }
  const a = hit.address ?? {};
  return { name: hit.name, ...countryOf(a), center: [Number(hit.lat), Number(hit.lon)], kind, population, populationSource, wikidata, osm: `${hit.osm_type}/${hit.osm_id}` };
}

/** What other languages call a place and its region, from OpenStreetMap. The site has a file for each of these languages. */
export async function namesOf(osm, languages = LANGUAGES) {
  const names = {}, [type, id] = osm.split("/");
  for (const l of languages) {
    const [hit] = await getJson(`https://nominatim.openstreetmap.org/lookup?${new URLSearchParams({ osm_ids: `${type[0].toUpperCase()}${id}`, format: "jsonv2", addressdetails: "1", "accept-language": l === "zh" ? "zh-Hans,zh-CN,zh" : l })}`), a = hit?.address ?? {};
    // The free service takes one question a second.
    await new Promise((r) => setTimeout(r, 1100));
    const region = countryOf(a).region;
    if (hit?.name && reads(hit.name, l)) names[l] = { name: hit.name.replace(/ \([^)]*\)$/, ""), region: reads(region, l) ? region : undefined };
  }
  return names;
}

/** A place's real border from OpenStreetMap, so roaming changes cities where the cities do. Only the parts near the map are kept. */
export async function borderOf(osm, { center: [lat, lon], reach }) {
  const [type, id] = osm.split("/");
  const [hit] = await getJson(`https://nominatim.openstreetmap.org/lookup?${new URLSearchParams({ osm_ids: `${type[0].toUpperCase()}${id}`, format: "jsonv2", polygon_geojson: "1", polygon_threshold: "0.0002" })}`), shape = hit?.geojson;
  if (!/Polygon$/.test(shape?.type)) return null;
  const up = reach / METERS, side = up / Math.cos((lat * Math.PI) / 180);
  const rings = (shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates).flat().map((r) => r.slice(0, -1).map(([x, y]) => [Math.round(y * 1e5) / 1e5, Math.round(x * 1e5) / 1e5]))
    .filter((r) => { const [s, w, n, e] = boxOf(r); return s < lat + up && n > lat - up && w < lon + side && e > lon - side; });
  return rings.length ? { source: `https://www.openstreetmap.org/${osm}`, checked: new Date().toISOString().slice(0, 10), rings } : null;
}

/** How many Wikipedias write about each Wikidata entry, which tells a landmark from a rock with a name. */
export async function fameOf(ids) {
  const fame = {}, all = [...new Set(ids)].filter((q) => /^Q\d+$/.test(q));
  for (let i = 0; i < all.length; i += 50) {
    const { entities } = await getJson(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: "wbgetentities", ids: all.slice(i, i + 50).join("|"), props: "sitelinks", format: "json" })}`);
    for (const [q, e] of Object.entries(entities ?? {})) fame[q] = Object.keys(e.sitelinks ?? {}).filter((k) => /wiki$/.test(k) && k !== "commonswiki").length;
  }
  return fame;
}

/** Where to center the map: "lat, lon", or the name of a spot such as "Yosemite Village". */
export async function spot(text) {
  const n = text.split(",").map(Number);
  if (n.length === 2 && n.every(Number.isFinite)) return n;
  const [hit] = await search(text);
  if (!hit) throw new Error(`Nothing called "${text}" was found.`);
  return [Number(hit.lat), Number(hit.lon)];
}

/** The furthest a map may reach from its center, in meters. Trees are saved as half meters in 16 bits, which end just past 16 km, and the ground is drawn 5% wider than the map. */
export const FURTHEST = 15_000;
/** Meters from the center to the edge of the map. Larger places get larger maps. */
export const reachOf = ({ kind, population }) => (kind === "park" ? 6000 : Math.round(Math.min(6000, Math.max(1500, 1000 * Math.sqrt((population ?? MIN_PEOPLE) / 3000))) / 100) * 100);
export const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
