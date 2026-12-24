// Raised bridges: roads that leave the ground, and the towers, cables and trusses of the famous ones.
import { boxOf, project } from "./geo.mjs";

/** Meters of climb for each meter of road. Real bridges are rarely steeper. */
const CLIMB = 0.045;
/** How high a road passes over the water when nobody has written it down, by meters of water crossed. */
const OVER = [[400, 34], [150, 11], [0, 5]];
const STEP = 40;

/** The ground's height in meters at a point in half meters. Matches how the viewer reads the same grid. */
export function groundFrom(hills) {
  if (!hills) return () => 0;
  const { half, across, steps } = hills, up = new Float32Array(steps.length), cell = (2 * half) / (across - 1);
  steps.reduce((s, v, i) => { up[i] = (s + v) / 10; return s + v; }, 0);
  return ([x, y]) => {
    const c = Math.min(across - 1.001, Math.max(0, (x / 2 + half) / cell)), r = Math.min(across - 1.001, Math.max(0, (half - y / 2) / cell)), i = Math.floor(c), j = Math.floor(r), u = c - i, v = r - j, k = j * across + i;
    return (up[k] * (1 - u) + up[k + 1] * u) * (1 - v) + (up[k + across] * (1 - u) + up[k + across + 1] * u) * v;
  };
}

/** Meters along the graph from the nearest of some starting points. */
function spread(starts, next) {
  const far = new Map(starts.map((s) => [s, 0]));
  let edge = starts;
  while (edge.length) {
    const then = new Set();
    for (const a of edge) for (const [b, d] of next.get(a) ?? []) if (far.get(a) + d < (far.get(b) ?? Infinity) - 0.01) { far.set(b, far.get(a) + d); then.add(b); }
    edge = [...then];
  }
  return far;
}

/**
 * Lifts bridge roads off the ground. `lines` are { width, layer, line } in half meters, and `touching` says whether a point also belongs to an ordinary road.
 * Heights are estimates, except where `known` gives the road's height over the water.
 */
export function raise(lines, { touching, wet, ground, known = [], h }) {
  const next = new Map(), at = new Map(), layers = new Map(), key = (p) => `${p[0]},${p[1]}`, link = (a, b, d) => { if (!next.has(a)) next.set(a, []); next.get(a).push([b, d]); };
  const fine = lines.map(({ line, ...l }) => {
    const out = [line[0]];
    for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP)); for (let k = 1; k <= n; k++) out.push([Math.round(a[0] + ((b[0] - a[0]) * k) / n), Math.round(a[1] + ((b[1] - a[1]) * k) / n)]); }
    out.forEach((p, i) => {
      const k = key(p);
      at.set(k, p);
      layers.set(k, Math.max(layers.get(k) ?? 1, l.layer));
      if (i) { const q = out[i - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]) / 2; if (d) { link(key(q), k, d); link(k, key(q), d); } }
    });
    return { ...l, line: out };
  });
  const ends = [...at.keys()].filter((k) => next.get(k)?.length === 1 || touching(at.get(k)));
  const over = [...at.keys()].filter((k) => wet(at.get(k)));
  // How much water each crossing spans, measured across everything joined over it.
  const isOver = new Set(over), target = new Map(), seen = new Set();
  for (const k of over) {
    if (seen.has(k)) continue;
    const group = [k];
    seen.add(k);
    for (let i = 0; i < group.length; i++) for (const [b] of next.get(group[i]) ?? []) if (isOver.has(b) && !seen.has(b)) { seen.add(b); group.push(b); }
    const pts = group.map((g) => at.get(g)), [x0, y0, x1, y1] = boxOf(pts), wide = Math.hypot(x1 - x0, y1 - y0) / 2;
    const told = known.find((b) => pts.some((p) => b.near(p)));
    for (const g of group) target.set(g, told?.height ?? OVER.find(([m]) => wide >= m)[1]);
  }
  const fromEnd = spread(ends, next), low = new Map();
  // Each end sits on its own ground, and the road climbs away from the nearest one.
  for (const k of at.keys()) low.set(k, ground(at.get(k)));
  const reach = new Map(ends.map((k) => [k, low.get(k)]));
  for (let edge = ends; edge.length; ) { const then = new Set(); for (const a of edge) for (const [b, d] of next.get(a) ?? []) { const v = reach.get(a) + d * CLIMB; if (v < (reach.get(b) ?? Infinity) - 0.01) { reach.set(b, v); then.add(b); } } edge = [...then]; }
  const want = new Map([...at.keys()].map((k) => [k, isOver.has(k) ? target.get(k) : low.get(k) + 6 * layers.get(k)]));
  // The road is already high when it gets to the water.
  for (let edge = over; edge.length; ) { const then = new Set(); for (const a of edge) for (const [b, d] of next.get(a) ?? []) { const v = want.get(a) - d * CLIMB; if (v > want.get(b) + 0.01) { want.set(b, v); then.add(b); } } edge = [...then]; }
  const up = new Map([...at.keys()].map((k) => {
    const stacked = isOver.has(k) || want.get(k) > low.get(k) + 12 ? Math.max(0, layers.get(k) - 1) * 5 * Math.min(1, (fromEnd.get(k) ?? 200) / 200) : 0;
    return [k, Math.max(low.get(k) + 0.6, Math.min(want.get(k) + stacked, reach.get(k) ?? Infinity))];
  }));
  const inMap = (p) => Math.abs(p[0]) <= h && Math.abs(p[1]) <= h, decks = [];
  for (const { width, line } of fine) {
    let run = [];
    const save = () => { if (run.length > 1) decks.push([width, ...run.flatMap((p) => [p[0], p[1], Math.round(up.get(key(p)) * 2)])]); run = []; };
    for (const p of line) inMap(p) ? run.push(p) : save();
    save();
  }
  return { decks, heightAt: (p, within = 60) => { let best = within, v = null; for (const [k, q] of at) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) [best, v] = [d, up.get(k)]; } return v; } };
}

/** A bridge hung from its towers by straight cables. Each tower's legs lean together and join below its tip. */
function shapeStayed(b, center) {
  const { to } = project(center), beams = [], n1 = (v) => Math.round(v * 10) / 10, half = b.width / 2, count = b.stays ?? 12;
  const beam = (color, thick, [x, y], z, [u, v], w) => beams.push([color, thick, n1(x), n1(y), n1(z * 2), n1(u), n1(v), n1(w * 2)]);
  const stops = [b.ends[0], ...b.towers.map((t) => t.at), b.ends[1]].map(([lat, lon]) => to({ lat, lon })), first = stops[1], last = stops.at(-2), long = Math.hypot(last[0] - first[0], last[1] - first[1]) || 1;
  const go = [(last[0] - first[0]) / long, (last[1] - first[1]) / long], along = (p) => (p[0] - first[0]) * go[0] + (p[1] - first[1]) * go[1];
  // The road may slope, so its height runs straight through the towers' own.
  const z0 = b.towers[0].deck ?? b.deck, z1 = b.towers.at(-1).deck ?? b.deck, road = (s) => z0 + ((z1 - z0) * s) / long, spot = (s, m) => [first[0] + go[0] * s - go[1] * m * 2, first[1] + go[1] * s + go[0] * m * 2];
  b.towers.forEach((t, i) => {
    const s = along(stops[i + 1]), deck = road(s), meet = deck + (t.top - deck) * 0.72, foot = half + 5, tint = b.towerColor ?? b.color;
    // How far a leg is from the middle at some height.
    const leg = (z) => Math.max(0, (foot * (meet - z)) / (meet - deck));
    for (const m of [-1, 1]) { beam(tint, 1.7, spot(s, m * (foot - 3)), -2, spot(s, m * foot), deck); beam(tint, 1.7, spot(s, m * foot), deck, spot(s, 0), meet); }
    beam(tint, 1.9, spot(s, 0), meet - 2, spot(s, 0), t.top);
    beam(tint, 1.2, spot(s, -foot), deck - 3, spot(s, foot), deck - 3);
    for (const side of [i, i + 2]) {
      const end = along(stops[side]), outer = side === 0 || side === stops.length - 1, reach = outer ? end - s : (end - s) * 0.47;
      for (let k = 1; k <= count; k++) {
        const at = s + reach * (0.12 + (0.88 * k) / count), high = deck + (t.top - deck) * (0.3 + (0.55 * k) / count);
        for (const m of outer && b.backStays === "middle" ? [0] : [-1, 1]) beam(b.color, 0.16, spot(at, m * half), road(at), spot(s, m * leg(high)), high);
      }
    }
  });
  return { beams, cables: [] };
}

/** The towers and cables, or trusses, of a contributed bridge, as beams the viewer draws. */
export function shapeBridge(b, center, heightAt) {
  if (b.type === "stayed") return shapeStayed(b, center);
  const { to } = project(center), spot = ([lat, lon]) => to({ lat, lon }), beams = [], cables = [];
  const stops = [b.ends[0], ...b.towers.map((t) => t.at), b.ends[1]].map(spot), tops = [null, ...b.towers.map((t) => t.top), null];
  const [first, last] = [stops[0], stops.at(-1)], long = Math.hypot(last[0] - first[0], last[1] - first[1]), side = [-(last[1] - first[1]) / long, (last[0] - first[0]) / long];
  const move = (p, m) => [p[0] + side[0] * m * 2, p[1] + side[1] * m * 2], n1 = (v) => Math.round(v * 10) / 10, deck = (p) => heightAt(p, 120) ?? b.deck;
  const beam = (color, half, p, z, q, w) => beams.push([color, half, n1(p[0]), n1(p[1]), n1(z * 2), n1(q[0]), n1(q[1]), n1(w * 2)]);
  const truss = b.type === "truss", half = b.width / 2, tint = b.towerColor ?? b.color;
  for (const t of b.towers) {
    const p = spot(t.at), legs = b.legs ?? 2, thick = b.legThickness ?? 2, wide = b.towerWidth ?? b.width;
    const place = Array.from({ length: legs }, (_, i) => move(p, -wide / 2 + (wide * i) / (legs - 1)));
    for (const q of place) beam(tint, thick, q, -2, q, t.top);
    for (const z of b.crossbars ?? [t.top - thick]) beam(tint, thick, place[0], z, place.at(-1), z);
    if (b.braced) for (let z = b.deck + 4; z + 14 < t.top; z += 14) { beam(tint, 0.6, place[0], z, place.at(-1), z + 14); beam(tint, 0.6, place.at(-1), z, place[0], z + 14); }
  }
  for (let i = 0; i + 1 < stops.length; i++) {
    const [p, q] = [stops[i], stops[i + 1]], span = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, n = Math.max(4, Math.round(span / (truss ? 16 : 14)));
    const z0 = tops[i] ?? deck(p) + 1, z1 = tops[i + 1] ?? deck(q) + 1, dip = tops[i] && tops[i + 1] ? Math.max(0, (z0 + z1) / 2 - b.deck - (b.lowest ?? 3)) : Math.abs(z1 - z0) * 0.12;
    for (const m of b.cables ?? [-half, half]) {
      const points = Array.from({ length: n + 1 }, (_, k) => { const t = k / n, at = move([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], m); return [at, z0 + (z1 - z0) * t - 4 * dip * t * (1 - t)]; });
      if (!truss) cables.push([1, ...points.flatMap(([a, z]) => [Math.round(a[0]), Math.round(a[1]), Math.round(z * 2)])]);
      points.forEach(([a, z], k) => {
        const floor = deck(a);
        if (z - floor > 1 && k && k < n) beam(b.color, truss ? 0.45 : 0.18, a, floor, a, z);
        if (truss && k < n) { const [c, w] = points[k + 1]; beam(b.color, 0.8, a, z, c, w); beam(b.color, 0.45, a, k % 2 ? floor : z, c, k % 2 ? w : deck(c)); }
      });
    }
  }
  return { beams, cables };
}
