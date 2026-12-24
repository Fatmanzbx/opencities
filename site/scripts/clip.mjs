// Cuts the small piece of a map around one contribution, so its certificate can be drawn without loading the whole city.

/** Half meters east and north of the place's center, as the viewer counts them. */
const flatten = ([lat0, lon0]) => ([lat, lon]) => [(lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180) * 2, (lat - lat0) * 111320 * 2];
const unflatten = ([lat0, lon0]) => ([x, y]) => [lat0 + y / 222640, lon0 + x / (222640 * Math.cos((lat0 * Math.PI) / 180))];
const boxOf = (points) => points.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const pairs = (flat, step = 2) => { const out = []; for (let i = 0; i + 1 < flat.length; i += step) out.push([flat[i], flat[i + 1]]); return out; };
const cornersOf = ({ corners }) => { const sum = [0, 0, 0], out = []; for (let i = 0; i < corners.length; i += 3) { for (const j of [0, 1, 2]) sum[j] += corners[i + j]; out.push([sum[0] / 5, sum[2] / 5, sum[1] / 5]); } return out; };

/** All the works in one place share the scene, and each gets its own piece. Returns null when the map doesn't hold it. */
export function clipper(place, scene, edits) {
  const to = flatten(place.center), from = unflatten(place.center), models = (scene.models ?? []).map((m) => ({ m, points: cornersOf(m) }));
  const cut = (points, tall, least, extra) => {
    const [x0, y0, x1, y1] = boxOf(points), at = [Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2)], wide = Math.hypot(x1 - x0, y1 - y0) / 2;
    // Half meters, like the scene. Tall buildings are seen from farther away.
    const reach = Math.round(Math.min(5200, Math.max(least, wide * 5, tall * 4.6)));
    const touches = (list) => { const [a, b, c, d] = boxOf(list); return a < at[0] + reach && c > at[0] - reach && b < at[1] + reach && d > at[1] - reach; };
    const near = (list) => touches(list) && list.some(([x, y]) => Math.hypot(x - at[0], y - at[1]) < reach);
    const rings = (list, from = 0) => (list ?? []).filter((r) => touches(pairs(from ? r.slice(from) : r)));
    const kept = {
      reach: scene.reach, inland: scene.inland, buildings: scene.buildings.filter((b) => near(pairs(b.slice(2)))), parts: (scene.parts ?? []).filter((p) => near(pairs(p.slice(10)))), stadiums: scene.stadiums.filter((s) => near(pairs(s.slice(1)))),
      roads: rings(scene.roads, 1), green: rings(scene.green), water: rings(scene.water), land: rings(scene.land), islands: rings(scene.islands), piers: rings(scene.piers),
      tapers: (scene.tapers ?? []).filter((t) => near(pairs(t.levels[0].slice(1)))), beams: (scene.beams ?? []).filter((b) => near([[b[2], b[3]], [b[5], b[6]]])), models: models.filter(({ points }) => near(points)).map(({ m }) => m),
    };
    const decks = (scene.decks ?? []).map((d, i) => [d, scene.deckColors?.[i] ?? ""]).filter(([d]) => near(pairs(d.slice(1), 3)));
    const ids = new Set([...kept.buildings.map((b) => b[0]), ...kept.parts.map((p) => p[9]), ...kept.models.map((m) => m.id)]);
    const shapes = Object.values(edits.buildings).filter((b) => b.sections?.length && (b.id === extra.id || ids.has(b.id))).map(({ id, sections }) => [id, { id, sections }]);
    // The rest of the city is plain card, so its ids and colors aren't needed.
    const own = new Set([extra.id, ...shapes.map(([id]) => id)]), short = (id) => (own.has(id) ? id : 0);
    kept.buildings = kept.buildings.map(([id, ...rest]) => [short(id), ...rest]);
    kept.parts = kept.parts.map((p) => (own.has(p[9]) ? p : [...p.slice(0, 6), "", "", p[8], 0, ...p.slice(10)]));
    return { center: place.center, style: place.style, at, latLon: from(at), reach, ...extra, scene: { ...kept, decks: decks.map(([d]) => d), deckColors: decks.map(([, c]) => c) }, edits: { buildings: Object.fromEntries(shapes), businesses: [] } };
  };
  const building = (id) => {
    const points = [];
    let tall = 0;
    const add = (list, up) => { points.push(...list); tall = Math.max(tall, up); };
    if (edits.buildings[id]?.sections?.length) for (const s of edits.buildings[id].sections) add(s.outline.map(to), s.top * 2);
    else {
      for (const b of scene.buildings) if (b[0] === id) add(pairs(b.slice(2)), b[1]);
      for (const p of scene.parts ?? []) if (p[9] === id) add(pairs(p.slice(10)), p[0]);
      for (const { m, points: c } of models) if (m.id === id) add(c, Math.max(...c.map((p) => p[2])) - m.foot / 5);
    }
    return points.length ? cut(points, tall, 420, { id }) : null;
  };
  const bridge = (b) => { const line = [b.ends[0], ...b.towers.map((t) => t.at), b.ends[1]].map((p) => to(p).map(Math.round)); return cut(line, 0, 800, { bridge: { line, width: b.width } }); };
  return { building, bridge };
}
