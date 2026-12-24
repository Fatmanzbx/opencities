// A small sculpting kit: describe a solid as a distance function (below 0 is inside), get a smooth mesh.
import { writeFileSync } from "node:fs";

export const { abs, min, max, sin, cos, exp, sqrt, hypot, PI, sign, floor } = Math;
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
export const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
/** Joins, cuts and overlaps with a soft edge `k` meters wide. */
export const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const both = (a, b, k) => -join(-a, -b, k);
export const cut = (a, b, k) => -join(-a, b, k);
export const ball = (x, y, z, r) => hypot(x, y, z) - r;
export const egg = (x, y, z, a, b, c) => { const k = hypot(x / a, y / b, z / c), g = hypot(x / (a * a), y / (b * b), z / (c * c)); return g < 1e-9 ? -min(a, b, c) : (k * (k - 1)) / g; };
export const box = (x, y, z, a, b, c, r = 0) => { const u = abs(x) - a + r, v = abs(y) - b + r, w = abs(z) - c + r; return hypot(max(u, 0), max(v, 0), max(w, 0)) + min(max(u, v, w), 0) - r; };
/** A rod from one point to another whose thickness changes along the way. */
export const rod = (x, y, z, [ax, ay, az], [bx, by, bz], r1, r2 = r1) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(r1, r2, t); };
/** A smooth curve through [at, value] points. */
export const curve = (points) => (x) => {
  const n = points.length;
  if (x <= points[0][0]) return points[0][1];
  if (x >= points[n - 1][0]) return points[n - 1][1];
  let i = 0;
  while (x > points[i + 1][0]) i++;
  const [x0, y0] = points[i], [x1, y1] = points[i + 1], h = x1 - x0, t = (x - x0) / h, slope = (j) => (j <= 0 || j >= n - 1 ? 0 : (points[j + 1][1] - points[j - 1][1]) / (points[j + 1][0] - points[j - 1][0]));
  const m0 = i ? slope(i) : (y1 - y0) / h, m1 = i + 1 < n - 1 ? slope(i + 1) : (y1 - y0) / h;
  return (2 * t ** 3 - 3 * t * t + 1) * y0 + (t ** 3 - 2 * t * t + t) * h * m0 + (3 * t * t - 2 * t ** 3) * y1 + (t ** 3 - t * t) * h * m1;
};
/** Distance to a flat outline of [u, v] points. */
export const outline = (points) => (u, v) => {
  let d = Infinity, inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j], ex = bx - ax, ey = by - ay, t = clamp(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey));
    d = min(d, hypot(u - ax - ex * t, v - ay - ey * t));
    if (ay > v !== by > v && u < (ex * (v - ay)) / ey + ax) inside = !inside;
  }
  return inside ? -d : d;
};
const hash = (i, j, k) => { const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - floor(s); };
/** Smooth random bumps from -1 to 1. */
export const noise = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), at = (a, b, c) => hash(i + a, j + b, k + c);
  return 2 * mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w) - 1;
};
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

const slopeOf = (f, x, y, z, e) => { const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]; };

/** Surface nets: one vertex in every cell the surface crosses, pulled onto the true surface. */
export function mesh(f, [x0, y0, z0, x1, y1, z1], cell, fine = cell * 0.4) {
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, v = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  // Look at coarse blocks first, and only sample closely where a surface could be.
  const B = 6, far = B * cell * 2.4;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const rough = f(x0 + (I + B / 2) * cell, y0 + (J + B / 2) * cell, z0 + (K + B / 2) * cell), skip = abs(rough) > far;
    for (let k = K; k < min(K + B, nz); k++) for (let j = J; j < min(J + B, ny); j++) for (let i = I; i < min(I + B, nx); i++) v[id(i, j, k)] = skip ? rough : f(x0 + i * cell, y0 + j * cell, z0 + k * cell);
  }
  const where = new Int32Array(v.length).fill(-1), position = [], normal = [], index = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0;
    const c = (a, b, d) => v[id(i + a, j + b, k + d)];
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (const [p, q, axis] of [[c(0, a, b), c(1, a, b), 0], [c(a, 0, b), c(a, 1, b), 1], [c(a, b, 0), c(a, b, 1), 2]]) {
      if (p < 0 === q < 0) continue;
      const t = p / (p - q); n++;
      if (axis === 0) { sx += t; sy += a; sz += b; } else if (axis === 1) { sx += a; sy += t; sz += b; } else { sx += a; sy += b; sz += t; }
    }
    if (!n) continue;
    let p = [x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell];
    for (let turn = 0; turn < 3; turn++) { const g = slopeOf(f, ...p, fine), d = clamp(f(...p) / max(g[3], 0.3), -cell * 0.5, cell * 0.5); p = p.map((q, a) => q - g[a] * d); }
    where[id(i, j, k)] = position.length / 3;
    position.push(...p); normal.push(...slopeOf(f, ...p, fine).slice(0, 3));
  }
  const face = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[id(i, j, k)] < 0, at = (a, b, c) => where[id(i - a, j - b, k - c)];
    if (s !== v[id(i + 1, j, k)] < 0) face(at(0, 1, 1), at(0, 0, 1), at(0, 0, 0), at(0, 1, 0), !s);
    if (s !== v[id(i, j + 1, k)] < 0) face(at(1, 0, 1), at(1, 0, 0), at(0, 0, 0), at(0, 0, 1), !s);
    if (s !== v[id(i, j, k + 1)] < 0) face(at(1, 1, 0), at(0, 1, 0), at(0, 0, 0), at(1, 0, 0), !s);
  }
  return { position, normal, index };
}

/** How open a spot is to the sky and surroundings, from 0 to 1. Baked in, so creases read as creases. */
export const openness = (scene, reach) => (p, n) => { let dark = 0; for (const [d, w] of [[0.12, 0.3], [0.3, 0.35], [0.65, 0.3], [1, 0.25]]) { const r = d * reach; dark += w * clamp(1 - scene(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r) / r); } return 1 - 0.8 * min(1, dark); };

/** Drops triangles where the surface is nearly flat. `error` is how far it may move, in meters. */
export async function lighten(part, error) {
  const { MeshoptSimplifier: S } = await import("three/examples/jsm/libs/meshopt_simplifier.module.js");
  await S.ready;
  const n = part.position.length / 3, at = Float32Array.from(part.position), size = S.getScale(at, 3), extra = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { extra[i * 6 + k] = part.normal[i * 3 + k]; extra[i * 6 + 3 + k] = part.color[i][k]; }
  const [index] = S.simplifyWithAttributes(Uint32Array.from(part.index), at, 3, extra, 6, [0.12, 0.12, 0.12, 0.08, 0.08, 0.08], null, 0, error / size, []);
  const moved = new Map(), out = { name: part.name, position: [], normal: [], color: [], index: [], ...(part.skin && { skin: [] }) };
  for (const i of index) {
    if (!moved.has(i)) { moved.set(i, moved.size); for (let k = 0; k < 3; k++) { out.position.push(part.position[i * 3 + k]); out.normal.push(part.normal[i * 3 + k]); } out.color.push(part.color[i]); if (part.skin) out.skin.push(part.skin[i]); }
    out.index.push(moved.get(i));
  }
  return out;
}

/** Saves named parts to one compact file that src/model.ts reads. */
export function save(url, parts) {
  const head = [], chunks = [];
  let at = 0, count = 0;
  const put = (array) => { const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad = Buffer.alloc((4 - (b.length % 4)) % 4); chunks.push(b, pad); const from = at; at += b.length + pad.length; return from; };
  for (const { name, position, normal, index, color, skin } of parts) {
    const n = position.length / 3; count += index.length / 3;
    // Positions are whole numbers of 1/32767 of the part's size, and small parts count their corners in 16 bits. Both halve what is sent.
    const scale = position.reduce((m, v) => max(m, abs(v)), 1e-9), wide = n > 65535;
    const out = { name, vertices: n, indices: index.length, scale, wide, position: put(Int16Array.from(position, (v) => Math.round((v / scale) * 32767))), normal: put(Int8Array.from(normal.flatMap((v, i) => (i % 3 === 2 ? [Math.round(v * 127), 0] : [Math.round(v * 127)])))), color: put(Uint8Array.from(color.flatMap((c) => [...c.map((v) => Math.round(clamp(v) * 255)), 255]))), index: put(wide ? Uint32Array.from(index) : Uint16Array.from(index)) };
    if (skin) { out.bones = put(Uint8Array.from(skin.flatMap((s) => s.map(([b]) => b)))); out.weights = put(Uint8Array.from(skin.flatMap((s) => { const w = s.map(([, v]) => Math.round(v * 255)); w[0] += 255 - w.reduce((a, b) => a + b, 0); return w; }))); }
    head.push(out);
  }
  let text = Buffer.from(JSON.stringify(head)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const size = Buffer.alloc(4); size.writeUInt32LE(text.length);
  const all = Buffer.concat([size, text, ...chunks]);
  writeFileSync(url, all);
  console.log(`${url.pathname.split("/").pop()}: ${parts.length} parts, ${count} triangles, ${(all.length / 1e6).toFixed(1)} MB`);
}
