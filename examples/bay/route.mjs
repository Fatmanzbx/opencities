import { readFileSync } from "node:fs";
import { readExtract } from "../../packages/opencities/src/builder/extract.mjs";
import { METERS } from "../../packages/opencities/src/builder/geo.mjs";

const routeWays = JSON.parse(readFileSync(new URL("route-ways.json", import.meta.url), "utf8"));
export const box = [37.76, -122.42, 37.85, -122.26];
const eastMeters = METERS * Math.cos(37.811 * Math.PI / 180);

export function byId(groups) {
  const kept = new Map();
  const count = (row) => row.geometry?.filter(Boolean).length
    ?? row.members?.reduce((sum, member) => sum + (member.geometry?.filter(Boolean).length ?? 0), 0) ?? 0;
  for (const row of groups.flat()) {
    const key = `${row.type}:${row.id}`, existing = kept.get(key);
    if (!existing || count(row) > count(existing)) kept.set(key, row);
  }
  return [...kept.values()];
}

export function routeFrom(extracts) {
  const data = extracts.map(file => readExtract(file, [['way["highway"]'], ['relation["type"="restriction"]']], box));
  const roads = byId(data.map(([roads]) => roads));
  const ways = new Map(roads.map(way => [way.id, way]));
  const turns = new Map(routeWays.slice(0, -1).map(([id, , via], i) => [`${id}:${via}`, routeWays[i + 1][0]]));
  for (const row of byId(data.map(([, restrictions]) => restrictions))) {
    const { tags, members } = row;
    if (tags.except?.split(";").some(mode => ["vehicle", "motor_vehicle", "motorcar"].includes(mode))) continue;
    const from = members.find(member => member.role === "from"), via = members.find(member => member.role === "via" && member.type === "node"), to = members.find(member => member.role === "to");
    const next = turns.get(`${from?.ref}:${via?.ref}`);
    if (!via || !to || next === undefined) continue;
    const kind = tags["restriction:motorcar"] ?? tags["restriction:motor_vehicle"] ?? tags.restriction;
    if (kind?.startsWith("no_") && next === to.ref || kind?.startsWith("only_") && next !== to.ref) {
      throw new Error(`The route conflicts with OSM turn restriction r${row.id}.`);
    }
  }
  const nodes = [];
  let last;
  for (const [id, from, to] of routeWays) {
    const way = ways.get(id), a = way?.nodes.indexOf(from), b = way?.nodes.indexOf(to);
    if (a === undefined || b === undefined || a < 0 || b < 0 || a === b || last !== undefined && last !== from) {
      throw new Error(`The input extract cannot join route way ${id}.`);
    }
    const oneway = way.tags.oneway;
    if ((a > b && oneway === "yes") || (a < b && oneway === "-1")) throw new Error(`Route way ${id} is now one-way against the route.`);
    const points = way.geometry.slice(Math.min(a, b), Math.max(a, b) + 1);
    if (a > b) points.reverse();
    if (points.some(point => !point)) throw new Error(`Route way ${id} has missing coordinates.`);
    nodes.push(...(last === undefined ? points : points.slice(1)));
    last = to;
  }

  // Keep all turns and add samples to long, straight OSM links.
  const route = [[nodes[0].lat, nodes[0].lon]];
  nodes.slice(1).forEach(({ lat, lon }, i) => {
    const { lat: a, lon: b } = nodes[i];
    const n = Math.max(1, Math.ceil(Math.hypot((lat - a) * METERS, (lon - b) * eastMeters) / 32));
    for (let j = 1; j <= n; j++) route.push([a + (lat - a) * j / n, b + (lon - b) * j / n].map(v => Number(v.toFixed(7))));
  });
  return route.filter(([lat, lon], i) => !i || lat !== route[i - 1][0] || lon !== route[i - 1][1]);
}
