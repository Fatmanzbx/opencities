// Turns open map data into one scene file: buildings with their permanent map IDs, streets, water, parks and trees.
import { area, boxOf, inside, middle, project, simplify, tidy } from "./geo.mjs";
import { overpass } from "./net.mjs";
import { heightOf, number, rowOf } from "./sections.mjs";
import { clip, clipLine, join, landFrom } from "./shapes.mjs";

const ROADS = { motorway: 16, trunk: 14, primary: 13, secondary: 11, tertiary: 9, residential: 6, unclassified: 6, living_street: 5, pedestrian: 5, motorway_link: 7, trunk_link: 7, primary_link: 7 };
const PATHS = { path: 1.6, footway: 1.6, track: 2.6, cycleway: 2 };
/** The most buildings a map draws. Past this, the smallest ones far from the center are left out. */
export const MOST = 26000;

export async function readMap(center, reach, kind) {
  const p = project(center), k = reach * 2.2, a = p.from([-k, -k]), b = p.from([k, k]), box = `(${[a.lat, a.lon, b.lat, b.lon].map((n) => n.toFixed(5)).join(",")})`;
  const ask = (parts) => overpass(`[out:json][timeout:180][maxsize:1000000000];(${parts.map((q) => `${q}${box};`).join("")});out body geom;`);
  const roads = Object.keys(ROADS).concat(kind === "park" ? Object.keys(PATHS) : []).join("|");
  // One question at a time, as the free service asks.
  const buildings = await ask(['way["building"]', 'relation["building"]']);
  const parts = await ask(['way["building:part"]', 'relation["building:part"]']);
  const ground = await ask([`way["highway"~"^(${roads})$"]`, 'way["natural"~"^(water|wood|coastline)$"]', 'relation["natural"~"^(water|wood)$"]', 'way["landuse"~"^(forest|grass|recreation_ground|cemetery|meadow)$"]', 'relation["landuse"="forest"]', 'way["leisure"~"^(park|golf_course|garden|pitch|stadium)$"]', 'relation["leisure"~"^(park|golf_course|stadium)$"]', 'way["man_made"="pier"]', 'way["waterway"~"^(river|stream)$"]', 'node["natural"~"^(tree|peak)$"]', 'way["amenity"~"^(university|college)$"]', 'relation["amenity"~"^(university|college)$"]', 'node["amenity"~"^(university|college)$"]']);
  return { buildings, parts, ground };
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
/** The same number from 0 to 1 every time for one building. */
const roll = (n, salt) => { const x = Math.sin((n % 100000) * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

export function buildScene({ center, reach, kind, map }) {
  const p = project(center), half = Math.round(reach * 1.05), h = half * 2, far = reach * 2;
  const line = (g) => (g ?? []).filter(Boolean).map(p.to);
  const outers = (e) => (e.type === "way" ? [line(e.geometry)] : join(e.members.filter((m) => m.type === "way" && m.role !== "inner").map((m) => line(m.geometry)))).filter((c) => c.length > 3 && c[0][0] === c.at(-1)[0] && c[0][1] === c.at(-1)[1]).map((c) => c.slice(0, -1));
  const holes = (e) => (e.type === "way" ? [] : join(e.members.filter((m) => m.type === "way" && m.role === "inner").map((m) => line(m.geometry)))).filter((c) => c.length > 3).map((c) => c.slice(0, -1));
  const idOf = (e) => e.type[0] + e.id;

  // Buildings.
  let found = [];
  for (const e of map.buildings) {
    const t = e.tags ?? {};
    if (/^(roof|no|ruins|construction)$/.test(t.building) || t.location === "underground") continue;
    const ring = tidy(simplify(outers(e).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0] ?? [], 0.7));
    if (!ring || area(ring) < 12) continue;
    const away = Math.hypot(...middle(ring));
    if (away > far) continue;
    found.push({ id: idOf(e), n: e.id, t, ring, size: area(ring), away, box: boxOf(ring) });
  }
  const mapped = found.length;
  if (found.length > MOST) {
    const drop = new Set(found.filter((b) => b.away > far * 0.4 && !b.t.name).sort((a, b) => a.size - b.size).slice(0, found.length - MOST));
    found = found.filter((b) => !drop.has(b));
  }
  // Buildings with no recorded height get the usual one for their size here, never a made-up exact number.
  const bands = [[0, 250, 6.5], [250, 900, 9], [900, Infinity, 12]].map(([lo, hi, usual]) => {
    const known = found.filter((b) => b.size >= lo && b.size < hi).map((b) => heightOf(b.t, 0)).filter(([, how]) => how).map(([v]) => v);
    return [hi, known.length >= 20 ? Math.max(3.5, median(known)) : usual];
  });
  for (const b of found) [b.height, b.how] = heightOf(b.t, bands.find(([hi]) => b.size < hi)[1] * (0.85 + 0.3 * roll(b.n, 1)));

  // Real sections: setbacks, towers, domes and spires.
  const pieces = map.parts.flatMap((e) => {
    const t = e.tags ?? {}, ring = tidy(outers(e)[0] ?? []);
    if (!ring || area(ring) < 1.5 || t["building:part"] === "no") return [];
    const [top, how] = heightOf(t, 0), base = number(t.min_height) ?? (number(t["building:min_level"]) ?? 0) * 3.4;
    return how && top - base >= 0.4 ? [{ ring, box: boxOf(ring), size: area(ring), top, base, row: rowOf(t, ring, top, base), used: false }] : [];
  });
  const CELL = 400, grid = new Map();
  for (const q of pieces) for (let i = Math.floor(q.box[0] / CELL); i <= Math.floor(q.box[2] / CELL); i++) for (let j = Math.floor(q.box[1] / CELL); j <= Math.floor(q.box[3] / CELL); j++) { const c = `${i},${j}`; if (!grid.has(c)) grid.set(c, []); grid.get(c).push(q); }
  const nearby = (box) => { const s = new Set(); for (let i = Math.floor(box[0] / CELL); i <= Math.floor(box[2] / CELL); i++) for (let j = Math.floor(box[1] / CELL); j <= Math.floor(box[3] / CELL); j++) for (const q of grid.get(`${i},${j}`) ?? []) s.add(q); return [...s]; };

  const buildings = [], parts = [], facts = {}, stadiums = [];
  let group = 0;
  let recorded = 0, floors = 0;
  for (const b of found) {
    const { id, t, ring, box } = b;
    if (b.how === 2) recorded++; else if (b.how === 1) floors++;
    const about = { name: t["name:en"] ?? t.name, height: b.how ? Math.round(b.height * 10) / 10 : undefined, floors: number(t["building:levels"]) ?? undefined, year: t.start_date, architect: t.architect, use: t.building !== "yes" ? t.building : t.amenity ?? t.tourism ?? t.office, website: t.website, wikidata: t.wikidata };
    if (about.name || about.year || about.wikidata) facts[id] = Object.fromEntries(Object.entries(about).filter(([, v]) => v !== undefined));
    if ((t.building === "stadium" || t.leisure === "stadium") && b.size > 8000) { stadiums.push([Math.round(Math.max(16, b.how ? b.height : 26)), ...ring.flat()]); continue; }
    const mine = pieces.length ? nearby(box).filter((q) => {
      if (q.used || q.box[0] > box[2] || q.box[2] < box[0] || q.box[1] > box[3] || q.box[3] < box[1]) return false;
      const c = middle(q.ring), pts = q.ring.map(([x, y]) => [x + (c[0] - x) * 0.06, y + (c[1] - y) * 0.06]);
      return pts.filter((v) => inside(v, ring)).length >= pts.length * 0.6;
    }) : [];
    let whole = false;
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
      for (const m of mine) { m.used = true; if (whole || m.top > b.height + 1) parts.push([...m.row, group, id, ...m.ring.flat()]); }
      if (whole) { const top = Math.max(...mine.map((m) => m.top)); if (facts[id]) facts[id].height = Math.round(top * 10) / 10; }
    }
    if (whole) continue;
    const row = rowOf(t, ring, b.height);
    // A recorded roof or color is worth drawing even without sections.
    if (row[2] || row[6] || row[7]) parts.push([...row, group, id, ...ring.flat()]);
    else buildings.push([id, Math.round(b.height * 2), ...ring.flat()]);
  }

  // Ground.
  const roads = [], green = [], woods = [], water = [], islands = [], piers = [], coasts = [], mappedTrees = [], peaks = [], streams = [];
  const put = (list, e, least) => { for (const r of outers(e)) { const c = clip(simplify(tidy(r) ?? [], 1.5), h); if (c && area(c) > least) list.push(c); } };
  for (const e of map.ground) {
    const t = e.tags ?? {};
    if (e.type === "node") {
      const at = p.to(e);
      if (Math.max(...at.map(Math.abs)) > h) continue;
      if (t.natural === "tree") mappedTrees.push([...at, Math.min(30, Math.max(3, number(t.height) ?? 6 + 5 * roll(e.id, 2)))]);
      else if (t.natural === "peak" && t.name) peaks.push([t["name:en"] ?? t.name, ...at, Math.round(number(t.ele) ?? 0)]);
    } else if (t.natural === "coastline") coasts.push(line(e.geometry));
    else if (t.natural === "water") { if (t.intermittent !== "yes") { put(water, e, 60); for (const r of holes(e)) { const c = clip(tidy(r) ?? [], h); if (c && area(c) > 300) islands.push(c); } } }
    else if (t.natural === "wood" || t.landuse === "forest") put(woods, e, 200);
    else if (t.leisure === "stadium") continue;
    else if (t.leisure || t.landuse) put(green, e, 80);
    else if (t.man_made === "pier") put(piers, e, 20);
    else if (t.waterway) { if (t.tunnel) continue; const w = number(t.width) ?? (t.waterway === "river" ? 12 : 2.5); if (w > 5 || kind === "park") for (const l of clipLine(line(e.geometry), h)) streams.push([w, ...simplify(l, 2).flat()]); }
    else if (t.highway && !t.tunnel && t.area !== "yes") { const w = ROADS[t.highway] ?? PATHS[t.highway]; for (const l of clipLine(line(e.geometry), h)) roads.push([w, ...simplify(l, 1.2).flat()]); }
  }
  // A river drawn as an area doesn't also need its center line.
  const wet = water.map((r) => [boxOf(r), r]), isWet = (q) => wet.some(([b, r]) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3] && inside(q, r));
  const rivers = streams.filter(([, ...l]) => { const m = Math.floor(l.length / 4) * 2; return !isWet([l[m], l[m + 1]]); });
  const land = landFrom(coasts, h);

  // Trees: the mapped ones, then typical ones spread through mapped woods and parks.
  const taken = new Set(), spot = (x, y) => `${Math.round(x / 12)},${Math.round(y / 12)}`;
  const mark = (x, y, r) => { for (let i = -r; i <= r; i += 10) for (let j = -r; j <= r; j += 10) taken.add(spot(x + i, y + j)); };
  for (const [w, ...l] of roads) if (w > 3) for (let i = 0; i + 3 < l.length; i += 2) { const d = Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); for (let s = 0; s <= d; s += 10) mark(l[i] + ((l[i + 2] - l[i]) * s) / (d || 1), l[i + 1] + ((l[i + 3] - l[i + 1]) * s) / (d || 1), w + 4); }
  const trees = mappedTrees.slice(0, 40000);
  const spread = (rings, apart, tall, room) => {
    const total = rings.reduce((s, r) => s + area(r), 0), step = Math.max(apart, Math.sqrt(total / Math.max(1, room))) * 2;
    let n = 1;
    for (const r of rings) {
      const [x0, y0, x1, y1] = boxOf(r);
      for (let x = x0; x < x1; x += step) for (let y = y0; y < y1; y += step) {
        n++;
        const q = [Math.round(x + roll(n, 3) * step), Math.round(y + roll(n, 4) * step)];
        if (inside(q, r) && !taken.has(spot(...q)) && !isWet(q)) trees.push([...q, tall * (0.65 + 0.6 * roll(n, 5))]);
      }
    }
  };
  // Trees never grow through a building.
  for (const b of found) for (let x = b.box[0]; x <= b.box[2]; x += 10) for (let y = b.box[1]; y <= b.box[3]; y += 10) taken.add(spot(x, y));
  spread(woods, 7, kind === "park" ? 19 : 12, 45000);
  if (kind !== "park") spread(green, 22, 9, 9000);
  const list = new Int16Array(trees.length * 3);
  trees.forEach(([x, y, t], i) => list.set([x, y, Math.round(t * 10)], i * 3));

  const flat = (rings) => rings.map((r) => r.flat());
  return {
    scene: { reach, buildings, parts, stadiums, roads, green: flat([...woods, ...green]), water: [...flat(water), ...rivers.flatMap(ribbon)], islands: flat(islands), land: land ? flat(land) : [], piers: flat(piers), ...(peaks.length && { peaks }) },
    half,
    facts,
    trees: Buffer.from(list.buffer),
    counts: { mapped, drawn: found.length, recorded, floors, guessed: found.length - recorded - floors, sections: parts.length, trees: trees.length, mappedTrees: mappedTrees.length },
  };
}
