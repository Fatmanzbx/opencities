// Packs a landmark's 3D model twice: a light shape for the map, and a detailed one that loads only when someone comes close.
import { gunzipSync, gzipSync } from "node:zlib";
import { MeshoptEncoder, MeshoptSimplifier as M } from "meshoptimizer";
import sharp from "sharp";

/** The kinds of surface, by number, as the viewer draws them. A lit picture glows after dark, as a clock face does. */
export const SURFACES = ["stone blocks", "smooth stone", "brick", "slate or lead", "paint", "metal", "gold", "dull", "glass", "lamp", "lit picture", "picture"];
const PICTURE = 10, LAMP = 9, GLASS = 8;
/** At most this many triangles in the detailed shape, the one for phones and the light one. */
const MOST = 250_000, PHONE = 45_000, LIGHT = 5000;
const hex = (c) => c.toString(16).padStart(6, "0"), length = (v) => Math.hypot(...v);
const crossOf = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
/** How different two colors look, near enough. */
const apart = (a, b) => Math.hypot((a >> 16) - (b >> 16), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255));

/**
 * Loose triangles: meters east, up and south from the landmark's own spot.
 * `position` and `normal` hold 9 numbers for each triangle, `uv` 6, `color` 3 (as 0xrrggbb) and `kind` 1.
 * A pictured triangle also says which picture on the sheet it shows (`picture`), and the color (`flat`) and surface (`under`) that stand in for it from far away.
 */
export function soup() { return { position: [], normal: [], uv: [], color: [], kind: [], picture: [], flat: [], under: [] }; }
/** A sheet holds this many pictures, and one triangle can repeat its picture this many times. */
export const PICTURES = 16, REPEATS = 32;

/** A pictured triangle's corners, moved so they start in the first copy of the picture. Null when it repeats too often to draw. */
export function repeated(uv) {
  const low = [0, 1].map((j) => Math.floor(Math.min(...uv.map((e) => e[j])) + 1e-3)), at = uv.map((e) => e.map((v, j) => v - low[j])), most = [0, 1].map((j) => Math.max(...at.map((e) => e[j])));
  if (Math.max(...most) > REPEATS) return null;
  // Edges of a single copy stay just inside it, or the far edge would start the next copy.
  return at.map((e) => e.map((v, j) => (most[j] <= 1.001 ? Math.min(0.9995, Math.max(0.0005, v)) : Math.max(0, v))));
}
/** Puts pictures of any size on one sheet. Each gets `x` and `y`, and `spots` says where each is, as parts of the sheet. */
export async function sheetOf(pictures) {
  if (!pictures.length) return { sheet: null, spots: [] };
  let x = 0, y = 0, row = 0;
  const wide = Math.max(pictures.length > 1 ? 2048 : 1, ...pictures.map((p) => p.w));
  for (const p of [...pictures].sort((a, b) => b.h - a.h)) { if (x + p.w > wide) { x = 0; y += row; row = 0; } Object.assign(p, { x, y }); x += p.w; row = Math.max(row, p.h); }
  const high = y + row, sheet = await sharp({ create: { width: wide, height: high, channels: 4, background: "#0000" } }).composite(pictures.map((p) => ({ input: p.data, left: p.x, top: p.y }))).png().toBuffer();
  return { sheet, spots: pictures.map((p) => [(p.x + 0.5) / wide, (p.y + 0.5) / high, (p.w - 1) / wide, (p.h - 1) / high]) };
}

/** Colors a file can hold, commonest first. */
function paletteOf(colors, most) {
  const count = new Map(), near = new Map();
  for (const c of colors) count.set(c, (count.get(c) ?? 0) + 1);
  const list = [...count].sort((a, b) => b[1] - a[1]).slice(0, most).map(([c]) => c);
  return { list, of(c) { if (!near.has(c)) near.set(c, list.reduce((b, e, i) => (apart(e, c) < apart(list[b], c) ? i : b), 0)); return near.get(c); } };
}

/** Joins corners that are the same in every way. `fine` is the smallest step a position can take, in meters. */
function weld(s, fine) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], palette = paletteOf(s.color, 255);
  s.position.forEach((v, i) => { low[i % 3] = Math.min(low[i % 3], v); high[i % 3] = Math.max(high[i % 3], v); });
  const step = Math.max(fine, Math.max(...high.map((v, j) => v - low[j])) / 65535), at = new Map(), corners = [], triangles = [];
  for (let t = 0; t < s.kind.length; t++) {
    const three = [0, 1, 2].map((k) => {
      const v = t * 3 + k, q = [0, 1, 2].map((j) => Math.round((s.position[v * 3 + j] - low[j]) / step)), n = [0, 1, 2].map((j) => Math.round(s.normal[v * 3 + j] * 31)), uv = s.kind[t] >= PICTURE ? [Math.round((s.uv[v * 2] / REPEATS) * 65535), Math.round((s.uv[v * 2 + 1] / REPEATS) * 65535)] : [0, 0], kind = s.kind[t] + (s.kind[t] >= PICTURE ? s.picture[t] * 16 : 0), c = palette.of(s.color[v]);
      const key = `${q},${n},${uv},${c},${kind}`;
      if (!at.has(key)) { at.set(key, corners.length); corners.push({ q, n, uv, c, kind }); }
      return at.get(key);
    });
    if (three[0] !== three[1] && three[1] !== three[2] && three[0] !== three[2]) triangles.push(...three);
  }
  return { low, high, step, palette: palette.list, corners, triangles };
}

/** Removes corners that change nothing you could see from the street. */
function tidy(m, error) {
  const place = new Float32Array(m.corners.flatMap((c) => c.q.map((v) => v * m.step))), about = new Float32Array(m.corners.flatMap((c) => [...c.n.map((v) => v / 31), c.kind * 2, c.c])), lock = new Uint8Array(m.corners.map((c) => Number(c.kind >= PICTURE)));
  const [list] = M.simplifyWithAttributes(new Uint32Array(m.triangles), place, 3, about, 5, [0.4, 0.4, 0.4, 2, 2], lock, 3, error, ["ErrorAbsolute"]);
  return { ...m, triangles: [...list] };
}

/** Splits long sides, because shade is kept only at corners. Without this, a wall whose corners sit under a ledge goes dark all over. `long` is in meters. */
export function split(m, long = 5) {
  const many = m.triangles.length / 3, most = Math.min(MOST, many * 2 + 6000);
  for (let limit = long; ; limit *= 1.4) {
    const corners = [...m.corners], middles = new Map(), out = [], stack = [];
    for (let i = m.triangles.length - 3; i >= 0; i -= 3) stack.push(m.triangles.slice(i, i + 3));
    const far = (a, b) => length(corners[a].q.map((v, j) => v - corners[b].q[j])) * m.step;
    // Two triangles that share a side also share its middle, so no gap opens between them.
    const middle = (a, b) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!middles.has(key)) { const [p, r] = [corners[a], corners[b]], sum = p.n.map((v, j) => v + r.n[j]), l = length(sum) || 1; middles.set(key, corners.length); corners.push({ ...p, q: p.q.map((v, j) => Math.round((v + r.q[j]) / 2)), n: sum.map((v) => Math.round((v / l) * 31)) }); }
      return middles.get(key);
    };
    while (stack.length && out.length / 3 + stack.length <= most) {
      const t = stack.pop(), sides = [0, 1, 2].map((k) => far(t[k], t[(k + 1) % 3])), k = sides.indexOf(Math.max(...sides));
      if (sides[k] <= limit || corners[t[0]].kind >= PICTURE) { out.push(...t); continue; }
      const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], n = middle(a, b);
      stack.push([a, n, c], [n, b, c]);
    }
    if (!stack.length) return { ...m, corners, triangles: out };
    if (limit > 200) return m;
  }
}

/** How much of the sky each corner sees, from 96 sides. This is the soft shade under ledges and between columns. */
function openness({ corners, triangles, low, high, step }) {
  const side = 1400, mid = low.map((v, j) => (v + high[j]) / 2), radius = length(high.map((v, j) => v - low[j])) / 2 + 1, cell = (2 * radius) / side, n = corners.length;
  const at = new Float32Array(n * 3), eye = new Float32Array(n * 3), middle = new Float32Array(n * 4), open = new Float32Array(n), all = new Float32Array(n), depth = new Float32Array(side * side), px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
  corners.forEach((c, i) => { for (const j of [0, 1, 2]) at[i * 3 + j] = c.q[j] * step + low[j] - mid[j]; });
  for (let i = 0; i < triangles.length; i += 3) for (let k = 0; k < 3; k++) { for (const j of [0, 1, 2]) middle[triangles[i + k] * 4 + j] += (at[triangles[i] * 3 + j] + at[triangles[i + 1] * 3 + j] + at[triangles[i + 2] * 3 + j]) / 3; middle[triangles[i + k] * 4 + 3]++; }
  // Each corner looks from a little way out and toward the middle of its own surface, so it doesn't see itself.
  corners.forEach((c, i) => {
    const count = middle[i * 4 + 3] || 1, to = [0, 1, 2].map((j) => middle[i * 4 + j] / count - at[i * 3 + j]), far = length(to) || 1, k = Math.min(0.25, far * 0.3) / far;
    for (const j of [0, 1, 2]) eye[i * 3 + j] = at[i * 3 + j] + (c.n[j] / 31) * 0.12 + to[j] * k;
  });
  for (let d = 0; d < 96; d++) {
    const up = ((d + 0.5) / 96) * 0.97 + 0.02, turn = d * 2.399963, flat = Math.sqrt(1 - up * up), dir = [Math.cos(turn) * flat, up, Math.sin(turn) * flat], a = [-dir[2] / flat, 0, dir[0] / flat], b = [dir[1] * a[2] - dir[2] * a[1], dir[2] * a[0] - dir[0] * a[2], dir[0] * a[1] - dir[1] * a[0]];
    const along = (list, i, v) => list[i * 3] * v[0] + list[i * 3 + 1] * v[1] + list[i * 3 + 2] * v[2];
    depth.fill(-Infinity);
    for (let i = 0; i < n; i++) { px[i] = (along(at, i, a) + radius) / cell; py[i] = (along(at, i, b) + radius) / cell; pz[i] = along(at, i, dir); }
    for (let i = 0; i < triangles.length; i += 3) {
      const p = triangles[i], q = triangles[i + 1], r = triangles[i + 2], area = (py[q] - py[r]) * (px[p] - px[r]) + (px[r] - px[q]) * (py[p] - py[r]);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(px[p], px[q], px[r]) - 0.5)), x1 = Math.min(side - 1, Math.floor(Math.max(px[p], px[q], px[r]) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(py[p], py[q], py[r]) - 0.5)), y1 = Math.min(side - 1, Math.floor(Math.max(py[p], py[q], py[r]) - 0.5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((py[q] - py[r]) * (x + 0.5 - px[r]) + (px[r] - px[q]) * (y + 0.5 - py[r])) / area, v = ((py[r] - py[p]) * (x + 0.5 - px[r]) + (px[p] - px[r]) * (y + 0.5 - py[r])) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = u * pz[p] + v * pz[q] + (1 - u - v) * pz[r];
        if (z > depth[y * side + x]) depth[y * side + x] = z;
      }
    }
    for (let i = 0; i < n; i++) {
      const w = (corners[i].n[0] * dir[0] + corners[i].n[1] * dir[1] + corners[i].n[2] * dir[2]) / 31;
      if (w <= 0.02) continue;
      const x = Math.floor((along(eye, i, a) + radius) / cell), y = Math.floor((along(eye, i, b) + radius) / cell);
      all[i] += w;
      if (x < 0 || y < 0 || x >= side || y >= side || depth[y * side + x] < along(eye, i, dir) + cell * 1.2 + 0.1) open[i] += w;
    }
  }
  return corners.map((_, i) => (all[i] ? open[i] / all[i] : 0.5));
}

/** Writes a shape as changes from one corner to the next, one byte plane at a time, which compresses well. near.ts reads it. */
function write(m, picture, spots) {
  const index = new Uint32Array(m.triangles), [to, n] = MeshoptEncoder.reorderMesh(index, true, true), open = openness(m), order = new Array(n), out = [];
  to.forEach((v, from) => { if (v !== 0xffffffff) order[v] = from; });
  const corners = order.map((i) => m.corners[i]), planes = (list, count = 3) => { for (let k = 0; k < count; k++) out.push(Buffer.from(Uint8Array.from(list, (v) => (v >> (8 * k)) & 255))); };
  let newest = 0;
  planes(Array.from(index, (v) => { const back = newest - v; if (v === newest) newest++; return back; }));
  for (const j of [0, 1, 2]) { let was = 0; planes(corners.map((c) => { const d = c.q[j] - was; was = c.q[j]; return (d << 1) ^ (d >> 31); })); }
  for (const j of [0, 1, 2]) planes(corners.map((c) => c.n[j]), 1);
  planes(corners.map((c) => c.kind), 1);
  planes(corners.map((c) => c.c), 1);
  planes(order.map((i) => Math.round(open[i] * 31)), 1);
  const drawn = corners.filter((c) => c.kind >= PICTURE);
  out.push(Buffer.from(new Uint16Array(drawn.flatMap((c) => c.uv)).buffer));
  const head = Buffer.from(JSON.stringify({ corners: n, faces: index.length / 3, low: m.low.map((v) => Math.round(v * 1000) / 1000), step: m.step, palette: m.palette.map(hex).join(""), drawn: drawn.length, picture: picture.length, ...(spots.length && { spots: spots.map((r) => r.map((v) => Math.round(v * 1e5) / 1e5)) }) })), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return gzipSync(Buffer.concat([size, head, ...out, picture]), { level: 9 });
}

/** Triangles with fewer corners, for phones and for the map. Colors stay in their own places, and pictures stay whole unless `flat` turns them into colors. */
function fewer(s, most, error, { colors, crumbs = 0 }) {
  const groups = new Map(), kept = soup(), palette = paletteOf(s.color, colors);
  const copy = (t) => { for (let k = 0; k < 9; k++) { kept.position.push(s.position[t * 9 + k]); kept.normal.push(s.normal[t * 9 + k]); } for (let k = 0; k < 6; k++) kept.uv.push(s.uv[t * 6 + k]); for (let k = 0; k < 3; k++) kept.color.push(s.color[t * 3 + k]); kept.kind.push(s.kind[t]); kept.picture.push(s.picture[t]); };
  for (let t = 0; t < s.kind.length; t++) {
    if (s.kind[t] >= PICTURE) { copy(t); continue; }
    const c = palette.of(s.color[t * 3]), key = `${s.kind[t]},${c}`;
    if (!groups.has(key)) groups.set(key, { kind: s.kind[t], color: palette.list[c], at: new Map(), place: [], index: [] });
    const g = groups.get(key), three = [0, 1, 2].map((k) => { const p = [0, 1, 2].map((j) => Math.round(s.position[t * 9 + k * 3 + j] * 50) / 50), name = p.join(); if (!g.at.has(name)) { g.at.set(name, g.place.length / 3); g.place.push(...p); } return g.at.get(name); });
    if (three[0] !== three[1] && three[1] !== three[2] && three[0] !== three[2]) g.index.push(...three);
  }
  const start = [...groups.values()].filter((g) => g.index.length).map((g) => ({ ...g, place: new Float32Array(g.place) }));
  const room = Math.max(1, most - kept.kind.length);
  let made = start;
  for (let e = Math.min(0.03, error); ; e *= 1.3) {
    const now = Math.min(e, error);
    made = start.map((g) => ({ ...g, index: M.simplify(new Uint32Array(g.index), g.place, 3, 0, now, ["ErrorAbsolute", ...(now > crumbs && crumbs ? ["Prune"] : [])])[0] }));
    if (now === error || made.reduce((n, g) => n + g.index.length / 3, 0) <= room) break;
  }
  for (const g of made) {
    // Faces that meet gently share their light, so domes and columns stay round.
    const at = (v) => [g.place[v * 3], g.place[v * 3 + 1], g.place[v * 3 + 2]], around = new Map(), own = [];
    for (let i = 0; i < g.index.length; i += 3) { const n = crossOf(at(g.index[i]), at(g.index[i + 1]), at(g.index[i + 2])); own.push(n); for (let k = 0; k < 3; k++) { const v = g.index[i + k]; if (!around.has(v)) around.set(v, []); around.get(v).push(n); } }
    own.forEach((n, f) => {
      const size = length(n);
      if (size < 1e-6) return;
      for (let k = 0; k < 3; k++) {
        const v = g.index[f * 3 + k], sum = [0, 0, 0];
        for (const o of around.get(v)) if ((o[0] * n[0] + o[1] * n[1] + o[2] * n[2]) / size > 0.79 * length(o)) for (const j of [0, 1, 2]) sum[j] += o[j];
        const l = length(sum) || 1;
        kept.position.push(...at(v)); kept.normal.push(...sum.map((q) => q / l)); kept.uv.push(0, 0); kept.color.push(g.color);
      }
      kept.kind.push(g.kind);
      kept.picture.push(0);
    });
  }
  return kept;
}

/** Shows pictured triangles in their usual color instead. */
const unpictured = (s, which) => ({ ...s, color: s.color.map((c, i) => { const t = Math.floor(i / 3); return s.kind[t] >= PICTURE && which(t) ? s.flat[t] : c; }), kind: s.kind.map((k, t) => (k >= PICTURE && which(t) ? s.under[t] : k)) });

/** Both close-up files. `sheet` and `spots` come from sheetOf. */
export async function packNear(s, { sheet, spots }) {
  await Promise.all([M.ready, MeshoptEncoder.ready]);
  M.useExperimentalFeatures = true;
  const drawn = async (most, wide) => {
    if (!sheet) return Buffer.alloc(0);
    const { width } = await sharp(sheet).metadata();
    for (let w = Math.min(width, wide); ; w = Math.round(w * 0.85)) { const made = await sharp(sheet).resize(w).webp({ quality: 80 }).toBuffer(); if (made.length <= most || w < 200) return made; }
  };
  const whole = weld(s, 0.008);
  let full, error = 0.012;
  for (; ; error *= 1.7) { const m = split(tidy(whole, error)); if (m.triangles.length / 3 <= MOST || error > 0.3) { full = write(m, await drawn(320 * 1024, 2048), spots); if (full.length <= 1160 * 1024 || error > 0.3) break; } }
  // Clock faces and signs stay on phones. A texture over a whole building would keep every triangle, so there it becomes a color.
  const often = new Map();
  s.kind.forEach((k, t) => k >= PICTURE && often.set(s.picture[t], (often.get(s.picture[t]) ?? 0) + 1));
  const plain = unpictured(s, (t) => often.get(s.picture[t]) > 2500), picture = await drawn(90 * 1024, 1024);
  // A very ornate one gives up more detail until a phone can take it.
  let small;
  for (let most = PHONE, error = 0.3; ; most *= 0.75, error *= 1.4) { small = write(split(weld(fewer(plain, most, error, { colors: 60 }), 0.03), 7), picture, spots); if (small.length <= 580 * 1024 || error > 3) break; }
  return { full, small, faces: facesOf(full), smallFaces: facesOf(small) };
}
const facesOf = (file) => { const b = gunzipSync(file); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()).faces; };

/** The light shape, as `corners` and `faces` in a model file. A very long building, such as a palace, gives up more small detail until it fits the limit. */
export async function lightShape(s) {
  for (let error = 0.6; ; error *= 1.25) { const m = await lighter(s, error); if (error > 2 || JSON.stringify(m).length < 560 * 1024) return m; }
}
async function lighter(s, error) {
  await M.ready;
  M.useExperimentalFeatures = true;
  const far = unpictured(s, () => true), plain = { ...far, kind: far.kind.map((k) => (k === GLASS || k === LAMP ? k : 0)) };
  let glass = 0, all = 0;
  for (let t = 0; t < s.kind.length; t++) { const [a, b, c] = [0, 3, 6].map((k) => s.position.slice(t * 9 + k, t * 9 + k + 3)), size = length(crossOf(a, b, c)); all += size; if (s.kind[t] === GLASS) glass += size; }
  const m = fewer(plain, LIGHT, error, { colors: 18, crumbs: 0.1 }), at = new Map(), corners = [], groups = new Map();
  for (let t = 0; t < m.kind.length; t++) {
    const three = [0, 1, 2].map((k) => { const p = m.position.slice(t * 9 + k * 3, t * 9 + k * 3 + 3), q = [Math.round(p[0] * 10), Math.round(p[1] * 10), Math.round(-p[2] * 10)], key = q.join(); if (!at.has(key)) { at.set(key, corners.length); corners.push(q); } return at.get(key); });
    if (three[0] === three[1] || three[1] === three[2] || three[0] === three[2]) continue;
    // Only a building that is mostly glass is drawn as a glass front. Panes in a wall are just dark.
    const key = `#${hex(m.color[t * 3])} ${m.kind[t] === GLASS && glass > all * 0.4 ? "glass" : m.kind[t] === LAMP ? "lit" : "plain"}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(...three);
  }
  return { corners: corners.flatMap((c, i) => (i ? c.map((v, j) => v - corners[i - 1][j]) : c)), faces: [...groups].map(([k, f]) => [...k.split(" "), ...f]) };
}
