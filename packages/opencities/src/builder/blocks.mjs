// Draws the small houses of a very dense city as low blocks, because there are far more of them than a phone can draw one by one.
import { area, boxOf, inside, middle, simplify, tidy } from "./geo.mjs";

/** Half meters. Streets are marked on squares this wide. */
const STREET = 8, CELL = 5;
/** How far, in squares, an outline may stray from the houses. Every corner it saves is one the viewer doesn't have to keep. */
const LOOSE = 1.6;
/** Meters the ground may climb under one block. A longer one would be buried at one end and hang in the air at the other. */
const CLIMB = 5;
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** The direction most walls run, from 0 to a quarter turn. */
export function grain(rings) {
  let x = 0, y = 0;
  for (const r of rings) r.forEach(([a, b], i) => { const [c, d] = r[(i + 1) % r.length], long = Math.hypot(c - a, d - b), turn = Math.atan2(d - b, c - a) * 4; x += Math.cos(turn) * long; y += Math.sin(turn) * long; });
  return Math.atan2(y, x) / 4;
}

/** Numbers every piece of ground between the streets. Lines and `h` are in half meters. */
export function betweenStreets(lines, h) {
  const n = Math.ceil((2 * h) / STREET) + 1, land = new Int32Array(n * n), at = (v) => Math.floor((v + h) / STREET);
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
    const [[a, b], [c, d]] = [l[i], l[i + 1]], steps = Math.ceil((Math.hypot(c - a, d - b) / STREET) * 3) || 1;
    for (let s = 0; s <= steps; s++) { const x = at(a + ((c - a) * s) / steps), y = at(b + ((d - b) * s) / steps); if (x >= 0 && y >= 0 && x < n && y < n) land[y * n + x] = -1; }
  }
  let next = 0;
  const stack = [];
  for (let start = 0; start < land.length; start++) {
    if (land[start]) continue;
    next++;
    stack.push(start); land[start] = next;
    while (stack.length) {
      const k = stack.pop(), x = k % n;
      for (const [q, ok] of [[k - 1, x > 0], [k + 1, x < n - 1], [k - n, k >= n], [k + n, k < n * (n - 1)]]) if (ok && !land[q]) { land[q] = next; stack.push(q); }
    }
  }
  /** The piece a point is on, or -1 on a street. */
  return ([x, y]) => { const i = at(x), j = at(y); return i < 0 || j < 0 || i >= n || j >= n ? -1 : land[j * n + i]; };
}

/** One outline around houses that stand close together, square to their walls. `free` says where it may fill a gap. */
export function outlineOf(rings, free = () => true) {
  const turn = grain(rings), c = Math.cos(turn), s = Math.sin(turn), to = ([x, y]) => [x * c + y * s, y * c - x * s], from = ([x, y]) => [Math.round(x * c - y * s), Math.round(x * s + y * c)];
  const turned = rings.map((r) => r.map(to)), [x0, y0, x1, y1] = boxOf(turned.flat()), w = Math.ceil((x1 - x0) / CELL) + 5, t = Math.ceil((y1 - y0) / CELL) + 5, spot = (i, j) => [x0 + (i - 1.5) * CELL, y0 + (j - 1.5) * CELL];
  const solid = new Uint8Array(w * t);
  for (const r of turned) { const [a, b, d, e] = boxOf(r); for (let j = Math.max(2, Math.floor((b - y0) / CELL) + 1); j <= (e - y0) / CELL + 2; j++) for (let i = Math.max(2, Math.floor((a - x0) / CELL) + 1); i <= (d - x0) / CELL + 2; i++) if (inside(spot(i, j), r)) solid[j * w + i] = 1; }
  // Grow by one square and shrink again, which closes narrow gaps and nothing else.
  const wide = new Uint8Array(solid), full = new Uint8Array(solid);
  for (let j = 1; j < t - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (!solid[k] && (solid[k - 1] || solid[k + 1] || solid[k - w] || solid[k + w]) && free(from(spot(i, j)))) wide[k] = 1; }
  for (let j = 1; j < t - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (wide[k] && wide[k - 1] && wide[k + 1] && wide[k - w] && wide[k + w]) full[k] = 1; }
  // Walk around the edge with the inside on the left.
  const edges = new Map(), add = (a, b, c, d) => { const k = b * w + a; (edges.get(k) ?? edges.set(k, []).get(k)).push(d * w + c); };
  for (let j = 1; j < t; j++) for (let i = 1; i < w; i++) if (full[j * w + i]) { if (!full[(j - 1) * w + i]) add(i, j, i + 1, j); if (!full[j * w + i + 1]) add(i + 1, j, i + 1, j + 1); if (!full[(j + 1) * w + i]) add(i + 1, j + 1, i, j + 1); if (!full[j * w + i - 1]) add(i, j + 1, i, j); }
  const out = [];
  for (const first of edges.keys()) while (edges.get(first)?.length) {
    const ring = [];
    for (let k = first; ;) { const next = edges.get(k)?.pop(); if (next === undefined) break; ring.push([k % w, Math.floor(k / w)]); k = next; if (k === first) break; }
    const corners = ring.filter((p, i) => { const a = ring.at(i - 1), b = ring[(i + 1) % ring.length]; return (b[0] - a[0]) * (p[1] - a[1]) !== (b[1] - a[1]) * (p[0] - a[0]); });
    // Courtyards run the other way around, and are left out.
    if (corners.length < 4 || area(corners) <= 0) continue;
    let far = 0;
    corners.forEach((p, i) => { if (Math.hypot(p[0] - corners[0][0], p[1] - corners[0][1]) > Math.hypot(corners[far][0] - corners[0][0], corners[far][1] - corners[0][1])) far = i; });
    const even = [...simplify(corners.slice(0, far + 1), LOOSE).slice(0, -1), ...simplify([...corners.slice(far), corners[0]], LOOSE).slice(0, -1)], r = tidy(even.map(([i, j]) => from([x0 + (i - 2) * CELL, y0 + (j - 2) * CELL])));
    if (r && area(r) >= 25) out.push(r);
  }
  return out;
}

/** Joins small buildings into about `wanted` blocks that never cross a street, and that are smaller on a steep hill, where `up` gives the ground's height. Each stands as high as the middle one of its houses. */
export function mergeHouses(houses, lines, h, wanted, up = null) {
  const piece = betweenStreets(lines, h), groups = new Map(), out = [], most = Math.max(4, Math.ceil((houses.length / wanted) * 1.5));
  for (const b of houses) {
    const c = middle(b.ring), k = [c, ...b.ring].map(piece).find((v) => v > 0) ?? -1;
    (groups.get(k) ?? groups.set(k, []).get(k)).push({ ...b, c, z: up ? up(c) : 0 });
  }
  const split = (list, k) => {
    const turn = grain(list.map((b) => b.ring)), u = [Math.cos(turn), Math.sin(turn)], along = [(b) => b.c[0] * u[0] + b.c[1] * u[1], (b) => b.c[1] * u[0] - b.c[0] * u[1]], spans = along.map((f) => { const v = list.map(f); return v.reduce((a, b) => Math.max(a, b), -Infinity) - v.reduce((a, b) => Math.min(a, b), Infinity); });
    const low = list.reduce((a, b) => Math.min(a, b.z), Infinity), climb = list.reduce((a, b) => Math.max(a, b.z), -Infinity) - low;
    if (list.length > 1 && (list.length > most || Math.max(...spans) > 130 || climb > CLIMB)) {
      const f = climb > CLIMB && list.length <= most ? (b) => b.z : along[spans[0] >= spans[1] ? 0 : 1], sorted = [...list].sort((a, b) => f(a) - f(b)), half = sorted.length >> 1;
      split(sorted.slice(0, half), k); split(sorted.slice(half), k);
      return;
    }
    const height = median(list.map((b) => b.height));
    if (list.length === 1) out.push({ ring: list[0].ring, height, houses: 1 });
    else for (const ring of outlineOf(list.map((b) => b.ring), (q) => piece(q) === k)) out.push({ ring, height, houses: list.length });
  };
  for (const [k, list] of groups) split(list, k);
  return out;
}
