// Works out how high every road is, so overpasses clear what they cross and interchanges join up.
// The map says which roads are bridges, which level they are on and where they join, but not how high they are.
// So every road starts on the ground, and is pushed up only as far as these rules need:
//   1. A road that crosses over another one clears it.
//   2. A road never gets steeper than a real one, so its approaches rise as well.
//   3. Hilltops and dips are rounded, not sharp.
//   4. Roads that run side by side without a gap, such as an exit and its freeway, are level with each other.
// Rules that only push up have one lowest answer, whatever order they are applied in. Where a loop of roads can't meet them all,
// the loop is found exactly, and gives way in this order: smoothness, neighbors, steepness, and a crossing only when nothing else is left.

/** How wide each kind of road is drawn, in meters. */
export const ROADS = { motorway: 16, trunk: 14, primary: 13, secondary: 11, tertiary: 9, residential: 6, unclassified: 6, living_street: 5, pedestrian: 5, motorway_link: 7, trunk_link: 7, primary_link: 7, secondary_link: 7, tertiary_link: 7 };
/** From one road's surface to the next: room for a truck, and the bridge itself. Then the least that still looks right. */
const CLEAR = 6.6, LEAST = 4.6;
/** Meters of climb for each meter of road. A bridge that doesn't have to clear a road climbs more gently. */
const FAST = 0.035, SLOW = 0.06, CLIMB = 0.045, STEEPEST = 0.12, RAMP = 0.1;
/** How high a road passes over the water when nobody has written it down, by meters of water crossed. */
const OVER = [[400, 34], [150, 11], [0, 5]];
/** Bridges at least this long stay up between the roads they cross. */
const LONG = 160;
/** Roads farther than this from any bridge stay on the ground. */
const AROUND = 500;
/** The radius of a rounded hilltop and dip, in meters, and how far each way a dip is looked at. */
const CREST = 700, DIP = 1100, SPAN = 36;
/** A typical height for a bridge over a river inland, above the ground heights around it. */
const INLAND = 4;
const STEP = 12, CELL = 24;

const yes = (v) => Boolean(v) && v !== "no";
/** A raised road is as wide as its recorded lanes, or typical for its kind. */
export const widthOf = (t) => { if (t.across) return t.across; const n = Number.parseInt(t.lanes ?? "", 10), k = t.highway; return n > 0 && n < 13 ? Math.max(5, n * 3.5 + (/^(motorway|trunk)/.test(k) ? 1.5 : 0.5)) : /^(motorway|trunk)$/.test(k) ? 12 : Math.min(ROADS[k], 11); };
const slopeOf = (k) => (/^(motorway|trunk)$/.test(k) ? FAST : SLOW);
const push = (map, k, v) => { const l = map.get(k); if (l) l.push(v); else map.set(k, [v]); };

/** Meters by road from one point to everything closer than `most`. */
function walk(V, starts, most) {
  const far = new Map(starts.map((s) => [s, 0])), q = [...starts];
  for (let n = 0; n < q.length; n++) for (const [o, d] of V[q[n]].out) { const w = far.get(q[n]) + d; if (w < most && w < (far.get(o) ?? Infinity) - 0.01) { far.set(o, w); q.push(o); } }
  return far;
}

/** Pairs of road pieces that cross without a junction, as [first, second, how far along the first, how far along the second]. */
function crossingsOf(segs) {
  const squares = new Map(), seen = new Set(), out = [], size = 60;
  segs.forEach((s, n) => { for (let x = Math.floor(Math.min(s.a.x, s.b.x) / size); x <= Math.floor(Math.max(s.a.x, s.b.x) / size); x++) for (let y = Math.floor(Math.min(s.a.y, s.b.y) / size); y <= Math.floor(Math.max(s.a.y, s.b.y) / size); y++) push(squares, `${x},${y}`, n); });
  for (const list of squares.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const s = segs[list[i]], t = segs[list[j]];
    // Only a bridge, or a road the map puts on another level, can pass over or under.
    if (s.l.layer === t.l.layer || s.a === t.a || s.a === t.b || s.b === t.a || s.b === t.b) continue;
    const rx = s.b.x - s.a.x, ry = s.b.y - s.a.y, qx = t.b.x - t.a.x, qy = t.b.y - t.a.y, det = rx * qy - ry * qx;
    if (Math.abs(det) < 1e-9) continue;
    const u = ((t.a.x - s.a.x) * qy - (t.a.y - s.a.y) * qx) / det, v = ((t.a.x - s.a.x) * ry - (t.a.y - s.a.y) * rx) / det, key = list[i] * segs.length + list[j];
    if (u <= 0 || u >= 1 || v <= 0 || v >= 1 || seen.has(key)) continue;
    seen.add(key);
    out.push(s.l.layer > t.l.layer ? [s, t, u, v] : [t, s, v, u]);
  }
  return out;
}

/**
 * Heights for a map's roads. `ways` are OpenStreetMap ways with their `nodes`, `to` turns a position into meters east and north, `ground` and `wet` answer for such a point,
 * and `known` lists bridges whose height over the water somebody has written down. One that is `whole` has no gaps, even where the map leaves out that a stretch is a bridge. `seen` gives a measured height near a point, null where there is none, or undefined outside the map, and is told what was expected.
 */
export function levels(ways, { to, ground = () => 0, wet = () => false, known = [], seen }) {
  const V = [], ids = new Map(), all = [];
  const vert = (x, y) => V.push({ x, y, g: ground([x, y]), out: [] }) - 1;
  const node = (q, id) => { if (!ids.has(id)) ids.set(id, vert(...to(q))); return ids.get(id); };
  for (const w of ways) {
    const t = w.tags, line = w.geometry ?? [], bridge = yes(t.bridge) || (line.length > 1 && line.every(Boolean) && known.some((b) => b.whole && line.every((q) => b.near(to(q))))), layer = Number.parseInt(t.layer ?? "", 10) || 0;
    // Part of a road can lie outside a downloaded map.
    if (line.length > 1 && line.every(Boolean)) all.push({ kind: t.highway, width: widthOf(t), bridge, loose: t.loose, layer: bridge ? Math.max(1, layer) : layer, points: line.map((q, i) => node(q, w.nodes?.[i] ?? `${q.lat},${q.lon}`)) });
  }
  const link = (a, b, l) => { const d = Math.hypot(V[a].x - V[b].x, V[a].y - V[b].y); if (d < 1e-6) return; V[a].out.push([b, d, l]); V[b].out.push([a, d, l]); };
  const segs = all.flatMap((l) => (l.segs = l.points.slice(1).map((q, i) => ({ l, a: V[l.points[i]], b: V[q], cuts: [] })))), crossed = crossingsOf(segs).filter(([s, t]) => !s.l.loose && !t.l.loose); // A bridge closed to cars has no road leading up to it, so it meets the streets at its ends instead of passing over them.

  // Most of a city is nowhere near a bridge.
  for (const l of all) l.points.slice(1).forEach((q, i) => link(l.points[i], q, l));
  const close = walk(V, [...new Set([...all.filter((l) => l.bridge).flatMap((l) => l.points), ...crossed.flatMap(([s, t]) => [s, t].flatMap((r) => { const i = r.l.segs.indexOf(r); return [r.l.points[i], r.l.points[i + 1]]; }))])], AROUND);
  for (const v of V) v.out = [];
  const lines = all.filter((l) => l.points.some((v) => close.has(v))), flat = all.filter((l) => !l.points.some((v) => close.has(v)));

  // Roads are split where they cross, and often enough to bend.
  const rules = crossed.map(([over, under, u, v]) => { const c = { need: CLEAR }; over.cuts.push([u, c, "hi"]); under.cuts.push([v, c, "lo"]); return c; });
  for (const l of lines) {
    l.path = [l.points[0]];
    l.segs.forEach((s, i) => {
      const long = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
      let u0 = 0;
      const go = (u1, end) => { for (let n = Math.max(1, Math.ceil(((u1 - u0) * long) / STEP)), k = 1; k <= n; k++) { const u = u0 + ((u1 - u0) * k) / n, v = k === n && end !== undefined ? end : vert(s.a.x + (s.b.x - s.a.x) * u, s.a.y + (s.b.y - s.a.y) * u); link(l.path.at(-1), v, l); l.path.push(v); } u0 = u1; return l.path.at(-1); };
      for (const [u, c, side] of s.cuts.sort((a, b) => a[0] - b[0])) c[side] = go(u);
      go(1, l.points[i + 1]);
    });
  }
  const N = V.length, here = V.map(() => []);
  for (const l of lines) for (const v of new Set(l.path)) here[v].push(l);
  const most = (f) => here.map((l) => Math.max(...l.map(f))), top = most((l) => l.layer), low = here.map((l) => Math.min(...l.map((q) => q.layer))), wide = most((l) => l.width);

  // Where the two levels are joined by a short road, that road has to be steeper, or the gap smaller.
  const steep = new Float32Array(N), sharp = new Uint8Array(N), over = new Set(), direct = new Set();
  for (const c of rules) {
    direct.add(c.hi * N + c.lo);
    const near = walk(V, [c.hi], 145);
    c.apart = near.get(c.lo) ?? Infinity;
    if (c.need / c.apart > CLIMB) {
      c.need = Math.min(CLEAR, c.apart * STEEPEST * 0.9);
      if (c.need < LEAST) c.off = true;
      else for (const [v, d] of near) if (d <= c.apart + 1) steep[v] = Math.max(steep[v], (c.need / c.apart) * 1.1);
    }
    // Which road is the upper one all around the crossing, so a bridge's end isn't taken for a neighbor of the road beneath.
    const under = walk(V, [c.lo], 55);
    for (const [a, d] of near) if (d < 55) for (const b of under.keys()) over.add(a * N + b);
  }
  // Roads overlap at a slant too, or run one above the other, or side by side. So whatever lies within their widths is compared as well.
  const lay = new Map(), beside = new Map();
  V.forEach((p, v) => { if (here[v].length) push(lay, `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`, v); });
  for (const [k, list] of lay) {
    const [i, j] = k.split(",").map(Number);
    for (const v of list) {
      let far = null;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of lay.get(`${i + a},${j + b}`) ?? []) {
        if (o <= v || here[v].some((l) => l.loose) || here[o].some((l) => l.loose)) continue;
        const d = Math.hypot(V[o].x - V[v].x, V[o].y - V[v].y);
        if (d > (wide[v] + wide[o]) / 2 + 1 || direct.has(v * N + o) || direct.has(o * N + v)) continue;
        far ??= walk(V, [v], 160);
        const apart = far.get(o) ?? Infinity, vo = over.has(v * N + o), ov = over.has(o * N + v);
        // The same road, or its own junction.
        if (apart < d * 1.6 + 4 || (vo && ov)) continue;
        const hi = vo || (!ov && low[v] > top[o]) ? v : ov || low[o] > top[v] ? o : -1, need = Math.min(CLEAR, apart * 0.06);
        if (hi >= 0 && need >= LEAST) rules.push({ hi, lo: hi === v ? o : v, need, apart, extra: true });
        else if (vo === ov) { const drop = 0.06 + 0.025 * d; push(beside, v, { to: o, drop }); push(beside, o, { to: v, drop }); }
      }
    }
  }

  const base = floors(V, here, { wet, known }), above = new Map(), h = new Float64Array(N), from = new Array(N), fixed = new Uint8Array(N);
  for (const c of rules) push(above, c.lo, c);
  // Near the top a road falls away slowly.
  const crest = new Map();
  for (const hi of new Set(rules.map((c) => c.hi))) crest.set(hi, [...walk(V, [hi], CREST * SLOW)].filter(([v]) => v !== hi).map(([v, d]) => [v, (d * d) / (2 * CREST)]));
  // Three points along a road: the middle one stays close to the line between the others.
  const dips = new Map();
  for (const l of lines) for (let i = 1; i + 1 < l.path.length; i++) {
    let a = i, b = i, da = 0, db = 0;
    const gap = (m, n) => Math.hypot(V[l.path[m]].x - V[l.path[n]].x, V[l.path[m]].y - V[l.path[n]].y);
    while (a > 0 && da < SPAN) { da += gap(a, a - 1); a--; }
    while (b + 1 < l.path.length && db < SPAN) { db += gap(b, b + 1); b++; }
    if (da < 1 || db < 1) continue;
    const dip = { dip: true, mid: l.path[i], a: l.path[a], b: l.path[b], t: da / (da + db), sag: (da * db) / (2 * DIP) };
    push(dips, dip.a, dip); push(dips, dip.b, dip);
  }
  /** What is left of a height after `d` meters. A road never has to be flatter than the hill it is on. */
  const down = (a, b, d, l) => Math.max(Math.max(slopeOf(l.kind), steep[a], steep[b]) * d, V[a].g - V[b].g + 0.02 * d);
  const settle = () => {
    from.fill(null);
    h.set(base);
    const set = (b, v, a, why) => { if (fixed[b] || v <= h[b] + 0.02) return false; h[b] = v; from[b] = [a, why]; return true; };
    let edge = new Set([...h.keys()].filter((v) => here[v].length && (h[v] > V[v].g + 0.01 || above.has(v))));
    for (let n = 1; edge.size; n++) {
      const next = new Set();
      for (const a of edge) {
        for (const c of above.get(a) ?? []) if (!c.off && set(c.hi, h[a] + c.need, a, c)) next.add(c.hi);
        if (h[a] <= V[a].g + 0.02) continue;
        for (const c of beside.get(a) ?? []) if (!c.off && set(c.to, h[a] - c.drop, a, c)) next.add(c.to);
        if (!sharp[a]) for (const [b, fall] of crest.get(a) ?? []) if (set(b, h[a] - Math.max(fall, V[a].g - V[b].g), a, null)) next.add(b);
        for (const d of dips.get(a) ?? []) if (!d.off && h[d.a] > V[d.a].g + 0.3 && h[d.b] > V[d.b].g + 0.3) { const v = h[d.a] + (h[d.b] - h[d.a]) * d.t - d.sag; if (v > V[d.mid].g + 0.3 && set(d.mid, v, h[d.a] > h[d.b] ? d.a : d.b, d)) next.add(d.mid); }
        for (const [b, d, l] of V[a].out) if (set(b, h[a] - down(a, b, d, l), a, null)) next.add(b);
      }
      edge = next;
      if (n % 12 === 0) { const found = loops(from); if (found.length) return found; }
    }
    return [];
  };
  const sure = (c) => (c.dip ? -1 : c.to !== undefined ? 0 : c.extra ? 1000 + Math.min(c.apart, 900) : 5000 + Math.min(c.apart, 900));
  let gaveUp = 0;
  const solve = () => {
  // Each turn takes away a rule or steepens a road, and both run out, so this ends. Real cities take a few dozen turns.
  // A map with more contradictions than that gives up more at a time.
  for (let found, turn = 0; (found = settle()).length; turn++) for (const { points, why } of found) {
    const c = why.reduce((a, b) => (sure(b) < sure(a) ? b : a)), drop = (d) => { if (!d.off && sure(d) >= 5000) gaveUp++; d.off = true; };
    if (c.off) continue;
    if (turn > 500) { for (const d of why) drop(d); continue; }
    const soft = why.filter((d) => sure(d) < 1000);
    if (turn > 80 && soft.length) { for (const d of soft) drop(d); continue; }
    if (c.dip) { for (const d of why) if (d.dip) drop(d); continue; }
    if (sure(c) >= 1000 && points.some((v) => crest.has(v) && !sharp[v])) { for (const v of points) sharp[v] = 1; continue; }
    if (sure(c) >= 1000 && points.some((v) => steep[v] < RAMP)) { for (const v of points) steep[v] = Math.max(steep[v], Math.min(RAMP, (steep[v] || SLOW) + 0.02)); continue; }
    drop(c);
  }
  };
  solve();
  if (seen) {
    // A measured road stays exactly where it was seen, even below what is typical, and everything that joins or crosses it follows by the same rules.
    const scan = new Map(), upper = new Set(rules.map((c) => c.hi)), lower = new Set(rules.map((c) => c.lo));
    // Where two raised roads cross, the higher answer belongs to the upper one, whatever was worked out so far.
    const expect = (v) => (upper.has(v) === lower.has(v) ? h[v] : upper.has(v) ? 1e4 : -1e4);
    for (const l of lines) if (l.bridge) {
      const found = l.path.map((v) => (h[v] > V[v].g + 0.3 ? seen(V[v].x, V[v].y, expect(v)) : null)), known = found.flatMap((v, i) => (v == null ? [] : [i])), asked = found.filter((v) => v !== undefined).length;
      if (known.length < 2 || known.length < asked * 0.4) continue;
      // A sign or a lamp over the road stands out from what is around it.
      const even = found.map((up, i) => { const near = found.slice(Math.max(0, i - 2), i + 3).filter((v) => v != null).sort((a, b) => a - b); return up != null && near.length > 1 ? Math.min(up, near[near.length >> 1]) : up; });
      const far = [0];
      for (let i = 1; i < l.path.length; i++) far.push(far[i - 1] + Math.hypot(V[l.path[i]].x - V[l.path[i - 1]].x, V[l.path[i]].y - V[l.path[i - 1]].y));
      l.path.forEach((v, i) => {
        const a = known.findLast((k) => k <= i), b = known.find((k) => k >= i);
        // Past the last measured point the road only has to join up, so nothing typical is assumed.
        if (a === undefined || b === undefined) { base[v] = V[v].g; return; }
        const up = a === b ? even[a] : even[a] + ((even[b] - even[a]) * (far[i] - far[a])) / (far[b] - far[a] || 1);
        if (!scan.has(v)) scan.set(v, Math.max(up, V[v].g));
      });
    }
    // A scan from the air sees only the upper road where two cross, so the lower one's height there isn't its own.
    const under = new Map();
    for (const c of rules) if (scan.has(c.hi) && scan.has(c.lo) && scan.get(c.hi) - scan.get(c.lo) < LEAST) for (const v of walk(V, [c.lo], wide[c.hi] / 2 + 12).keys()) if (scan.has(v) && scan.get(c.hi) - scan.get(v) < LEAST) under.set(v, Math.min(under.get(v) ?? Infinity, Math.max(V[v].g, scan.get(c.hi) - CLEAR)));
    for (const v of under.keys()) scan.delete(v);
    for (const [v, up] of passing(V, under, scan)) base[v] = up;
    for (const [v, up] of scan) { base[v] = up; fixed[v] = 1; }
    solve();
  }
  const real = rules.filter((c) => !c.extra);
  return { V, h, lines, flat, here, counts: { crossings: real.length, cleared: real.filter((c) => h[c.hi] - h[c.lo] >= LEAST - 0.05).length, gaveUp } };
}

/**
 * Heights for stretches of road hidden beneath another. `under` gives the most each point can be. A short stretch passes straight between
 * the points on either side of it. A long one, such as the lower deck of a double bridge, follows the road above.
 */
function passing(V, under, scan) {
  const out = new Map(), seen = new Set();
  for (const start of under.keys()) {
    if (seen.has(start)) continue;
    const g = [start];
    seen.add(start);
    for (let n = 0; n < g.length; n++) for (const [o] of V[g[n]].out) if (under.has(o) && !seen.has(o)) { seen.add(o); g.push(o); }
    const xs = g.map((v) => V[v].x), ys = g.map((v) => V[v].y), low = (l) => l.reduce((a, b) => Math.min(a, b)), top = (l) => l.reduce((a, b) => Math.max(a, b)), sides = new Set(g.flatMap((v) => V[v].out.map(([o]) => o).filter((o) => scan.has(o))));
    for (const v of g) out.set(v, under.get(v));
    if (sides.size < 2 || Math.hypot(top(xs) - low(xs), top(ys) - low(ys)) >= LONG) continue;
    for (let turn = 0, most = 1; turn < 400 && most > 0.01; turn++) {
      most = 0;
      for (const v of g) {
        let sum = 0, all = 0;
        for (const [o, d] of V[v].out) { const up = scan.get(o) ?? out.get(o); if (up !== undefined) { sum += up / d; all += 1 / d; } }
        const up = Math.min(under.get(v), Math.max(V[v].g, sum / all));
        most = Math.max(most, Math.abs(up - out.get(v)));
        out.set(v, up);
      }
    }
  }
  return out;
}

/** Heights that depend on themselves can never settle. Each loop comes back as its points and the rules in it. */
function loops(from) {
  const state = new Uint32Array(from.length), out = [];
  for (let i = 0; i < from.length; i++) {
    const path = [];
    let v = i;
    while (from[v] && !state[v]) { state[v] = i + 1; path.push(v); v = from[v][0]; }
    if (from[v] && state[v] === i + 1 && path.length) { const points = path.slice(path.indexOf(v)), why = points.map((u) => from[u][1]).filter(Boolean); if (why.length) out.push({ points, why }); }
  }
  return out;
}

/** The least height of each point: the ground, or for bridges that are long or over water, a height that is typical. */
function floors(V, here, { wet, known }) {
  const base = V.map((v) => v.g), isBridge = here.map((l) => l.length > 0 && l.every((q) => q.bridge)), sea = V.map((v, i) => isBridge[i] && wet([v.x, v.y]));
  const group = (start, is, seen) => { const g = [start]; seen[start] = 1; for (let n = 0; n < g.length; n++) for (const [o] of V[g[n]].out) if (is[o] && !seen[o]) { seen[o] = 1; g.push(o); } return g; };
  const long = (g) => { let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]; for (const k of g) { a = Math.min(a, V[k].x); b = Math.min(b, V[k].y); c = Math.max(c, V[k].x); d = Math.max(d, V[k].y); } return Math.hypot(c - a, d - b); };
  const want = V.map((v) => v.g), done = new Uint8Array(V.length), overSea = new Uint8Array(V.length);
  V.forEach((_, i) => { if (sea[i] && !overSea[i]) { const g = group(i, sea, overSea), told = known.find((b) => g.some((k) => b.near([V[k].x, V[k].y]))), level = Math.max(0, g.reduce((l, k) => Math.min(l, V[k].g), Infinity)), usual = OVER.find(([m]) => long(g) >= m)[1];
    // The sea is at zero, but a river inland has its own level, and its banks are often nearly as high as its bridges.
    const up = told?.height ?? (level > 2 ? level + Math.min(usual, INLAND) : usual); for (const k of g) want[k] = Math.max(want[k], up); } });
  V.forEach((_, i) => {
    if (!isBridge[i] || done[i]) return;
    const g = group(i, isBridge, done), stays = long(g) >= LONG;
    if (!stays && !g.some((k) => sea[k])) return;
    if (stays) for (const k of g) want[k] = Math.max(want[k], V[k].g + CLEAR);
    // The road is already high when it gets to the water, and climbs from where it leaves the ground.
    const reach = new Map(g.map((k) => [k, V[k].out.length < 2 || V[k].out.some(([o]) => !isBridge[o]) ? V[k].g : Infinity]));
    const spread = (get, set, better, by) => { for (let edge = g; edge.length; ) { const next = new Set(); for (const a of edge) for (const [b, d] of V[a].out) if (isBridge[b] && better(get(a) + d * by, get(b))) { set(b, get(a) + d * by); next.add(b); } edge = [...next]; } };
    spread((k) => reach.get(k), (k, v) => reach.set(k, v), (v, now) => v < now - 0.01, CLIMB);
    spread((k) => want[k], (k, v) => { want[k] = v; }, (v, now) => v > now + 0.01, -CLIMB);
    for (const k of g) base[k] = Math.max(V[k].g, Math.min(want[k], reach.get(k)));
  });
  return base;
}

/** Turns heights into the scene's data, in half meters: roads on the ground, raised roads, which of those are earth ramps, and the posts that hold up the rest. */
export function layOut({ V, h, lines, flat, here }, { wet, h: edge, clip, simplify, held = () => false }) {
  const lift = (v) => h[v] - V[v].g, n1 = (v) => Math.round(v * 10) / 10, half = (v) => [Math.round(V[v].x * 2), Math.round(V[v].y * 2)], roads = [], decks = [], banks = [], posts = [];
  const lay = (width, path) => { if (path.length > 1) for (const c of clip(path.map(half), edge)) roads.push([width, ...simplify(c, 1.2).flat()]); };
  for (const l of flat) lay(ROADS[l.kind], l.points);
  const isIn = (v) => Math.abs(V[v].x * 2) <= edge && Math.abs(V[v].y * 2) <= edge;
  for (const l of lines) {
    // A road is drawn on the ground until it is well clear of it, so its raised part starts without a step.
    const run = (is, save) => { let path = []; const end = () => { if (path.length > 1) save(path); path = []; }; for (let i = 0; i + 1 < l.path.length; i++) { const [a, b] = [l.path[i], l.path[i + 1]]; if (a === b) continue; if (is(a, b)) { if (!path.length) path.push(a); path.push(b); } else end(); } end(); };
    run((a, b) => Math.min(lift(a), lift(b)) < 0.6, (path) => lay(ROADS[l.kind], path));
    run((a, b) => Math.max(lift(a), lift(b)) > 0.06 && isIn(a) && isIn(b), (path) => {
      if (!l.bridge) banks.push(decks.length);
      decks.push([Math.round(l.width * 2) / 2, ...thin(path, V, h, here).flatMap((v) => [...half(v), n1(h[v] * 2)])]);
    });
  }
  // Posts under the middle of a bridge, wherever they wouldn't stand on another road.
  const near = new Map(), beside = new Map();
  // Roads on the ground, as short pieces, since their points can be far apart.
  for (const [width, ...f] of roads) for (let i = 0; i + 3 < f.length; i += 2) { const s = [f[i] / 2, f[i + 1] / 2, f[i + 2] / 2, f[i + 3] / 2, width / 2]; for (let a = Math.floor((Math.min(s[0], s[2]) - 12) / CELL); a <= Math.floor((Math.max(s[0], s[2]) + 12) / CELL); a++) for (let b = Math.floor((Math.min(s[1], s[3]) - 12) / CELL); b <= Math.floor((Math.max(s[1], s[3]) + 12) / CELL); b++) push(beside, `${a},${b}`, s); }
  const onRoad = (x, y) => (beside.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []).some(([ax, ay, bx, by, r]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - x, ay + dy * t - y) < r + 1.2; });
  for (const l of lines) for (const v of l.path) push(near, `${Math.floor(V[v].x / CELL)},${Math.floor(V[v].y / CELL)}`, [v, l]);
  for (const l of lines) if (l.bridge) {
    let since = 14;
    l.path.forEach((v, i) => {
      if (!i) return;
      const p = V[v], q = V[l.path[i - 1]], d = Math.hypot(p.x - q.x, p.y - q.y);
      since += d;
      if (since < 28 || lift(v) < 3.5 || !isIn(v) || wet([p.x, p.y]) || held(p.x, p.y)) return;
      const a = Math.floor(p.x / CELL), b = Math.floor(p.y / CELL);
      for (let s = -1; s <= 1; s++) for (let t = -1; t <= 1; t++) for (const [o, m] of near.get(`${a + s},${b + t}`) ?? []) if (h[o] < h[v] - 2 && Math.hypot(V[o].x - p.x, V[o].y - p.y) < m.width / 2 + 3) return;
      // Wide roads stand on two posts, a quarter of the width to each side, as the engine draws them.
      const side = l.width > 9 ? l.width / 4 : 0, sx = -(p.y - q.y) / d, sy = (p.x - q.x) / d;
      if ((side ? [-side, side] : [0]).some((o) => onRoad(p.x + sx * o, p.y + sy * o))) return;
      posts.push([...half(v), n1(h[v] * 2), Math.round(Math.atan2(p.y - q.y, p.x - q.x) * 100) / 100, Math.round(l.width * 2) / 2]);
      since = 0;
    });
  }
  return { roads, decks, banks, posts };
}

/** Drops points a raised road doesn't need, but never one where roads join. */
function thin(path, V, h, here) {
  const keep = new Uint8Array(path.length), stack = [];
  let last = 0;
  keep[0] = 1;
  path.forEach((v, i) => { if (i && (i === path.length - 1 || here[v].length > 1 || V[v].out.length > 2)) { keep[i] = 1; stack.push([last, i]); last = i; } });
  while (stack.length) {
    const [a, b] = stack.pop(), p = V[path[a]], q = V[path[b]], dx = q.x - p.x, dy = q.y - p.y, l = dx * dx + dy * dy || 1;
    let worst = 1, at = -1;
    for (let i = a + 1; i < b; i++) { const o = V[path[i]], t = ((o.x - p.x) * dx + (o.y - p.y) * dy) / l, off = Math.max(Math.hypot(p.x + dx * t - o.x, p.y + dy * t - o.y) / 0.4, Math.abs(h[path[a]] + (h[path[b]] - h[path[a]]) * t - h[path[i]]) / 0.12); if (off > worst) [worst, at] = [off, i]; }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return path.filter((_, i) => keep[i]);
}

/**
 * Moves raised roads to measured heights. `seen` gives the height at a point, or null. Where it knows nothing, such as under another road or on an earth ramp,
 * the change is shared out along the road between the points it does know and the ground, so roads that join stay joined.
 */
export function settle(decks, at, seen) {
  const spots = new Map(), next = new Map(), key = (d, i) => `${d[i]},${d[i + 1]},${d[i + 2]}`;
  // Cables are drawn as very thin decks.
  const roads = decks.filter((d) => d[0] >= 2);
  let moved = 0;
  for (const deck of roads) {
    const found = [];
    for (let i = 1; i < deck.length; i += 3) {
      const k = key(deck, i), low = at([deck[i], deck[i + 1]]);
      found.push(seen(deck[i], deck[i + 1], deck[i + 2] / 2));
      if (!spots.has(k)) spots.set(k, { was: deck[i + 2] / 2, low, change: 0, fixed: deck[i + 2] / 2 < low + 0.3 });
      if (i > 1) { const o = key(deck, i - 3), w = 1 / Math.max(0.5, Math.hypot(deck[i] - deck[i - 3], deck[i + 1] - deck[i - 2])); push(next, k, [o, w]); push(next, o, [k, w]); }
    }
    const known = found.filter((v) => v !== null).length;
    if (known < 2 || known < found.length * 0.4) continue;
    moved++;
    found.forEach((v, i) => {
      const s = spots.get(key(deck, 1 + i * 3)), near = [found[i - 1], v, found[i + 1]].filter((x) => x != null).sort((a, b) => a - b), up = near.length === 3 ? near[1] : v;
      if (v !== null && !s.fixed && up > s.low + 0.3) Object.assign(s, { change: up - s.was, fixed: true });
    });
  }
  for (let turn = 0, most = 1; moved && turn < 400 && most > 0.01; turn++) {
    most = 0;
    for (const [k, s] of spots) if (!s.fixed && next.has(k)) { let sum = 0, all = 0; for (const [o, w] of next.get(k)) { sum += spots.get(o).change * w; all += w; } most = Math.max(most, Math.abs(sum / all - s.change)); s.change = sum / all; }
  }
  const ups = roads.map((d) => Array.from({ length: (d.length - 1) / 3 }, (_, i) => { const s = spots.get(key(d, 1 + i * 3)); return Math.round(Math.max(s.was + s.change, s.low) * 20) / 10; }));
  if (moved) roads.forEach((d, n) => ups[n].forEach((v, i) => { d[3 + i * 3] = v; }));
  return moved;
}
