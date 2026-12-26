// Turns open map data into one scene file: buildings with their permanent map IDs, streets, water, parks and trees.
import { mergeHouses } from "./blocks.mjs";
import { area, boxOf, inside, insideOf, middle, project, simplify, tidy } from "./geo.mjs";
import { groundFrom, knownBridges, shapeBridge } from "./bridges.mjs";
import { readExtract } from "./extract.mjs";
import { fallsFrom } from "./falls.mjs";
import { sinkSea } from "./ground.mjs";
import { overpass } from "./net.mjs";
import { layOut, levels, ROADS } from "./roads.mjs";
import { heightOf, isRuin, number, ROOFS, rowOf, solemn, STONE, underside } from "./sections.mjs";
import { cut, slits, piecesOf, roofRow, sharedWalls } from "./mansard.mjs";
import { cornersOf, coverOf, heightsAlong, heldBy, isOpen, placeModel, replacedBy, roadsOver } from "./models.mjs";
import { clip, clipLine, join, landFrom } from "./shapes.mjs";

/** Most green areas a map can hold before it opens too slowly. London has 9,800, and Warsaw's mappers drew every lawn, 32,000 in all. */
const LAWNS = 12000;
/** Leaves out the smallest lawns when there are too many, more of them farther from the center: under 100 square meters at 1 km, and under 600 at 6 km. `others` is how many green areas are there besides. */
export const fewLawns = (list, others = 0) => (list.length + others <= LAWNS ? list : list.filter((r) => area(r) > Math.hypot(...[0, 1].map((k) => r.reduce((s, q) => s + q[k], 0) / r.length)) / 20));

const BOAT = /^(boat|houseboat|ship)$/;
const PATHS = { path: 1.6, footway: 1.6, track: 2.6, cycleway: 2 };
/** The most buildings a map draws. Past this, the smallest ones far from the center are left out. */
export const MOST = 26000;
/** The most trees added from the photo. */
const CANOPY = 60000;
/** Past this many times more buildings than can be drawn, leaving some out would empty whole districts, so small houses are joined into blocks instead. */
const DENSE = 10;
/** A mountain park has far more, on slopes that would look bare without them. */
const FOREST = 90000;
/** Maps that reach further than most may draw more, because they were asked for on purpose. */
export const mostFor = (reach) => Math.round(MOST * Math.min(1.7, Math.max(1, (reach / 6000) ** 2)));

/** Meters from the center to the side of the square the ground is drawn on. */
export const halfOf = (reach) => Math.round(reach * 1.05);

/** How much further than the map the coastline is drawn. */
const BEYOND = 2;

/** Everything a place is made from, asked of the free service, or read from a downloaded `extract` when there is one. */
export async function readMap(center, reach, kind, { trees = true, extract, lush = false, leafy = false } = {}) {
  const p = project(center), k = reach * 2.2, a = p.from([-k, -k]), b = p.from([k, k]), box = [a.lat, a.lon, b.lat, b.lon].map((n) => Number(n.toFixed(5)));
  const roads = Object.keys(ROADS).concat(kind === "park" ? Object.keys(PATHS) : []).join("|");
  // The ground is asked for in three parts, because a big city is too much for one.
  const questions = [
    ['way["building"]', 'relation["building"]'],
    ['way["building:part"]', 'relation["building:part"]'],
    [`way["highway"~"^(${roads})$"]`, 'way["highway"~"^(service|footway|cycleway)$"]["bridge"]["name"]', 'way["man_made"="bridge"]["name"]'],
    ['way["natural"~"^(water|wood|coastline)$"]', 'relation["natural"~"^(water|wood)$"]', 'way["landuse"~"^(forest|grass|recreation_ground|cemetery|meadow)$"]', 'relation["landuse"~"^(forest|cemetery)$"]', 'way["leisure"~"^(park|golf_course|garden|pitch|stadium|swimming_pool)$"]', 'relation["leisure"~"^(park|golf_course|garden|stadium)$"]', 'way["man_made"="pier"]', 'way["waterway"~"^(river|stream)$"]', ...(kind === "park" ? ['node["waterway"="waterfall"]'] : []), ...(lush ? ['way["natural"~"^(scrub|heath|grassland|shrubbery)$"]', 'relation["natural"~"^(scrub|heath|grassland)$"]'] : []), ...(leafy ? ['way["natural"="scrub"]', 'relation["natural"="scrub"]', 'way["landuse"~"^(allotments|village_green)$"]', 'relation["landuse"~"^(allotments|village_green)$"]'] : [])],
    // Skipped where the city's own list of trees is used.
    ...(trees ? [['node["natural"~"^(tree|peak)$"]', 'way["amenity"~"^(university|college)$"]', 'relation["amenity"~"^(university|college)$"]', 'node["amenity"~"^(university|college)$"]']] : []),
  ];
  // A downloaded map also shows the coast beyond the edge, so the city doesn't end in open sea.
  const c = p.from([-k * BEYOND, -k * BEYOND]), d = p.from([k * BEYOND, k * BEYOND]), answers = extract ? readExtract(extract, questions, box, [c.lat, c.lon, d.lat, d.lon]) : [];
  // One question at a time, as the free service asks.
  if (!extract) for (const parts of questions) answers.push(await overpass(`[out:json][timeout:180][maxsize:1000000000];(${parts.map((q) => `${q}(${box.map((n) => n.toFixed(5)).join(",")});`).join("")});out body geom;`));
  const [buildings, parts, ways, ...ground] = answers;
  ground.unshift(bridgesIn(ways, kind, p));
  return { buildings, parts, ground: ground.flat(), beyond: Boolean(extract) };
}
/**
 * The roads, and one deck for each named bridge that is closed to cars, as wide as its outline on the map.
 * Paths beside a road of the same name belong to that road's bridge.
 */
export function bridgesIn(ways, kind, p) {
  const isRoad = (w) => ROADS[w.tags.highway] || (kind === "park" && PATHS[w.tags.highway]), roads = ways.filter(isRoad);
  const open = new Set(roads.filter((w) => w.tags.bridge).map((w) => w.tags.name)), closed = new Map();
  const line = (w) => w.geometry.filter(Boolean).map((q) => p.to(q).map((v) => v / 2)), far = (l) => Math.hypot(l[0][0] - l.at(-1)[0], l[0][1] - l.at(-1)[1]);
  for (const w of ways) if (w.tags.highway && !isRoad(w) && w.tags.bridge && !open.has(w.tags.name) && line(w).length > 1) closed.set(w.tags.name, [...(closed.get(w.tags.name) ?? []), w]);
  const decks = [...closed].flatMap(([name, all]) => {
    const outline = ways.find((w) => w.tags.man_made === "bridge" && w.tags.name === name);
    if (!outline) return all.map((w) => ({ ...w, tags: { ...w.tags, highway: "pedestrian", loose: true } }));
    const ring = line(outline), middle = [0, 1].map((k) => (Math.min(...ring.map((q) => q[k])) + Math.max(...ring.map((q) => q[k]))) / 2);
    const longest = Math.max(...all.map((w) => far(line(w)))), whole = all.filter((w) => far(line(w)) > longest * 0.8);
    // Of the lanes and paths that cross all of it, the one nearest its middle stands for the bridge.
    const off = (w) => { const [a, b] = [line(w)[0], line(w).at(-1)]; return Math.abs((b[0] - a[0]) * (a[1] - middle[1]) - (a[0] - middle[0]) * (b[1] - a[1])) / far([a, b]); };
    const best = whole.sort((a, b) => off(a) - off(b))[0];
    // A bridge in pieces, or one with branches, keeps them all.
    if (far(ring.reduce((l, a) => { for (const b of ring) if (far([a, b]) > far(l)) l = [a, b]; return l; }, [ring[0], ring[0]])) > longest * 1.35) return all.map((w) => ({ ...w, tags: { ...w.tags, highway: "pedestrian", loose: true } }));
    return [{ ...best, tags: { ...best.tags, highway: "pedestrian", loose: true, across: Math.max(3, Math.min(40, Math.round((area(ring.map((q) => q.map((v) => v * 2))) / longest) * 2) / 2)) } }];
  });
  return [...roads, ...decks];
}
export const collegesIn = (ground) => new Set(ground.filter((e) => /^(university|college)$/.test(e.tags?.amenity ?? "") && e.tags.name).map((e) => e.tags.name)).size;

/** A river's center line as a strip of water. */
const ribbon = ([w, ...l]) => {
  const p = [], left = [], right = [];
  for (let i = 0; i < l.length; i += 2) p.push([l[i], l[i + 1]]);
  p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (-(b[1] - a[1]) / d) * w, y = ((b[0] - a[0]) / d) * w; left.push([Math.round(q[0] + x), Math.round(q[1] + y)]); right.push([Math.round(q[0] - x), Math.round(q[1] - y)]); });
  const r = tidy([...right, ...left.reverse()]);
  return r ? [r.flat()] : [];
};

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
/** A section with its courtyard cut out, so a hipped roof becomes one that slopes on each side. */
const yardRow = (t, ring, top, base) => {
  const row = rowOf(t, ring, top, base);
  if (row[2]) { row[2] = 5; row[3] = Math.min(row[3], 10); row[4] = slits(ring); }
  return row;
};
/** The same number from 0 to 1 every time for one building. */
const roll = (n, salt) => { const x = Math.sin((n % 100000) * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

/** Boxes around every park and wood, where trees are looked for. */
export function parksIn(map, center) {
  const { to } = project(center);
  return map.ground.filter((e) => e.type !== "node" && isGreen(e.tags ?? {})).map((e) => boxOf((e.geometry ?? e.members.flatMap((m) => m.geometry ?? [])).filter(Boolean).map(to))).filter((b) => Number.isFinite(b[0]));
}
/** An indoor arena is often mapped as a stadium. Nobody plays these under the open sky in a large one. A stadium whose map entry gives a roof that only a covered one has, such as U.S. Bank Stadium's gable, is covered too, whatever the sport. */
export const hasRoof = (t) => /^(dome|gabled|hipped|round)$/.test(t["roof:shape"] ?? "") || (/basketball|hockey|volleyball|handball/.test(t.sport ?? "") || (!t.sport && /\barena\b/i.test(t["name:en"] ?? t.name ?? ""))) && !/field_hockey|soccer|football|baseball|softball|athletics|rugby|cricket|tennis/.test(t.sport);
const HILLSIDE = /^(scrub|heath|grassland|shrubbery)$/;
const isGreen = (t) => t.natural === "wood" || t.natural === "scrub" || (t.leisure !== "stadium" && t.leisure !== "swimming_pool" && Boolean(t.leisure || t.landuse));

/** Whether the ground at a spot is a rock wall, steeper than about 48 degrees, where no tree stands. `up` takes half meters and gives meters. */
export const tooSteep = ([x, y], up) => Math.hypot(up([x + 20, y]) - up([x - 20, y]), up([x, y + 20]) - up([x, y - 20])) > 22;

/** Meters from the nearest road, plus two for each meter above the lowest ground. */
export function nearRoads(roads, up) {
  const CELL = 200, FAR = 15, seen = new Map(), queue = [];
  const key = (i, j) => i * 100003 + j;
  for (const l of roads) for (let i = 0; i + 1 < l.length; i++) { const [a, b] = [l[i], l[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / CELL)); for (let k = 0; k <= n; k++) { const c = Math.round((a[0] + ((b[0] - a[0]) * k) / n) / CELL), r = Math.round((a[1] + ((b[1] - a[1]) * k) / n) / CELL); if (!seen.has(key(c, r))) { seen.set(key(c, r), 0); queue.push([c, r]); } } }
  for (let q = 0; q < queue.length; q++) { const [i, j] = queue[q], d = seen.get(key(i, j)); if (d >= FAR) continue; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has(key(i + x, j + y))) { seen.set(key(i + x, j + y), d + 1); queue.push([i + x, j + y]); } }
  return ([x, y]) => ((seen.get(key(Math.round(x / CELL), Math.round(y / CELL))) ?? FAR * 2) * CELL) / 2 + 2 * up([x, y]);
}

/** A usual height for each kind and size of building, from those whose height is known. Mappers record towers first, so when the kind isn't known the lower quarter is a better guess than the middle. */
export function typicalBy(buildings, home) {
  const FLATS = /^(apartments|residential|dormitory)$/, sizeOf = (b) => (b.size < 250 ? 0 : b.size < 900 ? 1 : 2), lists = new Map(), add = (k, v) => (lists.get(k) ?? lists.set(k, []).get(k)).push(v);
  for (const b of buildings) { const [v, how] = heightOf(b.t, 0, home); if (!how) continue; const kind = b.t.building; add(`${kind} ${sizeOf(b)}`, v); add(kind, v); if (!FLATS.test(kind)) add(`any ${sizeOf(b)}`, v); }
  for (const l of lists.values()) l.sort((a, b) => a - b);
  const at = (k, part) => { const l = lists.get(k); return l?.length >= 20 ? Math.max(3.5, l[Math.floor(l.length * part)]) : null; };
  return (b) => { const kind = b.t.building, known = kind !== "yes" && (at(`${kind} ${sizeOf(b)}`, 0.5) ?? at(kind, 0.5)); return known || (at(`any ${sizeOf(b)}`, 0.25) ?? 6.5); };
}

/** Takes buildings off the map, with the sections that stand inside them. */
export function leaveOut(map, ids) {
  const lineOf = (b) => (b.geometry ?? b.members?.find((m) => m.role === "outer")?.geometry ?? []).filter(Boolean).map((q) => [q.lon, q.lat]);
  const out = new Set(ids), rings = map.buildings.filter((b) => out.has(b.type[0] + b.id)).map(lineOf).filter((r) => r.length > 3);
  map.buildings = map.buildings.filter((b) => !out.has(b.type[0] + b.id));
  map.parts = map.parts.filter((b) => { const line = lineOf(b); return line.length < 4 || !rings.some((r) => inside(middle(line), r)); });
}

/** Draws buildings mapped as construction when their completion has been confirmed since the map was last checked. */
export function includeCompleted(map, ids) {
  const wanted = new Set(ids);
  for (const b of map.buildings) {
    if (!wanted.has(b.type[0] + b.id) || !b.tags) continue;
    const t = b.tags;
    if (t.building !== "construction" && !t.construction) continue;
    b.tags = { ...t, building: t.construction && t.construction !== "yes" ? t.construction : "apartments" };
    delete b.tags.construction;
  }
}

/** `canopy` says whether a spot is under a treetop in the aerial photo. Without one, trees fill the mapped woods evenly. */
export function buildScene({ center, reach, kind, map, hills = null, bridges = [], models = [], planted = [], canopy = null, leafy = false, most = mostFor(reach), beyond = null, fame = {}, home, towers = false, more = [], looked = [], treeline = Infinity }) {
  const p = project(center), half = halfOf(reach), h = half * 2, far = reach * 2, known = knownBridges([...bridges, ...roadsOver(models)], p);
  const line = (g) => (g ?? []).filter(Boolean).map(p.to);
  // On a wide map people look from a few spots, given as [lat, lon], and not from the middle.
  const eyes = looked.map(([lat, lon]) => p.to({ lat, lon })), fromEyes = ([x, y]) => eyes.reduce((n, q) => Math.min(n, Math.hypot(q[0] - x, q[1] - y)), Infinity) / 2;
  const outers = (e) => (e.type === "way" ? [line(e.geometry)] : join(e.members.filter((m) => m.type === "way" && m.role !== "inner").map((m) => line(m.geometry)))).filter((c) => c.length > 3 && c[0][0] === c.at(-1)[0] && c[0][1] === c.at(-1)[1]).map((c) => c.slice(0, -1));
  const holes = (e) => (e.type === "way" ? [] : join(e.members.filter((m) => m.type === "way" && m.role === "inner").map((m) => line(m.geometry)))).filter((c) => c.length > 3).map((c) => c.slice(0, -1));
  const idOf = (e) => e.type[0] + e.id;

  const coasts = map.ground.filter((e) => e.tags?.natural === "coastline").map((e) => line(e.geometry)), land = landFrom(coasts, map.beyond ? h * BEYOND : h);
  // A mountain city by the sea. Past what the download holds of the coast, the heights alone say where the sea is.
  const craggy = Boolean(beyond), shores = beyond && map.beyond && land?.map((r) => [boxOf(r), insideOf(r)]);
  if (shores?.length) beyond = sinkSea(beyond, hills.low, (q) => (Math.max(...q.map(Math.abs)) > h * BEYOND ? null : shores.some(([b, on]) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3] && on(q))));

  // Buildings.
  let found = [];
  const supports = bridges.flatMap((b) => b.towers.map((q) => p.to({ lat: q.at[0], lon: q.at[1] })));
  // A contributed bridge brings its own towers. The map may draw them as supports, or as buildings named after the bridge.
  const isSupport = (e) => (e.tags?.["bridge:support"] || bridges.some((b) => e.tags?.name?.startsWith(b.name))) && supports.some((q) => Math.hypot(...middle(outers(e)[0] ?? [[1e9, 1e9]]).map((v, i) => v - q[i])) < 120);
  for (const e of map.buildings) {
    const t = e.tags ?? {};
    if (isSupport(e)) continue;
    if (/^(roof|no|ruins|construction)$/.test(t.building) || t.construction === "yes" || t.location === "underground") continue;
    const ring = tidy(simplify(outers(e).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0] ?? [], 0.7));
    if (!ring || area(ring) < 12) continue;
    const away = Math.hypot(...middle(ring));
    // The map is a square, like the ground it stands on.
    if (Math.max(...middle(ring).map(Math.abs)) > h * 0.985) continue;
    found.push({ id: idOf(e), n: e.id, t, official: e.official, middle: e.middle, ring: cut(ring, holes(e)), outer: ring, size: area(ring), away, box: boxOf(ring) });
  }
  // Some buildings are on the map twice, once as an outline and once as a group. The first one stays.
  const twins = new Map();
  found = found.filter((b) => {
    if (!b.t.name) return true;
    const same = twins.get(b.t.name) ?? [], c = middle(b.ring);
    if (same.some((o) => Math.hypot(c[0] - o.c[0], c[1] - o.c[1]) < 12 && Math.abs(o.size - b.size) < o.size * 0.2)) return false;
    twins.set(b.t.name, [...same, { c, size: b.size }]);
    return true;
  });
  const mapped = found.length;
  const dense = more.length > 0 || found.length > most * DENSE;
  let houses = [];
  if (dense) {
    // The largest and tallest stay themselves, and so does everything with a name of its own, or close to a well-known sight.
    const sights = [[0, 0], ...found.filter((b) => b.t.wikidata && (b.t.tourism === "attraction" || b.t.historic)).map((b) => middle(b.ring))];
    const worth = (b) => { const [x, y] = middle(b.ring), d = sights.reduce((n, q) => Math.min(n, Math.hypot(q[0] - x, q[1] - y)), Infinity); return b.t.name || b.t.wikidata ? Infinity : b.size * Math.max(1, (number(b.t.height) ?? 8) / 8) ** 1.5 * (1 + 3 * Math.exp(-((d / 500) ** 2))); };
    const rank = found.map((b) => [worth(b), b]).sort((a, b) => b[0] - a[0]).map(([, b]) => b), named = rank.findIndex((b) => !b.t.name && !b.t.wikidata);
    // Named buildings can use up the room, but large plain ones make the skyline too.
    houses = rank.slice(Math.max(most, named + Math.round(most / 4)));
    const joined = new Set(houses);
    found = found.filter((b) => !joined.has(b));
    // A landmark's own pieces go, because a joined block couldn't be taken away again.
    const gone = replacedBy(models);
    houses = houses.filter((b) => !gone.has(b.id));
    // Houses from the city's own file that the map doesn't have. They have no map id, so they are always joined.
    for (const [i, q] of more.entries()) {
      const ring = tidy(simplify(q.ring.map(([lon, lat]) => p.to({ lat, lon })), 0.7));
      if (ring && area(ring) >= 12 && Math.max(...middle(ring).map(Math.abs)) <= h * 0.985) houses.push({ id: 0, n: i, t: q.m ? { height: String(q.m) } : {}, ring, size: area(ring), box: boxOf(ring) });
    }
  } else if (found.length > most) {
    // In a city split by water, the shore the map is centered on stays fullest. Elsewhere, small and far goes first.
    const home = land?.length > 1 ? land.find((r) => inside([0, 0], r)) : null, box = home && boxOf(home);
    const across = (b) => { if (!home) return false; const [x, y] = middle(b.ring); return !(x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && inside([x, y], home)); };
    // Note: keep focus spots well covered even across canals or islands.
    const nearEye = (b) => eyes.length > 0 && fromEyes(middle(b.ring)) <= 1400;
    const loose = found.filter((b) => !b.t.name && !b.t.wikidata).map((b) => ({ b, across: !eyes.length && across(b) })).filter(({ b, across }) => across || (eyes.length ? fromEyes(middle(b.ring)) > 1400 : b.away > far * 0.4));
    // The streets around a famous sight on another shore stay too, so it doesn't stand alone.
    const sights = found.filter((b) => (b.t.wikidata || b.t["building"] === "stadium") && (b.t.tourism === "attraction" || b.t.historic || (/^stadium$/.test(b.t.building) && b.size > 8000))).map((b) => middle(b.ring));
    const around = (b) => { const [x, y] = middle(b.ring); return sights.some((q) => Math.hypot(q[0] - x, q[1] - y) < 1600); };
    const worth = ({ b, across }) => (b.size * Math.max(1, (number(b.t.height) ?? 8) / 12)) / (across && !around(b) ? 1 + 3 * (b.away / far) ** 2 : 0.1) / (eyes.length ? 1 + (fromEyes(middle(b.ring)) / 4000) ** 2 : 1);
    const drop = new Set(loose.map((l) => [worth(l), l.b]).sort((a, b) => a[0] - b[0]).slice(0, found.length - most).map(([, b]) => b));
    found = found.filter((b) => !drop.has(b));
  }
  // Buildings with no recorded height get the usual one for their size here, never a made-up exact number.
  // In a park, mappers count the floors of hotels first, so a few known heights say little about the rest.
  const bands = [[0, 250, 6.5], [250, 900, 9], [900, Infinity, 12]].map(([lo, hi, usual]) => {
    const these = [...found, ...houses].filter((b) => b.size >= lo && b.size < hi), known = these.map((b) => heightOf(b.t, 0, home)).filter(([, how]) => how).map(([v]) => v);
    return [hi, known.length >= 20 && !(kind === "park" && known.length < these.length * 0.05) ? Math.max(3.5, median(known)) : usual];
  });
  const typical = towers ? typicalBy([...found, ...houses], home) : null, parks = towers ? map.ground.filter((e) => /^(park|garden|pitch)$/.test(e.tags?.leisure ?? "")).flatMap(outers).map((r) => [boxOf(r), insideOf(r)]) : [];
  const inPark = ([x, y]) => parks.some(([b, r]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && r([x, y]));
  for (const b of [...found, ...houses]) [b.height, b.how] = heightOf(b.t, (typical ? (b.size < 900 && inPark(middle(b.ring)) ? 4.5 : typical(b)) : bands.find(([hi]) => b.size < hi)[1]) * (0.85 + 0.3 * roll(b.n, 1)), home);
  // Remains that nobody measured are low walls. In Rome, 343 of them stood as tall as the houses around.
  for (const b of found) if (!b.how && isRuin(b.t)) b.height = 3 + 2 * roll(b.n, 1);
  // Huts above the tree line are one low story, to stand against wind and snow.
  if (hills && treeline < Infinity) { const high = groundFrom(hills); for (const b of found) if (!b.how && high(middle(b.ring)) + hills.low > treeline) b.height = 3.6 + 0.8 * roll(b.n, 1); }
  for (const b of found) if (BOAT.test(b.t.building)) { b.official = null; if (!number(b.t.height)) [b.height, b.how] = [b.t.leisure === "marina" ? 2.5 : 5.5, 0]; }
  // A roof measured at its middle is right for the shape, but its top is higher when it isn't flat, so the panel doesn't give it.
  for (const b of found) if (b.middle && (solemn(b.t) || ROOFS[b.t["roof:shape"]])) b.typical = true;
  for (const b of found) b.pieces = solemn(b.t) || ROOFS[b.t["roof:shape"]] ? [] : piecesOf(b);
  const joined = sharedWalls(found.flatMap((b) => (b.pieces.length ? b.pieces : [b])));
  for (const b of found) if (b.official) {
    // Official heights stop at the gutter, so the roof above it is a typical one.
    if (b.how < 2) { b.height = b.official.eaves; b.how = 2; b.typical = true; }
    b.row = ROOFS[b.t["roof:shape"]] || (solemn(b.t) && !b.official.church) ? null : roofRow(b, joined, roll(b.n, 6));
    // A church keeps its bare walls under such a roof.
    if (b.row && b.official.church) { b.row[5] = 3; b.row[6] ||= STONE; }
    if (b.row && b.typical) b.height = b.row[0] / 2;
  }

  // Where there is room for every house, each keeps its own outline.
  const single = houses.length > 0 && found.length + houses.length <= most;
  const blocks = single ? houses.map(({ ring, height }) => ({ ring, height, houses: 1 })) : houses.length ? mergeHouses(houses, map.ground.filter((e) => e.type === "way" && ROADS[e.tags?.highway] && e.tags.tunnel !== "yes").map((e) => line(e.geometry)), h, most, hills ? groundFrom(hills) : null) : [];

  // Some mappers say in a note that they drew a section from Google's pictures. Nothing here may come from those.
  const closed = (t) => Object.entries(t).some(([k, v]) => /^(note|source|description|comment)/.test(k) && /google/i.test(v));
  // Real sections: setbacks, towers, domes and spires.
  const pieces = map.parts.flatMap((e) => {
    const t = e.tags ?? {}, whole = tidy(outers(e)[0] ?? []), yards = whole ? holes(e) : [], ring = whole && cut(whole, yards);
    if (!ring || area(ring) < 1.5 || t["building:part"] === "no" || isSupport(e)) return [];
    const [top, how] = heightOf(t, 0, home), base = number(t.min_height) ?? (number(t["building:min_level"]) ?? 0) * 3.4;
    return how && top - base >= 0.4 ? [{ ring, box: boxOf(ring), size: area(ring), top, base, row: ring.length > whole.length ? yardRow(t, ring, top, base) : rowOf(t, ring, top, base), closed: closed(t), typical: e.typical, used: false }] : [];
  });
  // A section around a courtyard slopes on every side, which a plain hip roof can't show.
  const CELL = 400, grid = new Map();
  for (const q of pieces) for (let i = Math.floor(q.box[0] / CELL); i <= Math.floor(q.box[2] / CELL); i++) for (let j = Math.floor(q.box[1] / CELL); j <= Math.floor(q.box[3] / CELL); j++) { const c = `${i},${j}`; if (!grid.has(c)) grid.set(c, []); grid.get(c).push(q); }
  const nearby = (box) => { const s = new Set(); for (let i = Math.floor(box[0] / CELL); i <= Math.floor(box[2] / CELL); i++) for (let j = Math.floor(box[1] / CELL); j <= Math.floor(box[3] / CELL); j++) for (const q of grid.get(`${i},${j}`) ?? []) s.add(q); return [...s]; };

  const replaced = replacedBy(models), wings = new Map(models.filter((m) => m.partly).map((m) => [m.building, coverOf(m, center)]));
  const buildings = [], parts = [], facts = {}, stadiums = [];
  let group = 0;
  let recorded = 0, floors = 0;
  for (const b of found) {
    const { id, t, ring, box } = b;
    if (b.how === 2) recorded++; else if (b.how === 1) floors++;
    const about = { name: t["name:en"] ?? t.name, height: b.how && !b.typical ? Math.round(b.height * 10) / 10 : undefined, year: t.start_date, architect: t.architect, use: t.building !== "yes" ? t.building : t.amenity ?? t.tourism ?? t.office, website: t.website, wikidata: t.wikidata };
    if (about.name || about.year || about.wikidata) facts[id] = Object.fromEntries(Object.entries(about).filter(([, v]) => v !== undefined));
    // A contributed model stands here instead.
    if (replaced.has(id)) continue;
    if ((t.building === "stadium" || t.leisure === "stadium") && !hasRoof(t) && b.size > 8000) { /* The viewer cuts the field out itself, so a stadium mapped as a ring needs only its outside. */ stadiums.push([Math.round(b.how && b.height >= 16 ? b.height : 26), ...b.outer.flat()]); continue; }
    let mine = pieces.length ? nearby(box).filter((q) => {
      if (q.used || q.box[0] > box[2] || q.box[2] < box[0] || q.box[1] > box[3] || q.box[3] < box[1]) return false;
      const c = middle(q.ring), pts = q.ring.map(([x, y]) => [x + (c[0] - x) * 0.06, y + (c[1] - y) * 0.06]);
      return pts.filter((v) => inside(v, ring)).length >= pts.length * 0.6;
    }) : [];
    // The other sections of such a building are usually the same mapper's work, so its plain outline is used.
    if (mine.some((m) => m.closed)) { for (const m of mine) m.used = true; mine = []; }
    let whole = false;
    // Sections where a contributed model of one wing stands are left out.
    const wing = wings.get(id);
    if (wing) mine = mine.filter((q) => { const c = middle(q.ring); return [c, ...q.ring.map(([x, y]) => [(x + c[0]) / 2, (y + c[1]) / 2])].filter(wing).length < q.ring.length / 2; });
    group++;
    if (mine.length) {
      // The plain block goes only if its sections cover most of the ground it stood on.
      let all = 0, covered = 0;
      for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
        const q = [box[0] + ((i + 0.5) / 20) * (box[2] - box[0]), box[1] + ((j + 0.5) / 20) * (box[3] - box[1])];
        if (!inside(q, ring)) continue;
        all++;
        if (mine.some((m) => (m.base < 6 || m.row[3] > 120) && inside(q, m.ring))) covered++;
      }
      whole = covered >= all * 0.65;
      for (const m of mine) { m.used = true; if (solemn(t) && !m.row[5]) { m.row[5] = 3; m.row[6] ||= STONE; } if (whole || wing || m.top > b.height + 1) parts.push([...m.row, group, id, ...m.ring.flat()]); }
      // A typical roof on top is no recorded height.
      if (whole) { const top = mine.reduce((a, m) => (m.top > a.top ? m : a)); if (facts[id] && !top.typical) facts[id].height = Math.round(top.top * 10) / 10; }
    }
    if (whole || wing) continue;
    if (b.pieces.length) { for (const q of b.pieces) parts.push([...(roofRow(q, joined, roll(b.n, 6)) ?? [Math.round(q.official.eaves * 2), 0, 0, 0, 0, 4, STONE, ""]), group, id, ...q.ring.flat()]); continue; }
    const under = b.how ? underside(t, b.height) : 0, row = under ? rowOf(t, ring, b.height, under) : b.row ?? rowOf(t, ring, b.height);
    // A recorded roof or color is worth drawing even without sections.
    if (under || row[2] || row[6] || row[7]) parts.push([...row, group, id, ...ring.flat()]);
    else buildings.push([id, Math.round(b.height * 2), ...ring.flat()]);
  }

  // Blocks of small houses have no map id, because each stands for several.
  const joinedFrom = buildings.length;
  for (const b of blocks) buildings.push([0, Math.round(b.height * 2), ...b.ring.flat()]);

  // Ground.
  const roads = [], green = [], slopes = [], woods = [], water = [], islands = [], piers = [], drivable = [], mappedTrees = [], peaks = [], streams = [], flows = [];
  const put = (list, e, least) => { for (const r of outers(e)) { const c = clip(simplify(tidy(r) ?? [], 1.5), h); if (c && area(c) > least) list.push(c); } };
  for (const e of map.ground) {
    const t = e.tags ?? {};
    if (e.type === "node") {
      const at = p.to(e);
      if (Math.max(...at.map(Math.abs)) > h) continue;
      if (t.natural === "tree") mappedTrees.push([...at, Math.min(30, Math.max(3, number(t.height) ?? 6 + 5 * roll(e.id, 2)))]);
      else if (t.natural === "peak" && t.name) peaks.push([t["name:en"] ?? t.name, ...at, Math.round(number(t.ele) ?? 0), fame[t.wikidata] ?? 0]);
    } else if (t.natural === "coastline") continue;
    else if (t.natural === "water") { if (t.intermittent !== "yes") { put(water, e, 60); for (const r of holes(e)) { const c = clip(tidy(r) ?? [], h); if (c && area(c) > 300) islands.push(c); } } }
    else if (t.leisure === "swimming_pool") { if (t.location !== "indoor" && t.location !== "roof" && t.covered !== "yes") put(water, e, 150); }
    else if (t.natural === "wood" || t.landuse === "forest") put(woods, e, 200);
    else if (t.leisure === "stadium") continue;
    else if (t.leisure || t.landuse) put(green, e, 80);
    else if (leafy && t.natural === "scrub") put(woods, e, 1600);
    else if (HILLSIDE.test(t.natural ?? "")) put(slopes, e, 80);
    else if (t.man_made === "pier") put(piers, e, 20);
    else if (t.waterway) { if (t.tunnel) continue; if (kind === "park") flows.push(line(e.geometry)); const w = number(t.width) ?? (t.waterway === "river" ? 12 : 2.5); if (w > 5 || kind === "park") for (const l of clipLine(line(e.geometry), h)) streams.push([w, ...simplify(l, 2).flat()]); }
    else if (t.highway && isOpen(e, known, p) && t.area !== "yes") { const w = ROADS[t.highway] ?? PATHS[t.highway]; if (ROADS[t.highway]) { drivable.push(e); continue; } for (const l of clipLine(line(e.geometry), h)) roads.push([w, ...simplify(l, 1.2).flat()]); }
  }
  // Where a river meets the sea the map often draws it twice. The sea already shows outside the land, so only water inside the land is kept.
  const dry = (land ?? []).map((r) => [boxOf(r), r]), onLand = (q) => !land || dry.some(([b, r]) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3] && inside(q, r));
  if (land) {
    for (let i = water.length - 1; i >= 0; i--) {
      const [x0, y0, x1, y1] = boxOf(water[i]);
      let all = 0, ashore = 0;
      for (let a = 0; a < 24; a++) for (let b = 0; b < 24; b++) { const q = [x0 + ((a + 0.5) / 24) * (x1 - x0), y0 + ((b + 0.5) / 24) * (y1 - y0)]; if (inside(q, water[i])) { all++; if (onLand(q)) ashore++; } }
      if (all && ashore < all / 2) water.splice(i, 1);
    }
  }
  // A river drawn as an area, or one that is part of the sea, doesn't also need its center line.
  const wet = water.map((r) => [boxOf(r), insideOf(r)]), isWet = (q) => wet.some(([b, r]) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3] && r(q)), wetAt = (q) => isWet(q) || !onLand(q);
  const rivers = streams.filter(([, ...l]) => { const m = Math.floor(l.length / 4) * 2; return !wetAt([l[m], l[m + 1]]); });

  // Every road's height, worked out from what it crosses.
  const up = groundFrom(hills);
  const twice = (f) => ([x, y]) => f([x * 2, y * 2]), solved = levels(drivable, { to: (q) => p.to(q).map((v) => v / 2), ground: twice(up), wet: twice(wetAt), known, seen: heightsAlong(models, p) });
  const { roads: paved, decks, banks, posts } = layOut(solved, { wet: twice(wetAt), h, clip: clipLine, simplify, held: heldBy(models, p) });
  roads.push(...paved);
  /** The raised road nearest a point in half meters. */
  const heightAt = (q, within = 60) => { let best = within, v = null; for (const [, ...f] of decks) for (let i = 0; i < f.length; i += 3) { const d = Math.hypot(q[0] - f[i], q[1] - f[i + 1]); if (d < best) [best, v] = [d, f[i + 2] / 2]; } return v; };
  const deckColors = decks.map(() => ""), beams = [];
  for (const b of bridges) {
    const made = shapeBridge(b, center, heightAt);
    beams.push(...made.beams);
    for (const c of made.cables) { decks.push(c); deckColors.push(b.color); }
  }

  const shapes = models.map((m) => placeModel(m, center, up));
  const falls = hills && kind === "park" ? fallsFrom(map.ground.filter((e) => e.type === "node" && e.tags?.waterway === "waterfall"), flows.filter((f) => f.length > 1), { to: p.to, ground: up, h, fame }) : [];

  // The map often names only one part of a landmark, or gives the height of its lowest roof.
  for (const m of models) {
    const f = (facts[m.building] = { ...facts[m.building], name: m.name }), tall = Math.max(...cornersOf(m).map((c) => c[1])) / 10;
    if (f.height && Math.abs(f.height - tall) > tall * 0.1) delete f.height;
  }

  // Trees: the mapped ones, then typical ones where the photo or the map shows woods and parks.
  const told = houses.filter((b) => b.how === 2).length;
  const counts = single ? { drawn: found.length + houses.length, recorded: recorded + told, guessed: found.length - recorded - floors + houses.length - told } : houses.length ? { joined: houses.length, blocks: blocks.length } : {};
  const taken = new Set(), spot = (x, y) => `${Math.round(x / 12)},${Math.round(y / 12)}`;
  const mark = (x, y, r) => { for (let i = -r; i <= r; i += 10) for (let j = -r; j <= r; j += 10) taken.add(spot(x + i, y + j)); };
  for (const [w, ...l] of roads) if (w > 3) for (let i = 0; i + 3 < l.length; i += 2) { const d = Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); for (let s = 0; s <= d; s += 10) mark(l[i] + ((l[i + 2] - l[i]) * s) / (d || 1), l[i + 1] + ((l[i + 3] - l[i + 1]) * s) / (d || 1), w + 4); }
  for (const [w, ...l] of decks) if (w > 3) for (let i = 0; i + 5 < l.length; i += 3) { const d = Math.hypot(l[i + 3] - l[i], l[i + 4] - l[i + 1]); for (let s = 0; s <= d; s += 10) mark(l[i] + ((l[i + 3] - l[i]) * s) / (d || 1), l[i + 1] + ((l[i + 4] - l[i + 1]) * s) / (d || 1), w + 4); }
  // Real trees near the center first, and never more than a phone can draw.
  const fromMap = mappedTrees.length;
  for (const t of planted) { const at = p.to(t); if (Math.max(...at.map(Math.abs)) <= h) mappedTrees.push([...at, t.tall]); }
  // The city's list and the map often hold the same tree.
  if (planted.length) { const seen = new Set(); for (let i = mappedTrees.length - 1; i >= 0; i--) { const k = spot(mappedTrees[i][0], mappedTrees[i][1]); if (i < fromMap && seen.has(k)) mappedTrees.splice(i, 1); else seen.add(k); } }
  if (planted.length) mappedTrees.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
  const trees = (craggy && hills ? mappedTrees.filter((q) => !tooSteep(q, up)) : mappedTrees).slice(0, 40000);
  for (const [x, y] of trees) taken.add(spot(x, y));
  const spread = (rings, apart, tall, room) => {
    const total = rings.reduce((s, r) => s + area(r), 0), step = Math.max(apart, Math.sqrt(total / Math.max(1, room))) * 2;
    let n = 1;
    for (const r of rings) {
      const [x0, y0, x1, y1] = boxOf(r);
      for (let x = x0; x < x1; x += step) for (let y = y0; y < y1; y += step) {
        n++;
        const q = [Math.round(x + roll(n, 3) * step), Math.round(y + roll(n, 4) * step)];
        if (inside(q, r) && !taken.has(spot(...q)) && !wetAt(q) && !(craggy && tooSteep(q, up))) trees.push([...q, tall * (0.65 + 0.6 * roll(n, 5))]);
      }
    }
  };
  // Trees never grow through a building.
  for (const b of [...found, ...blocks.map((b) => ({ box: boxOf(b.ring) }))]) for (let x = b.box[0]; x <= b.box[2]; x += 10) for (let y = b.box[1]; y <= b.box[3]; y += 10) taken.add(spot(x, y));
  if (canopy) {
    // Under every treetop in the photo, so lawns, ballfields and paths stay open.
    const APART = 15, spots = new Map();
    for (const r of [...woods, ...green]) {
      const [x0, y0, x1, y1] = boxOf(r).map((v) => Math.floor(v / APART)), holds = insideOf(r);
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
        const n = i * 7919 + j, q = [Math.round((i + 0.15 + 0.7 * roll(n, 3)) * APART), Math.round((j + 0.15 + 0.7 * roll(n, 4)) * APART)];
        if (!spots.has(n) && canopy(q) && !taken.has(spot(...q)) && holds(q) && !isWet(q)) spots.set(n, [...q, (kind === "park" ? 19 : 13) * (0.65 + 0.6 * roll(n, 5))]);
      }
    }
    // When there are too many to draw, they thin out little by little away from the center. A hard edge left large woods and cemeteries 3 km out almost bare.
    // A park's own order is by how far a tree is from a road, and how far above the valley, because that is where people look from.
    const rank = kind === "park" && drivable.length ? nearRoads(drivable.map((e) => line(e.geometry)), up) : null;
    if (rank) {
      const all = [...spots.values()].filter((q) => !tooSteep(q, up)).map((q) => [rank(q), q]).sort((a, b) => a[0] - b[0]);
      for (const [, q] of all.slice(0, FOREST)) trees.push(q);
      counts.canopy = spots.size;
    }
    const all = rank ? [] : [...spots].map(([n, q]) => [-Math.log(1 - roll(n, 7)) * (1 + (Math.hypot(q[0], q[1]) / 4000) ** 3), q]);
    if (all.length > CANOPY) all.sort((a, b) => a[0] - b[0]);
    for (const [, q] of all.slice(0, CANOPY)) trees.push(q);
    counts.canopy ??= spots.size;
  } else if (eyes.length) {
    // Forest covers more of a wide map than can be drawn, so it is full where people look from and thins out from there.
    const APART = 24, spots = new Map();
    for (const r of woods) {
      const [x0, y0, x1, y1] = boxOf(r).map((v) => Math.floor(v / APART)), holds = insideOf(r);
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
        const n = i * 7919 + j;
        if (spots.has(n)) continue;
        const q = [Math.round((i + 0.15 + 0.7 * roll(n, 3)) * APART), Math.round((j + 0.15 + 0.7 * roll(n, 4)) * APART)], key = -Math.log(1 - roll(n, 7)) * (1 + (fromEyes(q) / 1200) ** 2);
        if (key < 12 && holds(q) && !taken.has(spot(...q)) && !wetAt(q) && !tooSteep(q, up) && up(q) + (hills?.low ?? 0) < treeline) spots.set(n, [key, ...q, 19 * (0.65 + 0.6 * roll(n, 5))]);
      }
    }
    for (const [, ...q] of [...spots.values()].sort((a, b) => a[0] - b[0]).slice(0, FOREST)) trees.push(q);
  } else {
    spread(woods, 7, kind === "park" ? 19 : 12, 45000);
    if (kind !== "park") spread(green, 22, 9, 9000);
  }
  const list = new Int16Array(trees.length * 3);
  trees.forEach(([x, y, t], i) => list.set([x, y, Math.round(t * 10)], i * 3));

  const flat = (rings) => rings.map((r) => r.flat());
  return {
    scene: { reach, buildings, ...(blocks.length && { joinedFrom }), parts, stadiums, roads, green: flat([...woods, ...slopes, ...fewLawns(green, woods.length + slopes.length)]), water: [...flat(water), ...rivers.flatMap(ribbon)], islands: flat(islands), land: land ? flat(land) : [], piers: flat(piers), ...(hills && { hills }), ...(beyond && { beyond }), ...(falls.length && { falls }), ...(decks.length && { decks, deckColors }), ...(banks.length && { banks }), ...(posts.length && { posts }), ...(beams.length && { beams }), ...(shapes.length && { models: shapes }), ...(peaks.length && { peaks: peaks.sort((a, b) => b[4] - a[4] || b[3] - a[3]) }) },
    half,
    facts,
    trees: Buffer.from(list.buffer),
    counts: { mapped, drawn: found.length, recorded, floors, guessed: found.length - recorded - floors, sections: parts.length, bridges: decks.length, trees: trees.length, mappedTrees: mappedTrees.length, ...counts },
  };
}
