// Waterfalls: where the water leaves the edge, and the way it comes down.
import { number } from "./sections.mjs";

/** Points at most `step` half meters apart along a line. */
function dense(line, step) {
  const out = [line[0]];
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The stream through a spot, from well above it to well below, joined where the map cuts it. Streams are drawn the way they flow. */
export function streamThrough(at, streams, near = 60, along = 2400) {
  let best = null, off = near;
  for (const s of streams) for (const p of dense(s, 10)) if (far(p, at) < off) [best, off] = [s, far(p, at)];
  if (!best) return null;
  const used = new Set([best]), long = (l) => l.slice(1).reduce((n, p, i) => n + far(p, l[i]), 0);
  let line = [...best];
  for (const [grow, end] of [[(s) => [...line, ...s.slice(1)], (s) => far(s[0], line.at(-1)) < 4], [(s) => [...s, ...line.slice(1)], (s) => far(s.at(-1), line[0]) < 4]]) {
    for (let next, n = 0; n < 12 && long(line) < along * 4 && (next = streams.filter((s) => !used.has(s) && end(s)).sort((a, b) => long(b) - long(a))[0]); n++) { used.add(next); line = grow(next); }
  }
  return line;
}

/** Straight downhill from a spot, for falls whose stream isn't on the map. */
export function downhill(at, ground, drop, step = 16, most = 120) {
  const line = [at], top = ground(at);
  for (let i = 0; i < most && top - ground(line.at(-1)) < drop; i++) {
    const p = line.at(-1), here = ground(p);
    let best = null, low = here - 0.2;
    for (let k = 0; k < 16; k++) { const q = [p[0] + Math.cos((k * Math.PI) / 8) * step, p[1] + Math.sin((k * Math.PI) / 8) * step], v = ground(q); if (v < low) [best, low] = [q, v]; }
    if (!best) break;
    line.push(best);
  }
  return line;
}

/** The steepest piece of a stream near a fall that comes down as far as the fall does. The map marks some falls at the top and others at the foot. */
export function dropOn(line, at, tall, ground) {
  const p = dense(line, 10), up = p.map(ground), run = [0];
  for (let i = 1; i < p.length; i++) run.push(run[i - 1] + far(p[i], p[i - 1]));
  const reach = Math.max(300, tall * 2.4);
  let best = null, score = Infinity;
  for (let i = 0, j = 0; i < p.length; i++) {
    j = Math.max(j, i);
    while (j < p.length && up[i] - up[j] < tall * 0.92) j++;
    if (j >= p.length) break;
    let away = Infinity;
    for (let k = i; k <= j; k++) away = Math.min(away, far(p[k], at));
    if (away > reach) continue;
    // Short means steep. Being close to the mark settles a tie between two drops on one stream.
    const s = run[j] - run[i] + away;
    if (s < score) [best, score] = [[i, j], s];
  }
  return best ? p.slice(best[0], best[1] + 1) : null;
}

/** Every fall with a height on the map, as its name, how tall it is in meters, how many Wikipedias know it, and its path in half meters. */
export function fallsFrom(elements, streams, { to, ground, h, fame = {} }) {
  const out = [];
  for (const e of elements) {
    const t = e.tags ?? {}, tall = number(t.height), name = t["name:en"] ?? t.name;
    if (t.waterway !== "waterfall" || e.type !== "node" || !(tall >= 20) || !name) continue;
    const at = to(e);
    if (Math.max(...at.map(Math.abs)) > h * 0.98) continue;
    const stream = streamThrough(at, streams), path = (stream && dropOn(stream, at, tall, ground)) ?? downhill(at, ground, tall);
    const drop = path.length > 1 ? ground(path[0]) - ground(path.at(-1)) : 0;
    // A path that barely falls would be a white line on level ground.
    if (drop < tall * 0.5) continue;
    // Parts of a famous fall often have no article of their own, so those count by their height.
    out.push([name, Math.round(tall), fame[t.wikidata] || Math.round(tall / 25), ...path.flat().map(Math.round)]);
  }
  return out.sort((a, b) => b[2] - a[2]);
}
