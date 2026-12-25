// Simple tools for drawing landmarks in code, and for saving them as .glb files for npm run landmark.
const { PI, cos, sin, hypot, max, abs } = Math;
export const sub = (a, b) => a.map((v, i) => v - b[i]), plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, mix = (a, b, t) => a + (b - a) * t;
/** Reads a value from [at, value] pairs, in straight lines. */
export const along = (list, t) => { for (let i = 1; i < list.length; i++) if (t <= list[i][0]) return mix(list[i - 1][1], list[i][1], max(0, (t - list[i - 1][0]) / (list[i][0] - list[i - 1][0]))); return list.at(-1)[1]; };

/** Triangles by material. Meters: east, up, south. */
export function shape() {
  const sets = new Map();
  const s = {
    sets,
    tri(m, a, b, c) { if (!sets.has(m)) sets.set(m, []); sets.get(m).push(...a, ...b, ...c); },
    quad(m, a, b, c, d) { s.tri(m, a, b, c); s.tri(m, a, c, d); },
    /** A straight bar with a square section. */
    bar(m, a, b, w, h = w) {
      const d = unit(sub(b, a)), side = unit(cross(d, abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), up = cross(side, d), at = (p, i, j) => plus(plus(p, side, (i * w) / 2), up, (j * h) / 2), k = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      k.forEach(([i, j], n) => { const [x, y] = k[(n + 1) % 4]; s.quad(m, at(a, i, j), at(a, x, y), at(b, x, y), at(b, i, j)); });
      s.quad(m, ...k.map(([i, j]) => at(b, i, j))); s.quad(m, ...[...k].reverse().map(([i, j]) => at(a, i, j)));
    },
    /** Rings of points joined into a skin, from the bottom up. Points run counterclockwise seen from above. */
    skin(m, rings, { cap = true, base = false } = {}) {
      for (let i = 0; i + 1 < rings.length; i++) { const a = rings[i], b = rings[i + 1]; a.forEach((p, k) => { const n = (k + 1) % a.length; s.quad(m, p, a[n], b[n], b[k]); }); }
      const mid = (r) => r.reduce((t, p) => plus(t, p, 1 / r.length), [0, 0, 0]);
      if (cap) { const r = rings.at(-1), c = mid(r); r.forEach((p, k) => s.tri(m, c, p, r[(k + 1) % r.length])); }
      if (base) { const r = rings[0], c = mid(r); r.forEach((p, k) => s.tri(m, c, r[(k + 1) % r.length], p)); }
    },
    box(m, x, z, w, d, y0, y1) { s.skin(m, [y0, y1].map((y) => rect(x, z, w, d, y)), { base: true }); },
    turn(degrees) { const a = (degrees * PI) / 180, c = cos(a), d = sin(a); for (const p of sets.values()) for (let i = 0; i < p.length; i += 3) [p[i], p[i + 2]] = [p[i] * c + p[i + 2] * d, p[i + 2] * c - p[i] * d]; return s; },
  };
  return s;
}
export const rect = (x, z, w, d, y) => [[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]];
export const round = (r, y, n = 32, x = 0, z = 0) => Array.from({ length: n }, (_, i) => [x + r * cos((i / n) * 2 * PI), y, z - r * sin((i / n) * 2 * PI)]);

/** Materials are written as "surface #color". `normals` is optional: smooth directions for a material, one for each corner. */
export function glb({ sets, normals }) {
  const line = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), chunks = [], g = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [] }], materials: [], accessors: [], bufferViews: [], buffers: [] };
  let at = 0;
  for (const [m, p] of sets) {
    const [name, hex] = m.split(" "), b = Buffer.from(new Float32Array(p).buffer), i = g.materials.length;
    g.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...[1, 3, 5].map((k) => line(parseInt(hex.slice(k, k + 2), 16) / 255)), 1], metallicFactor: 0 } });
    g.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length });
    g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType: 5126, count: p.length / 3, type: "VEC3" });
    const part = { attributes: { POSITION: g.accessors.length - 1 }, material: i };
    g.meshes[0].primitives.push(part);
    chunks.push(b); at += b.length;
    if (!normals?.has(m)) continue;
    const n = Buffer.from(new Float32Array(normals.get(m)).buffer);
    g.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: n.length });
    part.attributes.NORMAL = g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType: 5126, count: p.length / 3, type: "VEC3" }) - 1;
    chunks.push(n); at += n.length;
  }
  g.buffers.push({ byteLength: at });
  let head = JSON.stringify(g); head += " ".repeat((4 - (head.length % 4)) % 4);
  const u = (...v) => Buffer.from(new Uint32Array(v).buffer);
  return Buffer.concat([u(0x46546c67, 2, 28 + head.length + at, head.length, 0x4e4f534a), Buffer.from(head), u(at, 0x004e4942), ...chunks]);
}
