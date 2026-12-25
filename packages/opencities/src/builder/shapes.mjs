// Joins OpenStreetMap lines into closed shapes and cuts them to the map's square.
import { area, tidy } from "./geo.mjs";

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
/** Joins lines end to end, in either direction when `flip` is set. Returns every chain, closed or not. */
export function join(lines, flip = true) {
  const left = lines.filter((l) => l.length > 1).map((l) => [...l]), key = (p) => `${p[0]},${p[1]}`;
  const heads = new Map(), tails = new Map(), used = new Set();
  const add = (m, k, v) => (m.get(k) ?? m.set(k, []).get(k)).push(v);
  left.forEach((l, i) => { add(heads, key(l[0]), i); add(tails, key(l.at(-1)), i); });
  const take = (m, k) => (m.get(k) ?? []).find((i) => !used.has(i));
  return left.flatMap((line, i) => {
    if (used.has(i)) return [];
    used.add(i);
    let chain = line;
    for (let grew = true; grew && !same(chain[0], chain.at(-1)); ) {
      grew = false;
      const end = key(chain.at(-1)), start = key(chain[0]);
      let k = take(heads, end);
      if (k !== undefined) { used.add(k); chain = chain.concat(left[k].slice(1)); grew = true; continue; }
      if (flip && (k = take(tails, end)) !== undefined) { used.add(k); chain = chain.concat([...left[k]].reverse().slice(1)); grew = true; continue; }
      if ((k = take(tails, start)) !== undefined) { used.add(k); chain = left[k].concat(chain.slice(1)); grew = true; continue; }
      if (flip && (k = take(heads, start)) !== undefined) { used.add(k); chain = [...left[k]].reverse().concat(chain.slice(1)); grew = true; }
    }
    return [chain];
  });
}

/** Cuts a ring to the square from -h to h. */
export function clip(ring, h) {
  let out = ring;
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
    const input = out, ok = (p) => p[axis] * sign <= h;
    out = [];
    input.forEach((a, i) => {
      const b = input[(i + 1) % input.length], cross = () => { const t = (h * sign - a[axis]) / (b[axis] - a[axis]), p = [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)]; p[axis] = h * sign; return p; };
      if (ok(a)) { out.push(a); if (!ok(b)) out.push(cross()); } else if (ok(b)) out.push(cross());
    });
    if (out.length < 3) return null;
  }
  return tidy(out);
}

/** Cuts a line to the square, giving the pieces inside it. */
export function clipLine(line, h) {
  const pieces = [];
  let now = null;
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], d = [b[0] - a[0], b[1] - a[1]];
    let t0 = 0, t1 = 1;
    for (const k of [0, 1]) {
      if (!d[k]) { if (Math.abs(a[k]) > h) t1 = -1; continue; }
      const [u, v] = [(-h - a[k]) / d[k], (h - a[k]) / d[k]].sort((x, y) => x - y);
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    }
    if (t0 >= t1) { now = null; continue; }
    const at = (t) => (t === 0 ? a : t === 1 ? b : [a[0] + d[0] * t, a[1] + d[1] * t].map((v) => Math.max(-h, Math.min(h, Math.round(v)))));
    if (!now || t0 > 0) pieces.push((now = [at(t0)]));
    now.push(at(t1));
    if (t1 < 1) now = null;
  }
  return pieces.filter((p) => p.length > 1);
}

/** Land from coastlines. OpenStreetMap keeps land on the left of every coastline, so open ends are joined counterclockwise around the edge. Null means no coast, so everything is land. */
export function landFrom(coasts, h) {
  if (!coasts.length) return null;
  const chains = join(coasts, false), land = [], open = [];
  for (const c of chains) {
    if (same(c[0], c.at(-1))) {
      if (c.every(([x, y]) => Math.abs(x) <= h && Math.abs(y) <= h)) { if (area(c.slice(0, -1)) > 0) land.push(c.slice(0, -1)); continue; }
      // Start a big ring outside the square, so cutting it doesn't split one piece in two.
      const out = c.findIndex(([x, y]) => Math.abs(x) > h || Math.abs(y) > h);
      open.push(...clipLine([...c.slice(out), ...c.slice(1, out + 1)], h));
    } else open.push(...clipLine(c, h));
  }
  // How far around the edge a point is, counterclockwise from the lower right corner.
  const around = ([x, y]) => (x >= h ? y + h : y >= h ? 2 * h + (h - x) : x <= -h ? 4 * h + (h - y) : 6 * h + (x + h));
  const corners = [[h, h], [-h, h], [-h, -h], [h, -h]], total = 8 * h;
  const edge = ([x, y]) => Math.max(Math.abs(x), Math.abs(y)) >= h - 1;
  const usable = open.filter((c) => edge(c[0]) && edge(c.at(-1)));
  const left = new Set(usable);
  for (const first of usable) {
    if (!left.has(first)) continue;
    const ring = [];
    for (let c = first; c && left.has(c); ) {
      left.delete(c);
      ring.push(...c);
      const from = around(c.at(-1)), ahead = (p) => (around(p) - from + total) % total;
      const next = [first, ...left].sort((a, b) => ahead(a[0]) - ahead(b[0]))[0], gap = ahead(next[0]);
      ring.push(...corners.filter((p) => ahead(p) > 0 && ahead(p) < gap).sort((a, b) => ahead(a) - ahead(b)));
      c = next;
    }
    const r = tidy(ring);
    if (r) land.push(r);
  }
  return land;
}

/** Cuts a ring to a box of [west, south, east, north]. Gives null when nothing is left. */
export function clipBox(ring, box) {
  let out = ring;
  for (const [axis, side, at] of [[0, -1, box[0]], [1, -1, box[1]], [0, 1, box[2]], [1, 1, box[3]]]) {
    const input = out, ok = (p) => (p[axis] - at) * side <= 0;
    out = [];
    input.forEach((a, i) => {
      const b = input[(i + 1) % input.length];
      if (ok(a)) out.push(a);
      if (ok(a) === ok(b)) return;
      const t = (at - a[axis]) / (b[axis] - a[axis]), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      p[axis] = at;
      out.push(p);
    });
    if (out.length < 3) return null;
  }
  return out;
}

/** Cuts a line to a box, giving the pieces inside it. Points can carry a height, which is worked out where the line is cut. */
export function clipPath(line, box) {
  const pieces = [];
  let now = null;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1];
    let t0 = 0, t1 = 1;
    for (const k of [0, 1]) {
      const d = b[k] - a[k];
      if (!d) { if (a[k] < box[k] || a[k] > box[k + 2]) t1 = -1; continue; }
      const [u, v] = [(box[k] - a[k]) / d, (box[k + 2] - a[k]) / d].sort((x, y) => x - y);
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    }
    if (t0 >= t1) { now = null; continue; }
    const at = (t) => (t === 0 ? a : t === 1 ? b : a.map((v, k) => v + (b[k] - v) * t));
    if (!now || t0 > 0) pieces.push((now = [at(t0)]));
    now.push(at(t1));
    if (t1 < 1) now = null;
  }
  return pieces;
}
