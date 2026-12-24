// The neighborhood each named building stands in, for countries whose streets have no names. It tells two buildings with the same name apart.
import { inside } from "./geo.mjs";
import { overpass, RECENT } from "./net.mjs";
import { standing } from "./wikidata.mjs";

/** How the map marks a neighborhood in each country. In Japan, 9 is a whole one such as 六本木, and 10 is one of its numbered parts. */
const LEVEL = { jp: 9 };

/** Joins the pieces of a border into closed rings of [lon, lat]. */
export function ringsOf(members) {
  const lines = members.filter((m) => m.type === "way" && m.role !== "inner" && m.geometry?.length > 1).map((m) => m.geometry.map((p) => [p.lon, p.lat])), rings = [], same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (lines.length) {
    const ring = lines.pop();
    while (!same(ring[0], ring.at(-1))) {
      const i = lines.findIndex((l) => same(l[0], ring.at(-1)) || same(l.at(-1), ring.at(-1)));
      if (i < 0) break;
      const [next] = lines.splice(i, 1);
      ring.push(...(same(next[0], ring.at(-1)) ? next : next.reverse()).slice(1));
    }
    if (ring.length > 3 && same(ring[0], ring.at(-1))) rings.push(ring);
  }
  return rings;
}

/** Sorts named buildings without an address into neighborhoods. */
export function sortInto(borders, at, [lat0, lon0], ids) {
  const wide = 111320 * Math.cos((lat0 * Math.PI) / 180), areas = borders.map((b) => ({ tags: b.tags, rings: ringsOf(b.members ?? []), in: [] })).filter((a) => a.tags?.name && a.rings.length);
  for (const id of ids) {
    if (!at.has(id)) continue;
    const [x, y] = at.get(id), spot = [lon0 + x / wide, lat0 + y / 111320];
    areas.find((a) => a.rings.some((r) => inside(spot, r)))?.in.push(id);
  }
  return areas.filter((a) => a.in.length).map((a) => ({ name: a.tags.name, ...(a.tags["name:en"] && a.tags["name:en"] !== a.tags.name && { en: a.tags["name:en"] }), in: a.in.sort() })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function areasFor(place, scene, facts, buildings) {
  const level = LEVEL[place.id.slice(0, 2)];
  if (!level) return undefined;
  const [lat, lon] = place.center, half = scene.reach / 111320, wide = half / Math.cos((lat * Math.PI) / 180), box = [lat - half, lon - wide, lat + half, lon + wide].map((n) => n.toFixed(5)).join(",");
  const borders = await overpass(`[out:json][timeout:180];rel["boundary"="administrative"]["admin_level"="${level}"](${box});out geom;`, { maxAge: RECENT });
  return sortInto(borders, standing(scene), place.center, Object.keys(facts).filter((id) => facts[id].name && !buildings[id]?.address));
}
