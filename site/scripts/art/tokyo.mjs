// Tokyo's landmarks. Buildings come from PLATEAU, the government's open 3D city model (CC BY 4.0), with typical windows added.
// The towers, temples and gates are original shapes, drawn from published sizes. Run with: node site/scripts/art/tokyo.mjs OUT_FOLDER [name ...]
// Then put each on the map with npm run landmark. The commands are printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ShapeUtils, Vector2 } from "three";

const { PI, cos, sin, hypot, max, min, floor, ceil, abs, atan2 } = Math;
const sub = (a, b) => a.map((v, i) => v - b[i]), plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, mix = (a, b, t) => a + (b - a) * t;
/** Reads a value from [at, value] pairs, in straight lines. */
const along = (list, t) => { for (let i = 1; i < list.length; i++) if (t <= list[i][0]) return mix(list[i - 1][1], list[i][1], max(0, (t - list[i - 1][0]) / (list[i][0] - list[i - 1][0]))); return list.at(-1)[1]; };

/** Triangles by material. Meters: east, up, south. */
function shape() {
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
const rect = (x, z, w, d, y) => [[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]];
const round = (r, y, n = 32, x = 0, z = 0) => Array.from({ length: n }, (_, i) => [x + r * cos((i / n) * 2 * PI), y, z - r * sin((i / n) * 2 * PI)]);

/** Materials are written as "surface #color". */
function glb({ sets }) {
  const line = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), chunks = [], g = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [] }], materials: [], accessors: [], bufferViews: [], buffers: [] };
  let at = 0;
  for (const [m, p] of sets) {
    const [name, hex] = m.split(" "), b = Buffer.from(new Float32Array(p).buffer), i = g.materials.length;
    g.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...[1, 3, 5].map((k) => line(parseInt(hex.slice(k, k + 2), 16) / 255)), 1], metallicFactor: 0 } });
    g.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length });
    g.accessors.push({ bufferView: i, componentType: 5126, count: p.length / 3, type: "VEC3" });
    g.meshes[0].primitives.push({ attributes: { POSITION: i }, material: i });
    chunks.push(b); at += b.length;
  }
  g.buffers.push({ byteLength: at });
  let head = JSON.stringify(g); head += " ".repeat((4 - (head.length % 4)) % 4);
  const u = (...v) => Buffer.from(new Uint32Array(v).buffer);
  return Buffer.concat([u(0x46546c67, 2, 28 + head.length + at, head.length, 0x4e4f534a), Buffer.from(head), u(at, 0x004e4942), ...chunks]);
}

// ---- Buildings from PLATEAU ----

const CACHE = ".cache", CATALOG = "https://api.plateauview.mlit.go.jp/datacatalog/citygml/";
/** One building's detailed surfaces, as [kind, corners] with corners as [lat, lon, height above the sea]. */
async function surfacesOf(id, [lat, lon]) {
  const file = join(CACHE, `plateau-shape-${id}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const d = 0.0012, { cities } = await (await fetch(`${CATALOG}r:${lon - d},${lat - d},${lon + d},${lat + d}`)).json();
  for (const url of new Set(cities.flatMap((c) => (c.files.bldg ?? []).map((f) => f.url)))) {
    const read = new TextDecoder();
    let rest = "";
    for await (const piece of (await fetch(url)).body) {
      rest += read.decode(piece, { stream: true });
      for (let end; (end = rest.indexOf("</bldg:Building>")) >= 0; rest = rest.slice(end + 16)) {
        const text = rest.slice(max(0, rest.indexOf("<bldg:Building ")), end);
        if (!text.slice(0, 120).includes(`bldg_${id}`)) continue;
        const out = [...text.matchAll(/<bldg:(Wall|Roof|Ground|OuterCeiling|OuterFloor|Closure)Surface[ >]([\s\S]*?)<\/bldg:\1Surface>/g)].flatMap(([, kind, body]) => [...body.matchAll(/<gml:posList[^>]*>([^<]+)</g)].map(([, list]) => { const n = list.trim().split(/\s+/).map(Number), r = []; for (let i = 0; i + 5 < n.length; i += 3) r.push(n.slice(i, i + 3)); return [kind, r]; }));
        mkdirSync(CACHE, { recursive: true });
        writeFileSync(file, JSON.stringify(out));
        return out;
      }
    }
  }
  throw new Error(`PLATEAU has no building ${id} there any more.`);
}

/** The stretches of a sloping or upright face at one height, along its own level direction. */
const cuts = (flat, y) => { const x = []; flat.forEach(([u, v], i) => { const [a, b] = flat[(i + 1) % flat.length]; if (v > y !== b > y) x.push(u + ((y - v) / (b - v)) * (a - u)); }); x.sort((a, b) => a - b); return Array.from({ length: x.length >> 1 }, (_, i) => [x[i * 2], x[i * 2 + 1]]); };

/** `wall` and `roof` are materials. `windows` draws panes ("grid"), long strips ("bands") or floor lines ("lines"). */
async function fromPlateau({ id, near, top, wall, roof, windows }) {
  const all = await surfacesOf(id, near), points = all.flatMap(([, r]) => r), box = [0, 1].map((j) => (min(...points.map((p) => p[j])) + max(...points.map((p) => p[j]))) / 2), high = max(...points.map((p) => p[2])), kx = 111320 * cos((box[0] * PI) / 180), s = shape();
  // The highest corner stands at the published height, and anything below the street is left in the ground.
  const to = ([lat, lon, h]) => [(lon - box[1]) * kx, h - high + top, -(lat - box[0]) * 111320];
  for (const [kind, ring] of all) {
    if (kind === "Ground") continue;
    const r = ring.map(to), n = unit(r.reduce((t, p, i) => plus(t, cross(p, r[(i + 1) % r.length])), [0, 0, 0]));
    if (!Number.isFinite(n[0]) || max(...r.map((p) => p[1])) < 0.2) continue;
    const upright = abs(n[1]) < 0.75, u = upright ? unit([n[2], 0, -n[0]]) : unit(cross(n, [0, 0, 1])), v = cross(n, u), flat = r.map((p) => new Vector2(dot(p, u), dot(p, v)));
    const m = kind === "Roof" ? roof : upright ? wall : roof;
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat, [])) { const t = [r[a], r[b], r[c]]; if (dot(cross(sub(t[1], t[0]), sub(t[2], t[0])), n) < 0) t.reverse(); s.tri(m, ...t); }
    if (!upright || kind === "Roof" || !windows) continue;
    const at = (x, y, out) => { const flat = [u[0] * x, y, u[2] * x], k = (dot(r[0], n) - dot(flat, n) + out) / (n[0] ** 2 + n[2] ** 2); return [flat[0] + n[0] * k, y, flat[2] + n[2] * k]; };
    const face = r.map((p) => [dot(p, u), p[1]]), low = max(0, min(...face.map((p) => p[1]))), up = max(...face.map((p) => p[1])), { style, floor: step, sill, tall, pitch, wide, color, out = 0.07 } = windows;
    for (let y = ceil((low + 0.3 - sill) / step) * step + sill; y + tall < up - 0.3; y += step) for (const [a, b] of cuts(face, y + tall / 2)) {
      if (b - a < (style === "grid" ? wide + 0.6 : 1)) continue;
      const pane = (x0, x1) => s.quad(color, at(x0, y, out), at(x1, y, out), at(x1, y + tall, out), at(x0, y + tall, out));
      if (style === "grid") { const count = floor((b - a - 0.5) / pitch) || 1, room = (b - a) / count; for (let i = 0; i < count; i++) pane(a + room * (i + 0.5) - wide / 2, a + room * (i + 0.5) + wide / 2); }
      else pane(a + (style === "bands" ? 0.5 : 0), b - (style === "bands" ? 0.5 : 0));
    }
  }
  return { s, at: box };
}
/** How far the shape reaches from its middle at a height, in one direction. */
function reachOf(s) {
  const tris = []; for (const p of s.sets.values()) for (let i = 0; i < p.length; i += 9) tris.push([p.slice(i, i + 3), p.slice(i + 3, i + 6), p.slice(i + 6, i + 9)]);
  return (angle, y) => { const d = [cos(angle), 0, sin(angle)]; let far = 0; for (const [a, b, c] of tris) { if (max(a[1], b[1], c[1]) < y || min(a[1], b[1], c[1]) > y) continue; const e = sub(b, a), f = sub(c, a), p = cross(d, f), det = dot(e, p); if (abs(det) < 1e-9) continue; const t = sub([0, y, 0], a), u = dot(t, p) / det, q = cross(t, e), v = dot(d, q) / det, k = dot(f, q) / det; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && k > far) far = k; } return far; };
}

// ---- Temples ----

const RED = "paint #a8402f", DARKRED = "paint #7f3328", TILE = "tile #666c70", RIDGE = "tile #54595d", STONE = "stone #b9b5ab", WHITE = "paint #e6e1d5", GOLD = "gold #c9a14a", BLACK = "paint #2e2c2b", WOOD = "paint #6b4a38";
/** A tiled roof with curved slopes and lifted corners. `inner` is the size where the slopes stop. */
function slopes(s, [w, d], [iw, id], y0, y1, { lift = 0.8, sag = 1.45, thick = 0.5, steps = 7, side = 8 } = {}) {
  const ring = (t, drop = 0) => { const a = mix(w, iw, t), b = mix(d, id, t), out = [], corners = rect(0, 0, a, b, 0); corners.forEach((p, k) => { const q = corners[(k + 1) % 4]; for (let i = 0; i < side; i++) { const e = i / side, far = abs(e - 0.5) * 2; out.push([mix(p[0], q[0], e), mix(y0, y1, t ** sag) + lift * far ** 4 * (1 - t) ** 2 - drop, mix(p[2], q[2], e)]); } }); return out; };
  const rings = Array.from({ length: steps + 1 }, (_, i) => ring(i / steps));
  s.skin(TILE, rings, { cap: false });
  s.skin(DARKRED, [ring(0, thick), rings[0]], { cap: false });
  // The underside.
  const under = ring(0, thick), inside = ring(0.42).map((p) => [p[0], y0 - thick * 0.6, p[2]]);
  s.skin(DARKRED, [inside, under], { cap: false });
  return rings.at(-1);
}
/** A hipped roof with a gable on top, the kind most large halls have. The ridge runs east to west. */
function hall(s, w, d, y0, y1, { lift = 1, gable = 0.6, share = 0.46 } = {}) {
  const gw = w * gable, gd = d * 0.56, mid = mix(y0, y1, share);
  slopes(s, [w, d], [gw, gd], y0, mid, { lift });
  const n = 7, line = (x, f) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x, mix(mid, y1, t ** 1.25), f * (gd / 2) * (1 - t)]; });
  for (const f of [1, -1]) { const a = line(-gw / 2 - 0.6, f), b = line(gw / 2 + 0.6, f); for (let i = 0; i < n; i++) f > 0 ? s.quad(TILE, a[i], b[i], b[i + 1], a[i + 1]) : s.quad(TILE, b[i], a[i], a[i + 1], b[i + 1]); }
  for (const e of [1, -1]) { const a = line(e * gw / 2, 1), b = line(e * gw / 2, -1); for (let i = 0; i < n; i++) e > 0 ? s.quad(WHITE, a[i], b[i], b[i + 1], a[i + 1]) : s.quad(WHITE, b[i], a[i], a[i + 1], b[i + 1]); for (const l of [a, b]) for (let i = 0; i < n; i++) s.bar(RIDGE, l[i], l[i + 1], 0.55); }
  s.bar(RIDGE, [-gw / 2 - 0.9, y1 + 0.1, 0], [gw / 2 + 0.9, y1 + 0.1, 0], 0.9, 1);
}
/** Posts around a floor, with beams and pale panels between them. */
function posts(s, w, d, y0, y1, nx, nz, { thick = 0.7, open = false, wall = WHITE } = {}) {
  if (!open) s.box(wall, 0, 0, w - thick, d - thick, y0, y1);
  const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n - 0.5)).flat();
  for (const [x, z] of [...line(nx, (t) => [[t * w, d / 2], [t * w, -d / 2]]), ...line(nz, (t) => [[w / 2, t * d], [-w / 2, t * d]])]) s.box(RED, x, z, thick, thick, y0, y1);
  for (const y of [y1 - 0.5, y1 - 1.7, ...(open ? [] : [y0 + 0.35])]) for (const e of [1, -1]) { s.bar(RED, [-w / 2, y, (e * d) / 2], [w / 2, y, (e * d) / 2], thick * 0.8, 0.6); s.bar(RED, [(e * w) / 2, y, -d / 2], [(e * w) / 2, y, d / 2], thick * 0.8, 0.6); }
}
/** A paper lantern without its writing. */
function lantern(s, x, z, y, r, tall) {
  s.skin("paint #b5342a", Array.from({ length: 9 }, (_, i) => { const t = i / 8; return round(r * (0.72 + 0.28 * sin(t * PI) ** 0.5), y + t * tall, 24, x, z); }), { base: true });
  for (const h of [-0.12, tall - 0.12]) s.skin(BLACK, [round(r * 0.76, y + h, 24, x, z), round(r * 0.76, y + h + 0.3, 24, x, z)], { base: true });
}

const MAIN = {
  "tokyo-tower"() {
    const s = shape(), ORANGE = "lamp #cf4a26", PALE = "lamp #e9e6df", tint = (y) => (y < 138 || (y > 158 && y < 186) || (y > 214 && y < 243) || (y > 274 && y < 304) ? ORANGE : PALE);
    // How far each leg's middle is from the tower's, from PLATEAU's widths and the height of the two decks.
    const far = [[0, 58], [12, 49], [24, 42], [42, 34], [60, 28], [78, 23.5], [100, 19], [120, 16.2], [140, 14.4], [160, 12.4], [190, 9.4], [223, 6.6], [252, 4.6]], thick = [[0, 6.6], [42, 5], [80, 3.6], [140, 3.2], [252, 1.8]];
    const corner = (k, y) => { const a = (k * PI) / 2, r = along(far, y); return [r * cos(a), y, r * sin(a)]; };
    const levels = [0, 6, 12, 18, 24, 30, 36, 42, 49, 56, 63, 70, 78, 86, 94, 102, 110, 118, 126, 133, 140, 148, 156, 163, 170, 177, 184, 191, 198, 205, 212, 218, 224, 230, 236, 242, 248, 252];
    for (let i = 0; i + 1 < levels.length; i++) {
      const [y, z] = [levels[i], levels[i + 1]], m = tint((y + z) / 2);
      for (let k = 0; k < 4; k++) {
        const t = along(thick, y) / 2, q = along(thick, z) / 2, a = corner(k, y), b = corner(k, z), n = corner(k + 1, y), o = corner(k + 1, z), square = [[1, 1], [1, -1], [-1, -1], [-1, 1]], bar = max(0.55, t * 0.26);
        // Each leg is a tower of its own: four bars with braces between them.
        if (y < 140) square.forEach(([e, f], j) => { const [g, h] = square[(j + 1) % 4], p = [a[0] + e * t, y, a[2] + f * t], r = [b[0] + e * q, z, b[2] + f * q], p2 = [a[0] + g * t, y, a[2] + h * t], r2 = [b[0] + g * q, z, b[2] + h * q]; s.bar(m, p, r, bar * 1.7); s.bar(m, p, r2, bar); s.bar(m, p2, r, bar); s.bar(m, r, r2, bar); });
        else s.bar(m, a, b, t * 1.1);
        // The legs are tied together above the arches.
        if (y >= 36) { s.bar(m, b, o, bar * 1.4); const half = plus(b, sub(o, b), 0.5); if (y >= 78) { s.bar(m, a, o, bar); s.bar(m, n, b, bar); } else { s.bar(m, a, half, bar); s.bar(m, n, half, bar); } }
      }
      if (i > 6) for (let k = 0; k < 2; k++) s.bar(m, corner(k, z), corner(k + 2, z), 0.4);
    }
    for (let k = 0; k < 4; k++) {
      const a = corner(k, 0), foot = rect(a[0], a[2], 9, 9, -1); s.skin("concrete #aaa79f", [foot, rect(a[0], a[2], 7.6, 7.6, 2)]);
      // Arches between the legs.
      const p = corner(k, 24), q = corner(k + 1, 24), arch = (t) => { const c = plus(p, sub(q, p), t); return [c[0] * (1 - 0.13 * (1 - (2 * t - 1) ** 2)), 24 + 16 * (1 - (2 * t - 1) ** 2), c[2] * (1 - 0.13 * (1 - (2 * t - 1) ** 2))]; };
      for (let i = 0; i < 12; i++) { s.bar(ORANGE, arch(i / 12), arch((i + 1) / 12), 0.9); }
    }
    // The lift shaft, the two decks and the antenna. The decks turn with the legs.
    s.skin("metal #b9b6ae", [round(3.4, 0, 8), round(3.4, 140, 8)]); s.skin("metal #b9b6ae", [round(1.7, 156, 8), round(1.4, 244, 8)]);
    const deck = (r, y, z, m) => s.skin(m, [round(r, y, 4), round(r, z, 4)].map((g) => g), { base: true });
    deck(19.6, 139, 141.2, PALE); deck(20.4, 141.2, 144.4, "glass #4c6373"); deck(20.8, 144.4, 146.6, PALE); deck(20.4, 146.6, 150.4, "glass #4c6373"); deck(20.8, 150.4, 153, PALE); deck(16, 153, 156, "metal #cfccc4");
    s.skin(PALE, [round(4.6, 243, 16), round(7.4, 246.5, 16)], { base: true }); s.skin("glass #4c6373", [round(7.6, 246.5, 16), round(7.6, 251.6, 16)]); s.skin(PALE, [round(7.9, 251.6, 16), round(6, 254, 16)]);
    for (const [r, y, z] of [[2.6, 254, 274], [1.9, 274, 289], [1.6, 289, 304], [1.2, 304, 319], [0.7, 319, 332.9]]) { s.skin(tint((y + z) / 2 - (y === 254 ? 0 : 0)), [round(r, y, 10), round(r * 0.92, z, 10)]); s.skin("metal #c9c6be", [round(r * 1.5, z - 0.8, 10), round(r * 1.5, z, 10)], { base: true }); }
    // The building between the legs.
    const town = (r, y, z, m) => s.skin(m, [round(r, y, 4), round(r, z, 4)]);
    town(33, 0, 21, "concrete #cbc7bd"); for (let f = 0; f < 5; f++) town(33.15, 1.2 + f * 4, 3.6 + f * 4, "glass #55697a");
    // One leg stands 10 degrees south of east.
    return { s: s.turn(10), at: [35.658589, 139.745447] };
  },
  "tokyo-skytree"() {
    const s = shape(), PALE = "paint #dfe4e6", SHADE = "metal #aeb9bf", n = 24;
    // A triangle with sides of 68 m at the street, and a circle from 320 m up.
    const far = [[0, 39.3], [60, 31], [120, 25], [200, 20], [320, 16.5], [345, 16], [375, 13], [440, 11.5], [497, 8.4]];
    const point = (k, y, grow = 0) => { const a = (k / n) * 2 * PI, r = along(far, y), third = (2 * PI) / 3, off = ((a % third) + third) % third - third / 2, tri = (r * 0.5) / cos(off), t = min(1, y / 320) ** 0.8, w = mix(tri, r, t) + grow; return [w * cos(a + PI / 3), y, w * sin(a + PI / 3)]; };
    const levels = []; for (let y = 0; y < 497; y += y < 340 ? 12.5 : 11) levels.push(y); levels.push(497);
    for (let i = 0; i + 1 < levels.length; i++) for (let k = 0; k < n; k++) {
      const [y, z] = [levels[i], levels[i + 1]], thick = along([[0, 1.9], [150, 1.4], [497, 0.8]], y);
      s.bar(PALE, point(k, y), point(k, z), thick);
      if ((k + i) % 2) s.bar(PALE, point(k, y), point(k + 1, z), thick * 0.6); else s.bar(PALE, point(k + 1, y), point(k, z), thick * 0.6);
      s.bar(PALE, point(k, z), point(k + 1, z), thick * 0.55);
    }
    s.skin("lamp #aeb9bf", [round(6, 0, 16), round(6, 375, 16), round(5, 497, 16)]);
    const deck = (list) => { for (let i = 0; i + 1 < list.length; i++) s.skin(list[i][2], [round(list[i][0], list[i][1], 40), round(list[i + 1][0], list[i + 1][1], 40)], { cap: i + 2 === list.length, base: !i }); };
    const GLASS = "glass #46606f";
    deck([[17, 336, PALE], [23, 340, GLASS], [24, 343.5, PALE], [24.4, 345, GLASS], [25.4, 349, PALE], [25.8, 350.5, GLASS], [26.4, 355, PALE], [26, 357, SHADE], [16, 361, SHADE]]);
    deck([[12, 441, PALE], [16, 445, GLASS], [16.8, 450, PALE], [17, 451.5, GLASS], [17.2, 455, PALE], [15, 458, SHADE], [11, 461, SHADE]]);
    deck([[9, 494, PALE], [9.4, 497, SHADE], [3.4, 500, SHADE]]);
    // The antenna mast.
    for (const [r, y, z] of [[3.2, 499, 540], [3, 540, 580], [2.8, 580, 618], [3.8, 618, 628], [1.2, 628, 634]]) s.skin(PALE, [round(r, y, 16), round(r, z, 16)], { base: true });
    for (let y = 508; y < 616; y += 9) s.skin(SHADE, [round(4, y, 16), round(4, y + 1.1, 16)], { base: true });
    return { s: s.turn(-10), at: [35.710045, 139.810718] };
  },
  "senso-ji"() {
    const s = shape();
    s.skin(STONE, [rect(0, 0, 41, 39, 0), rect(0, 0, 41, 39, 3.4)]);
    for (let i = 0; i < 9; i++) s.box(STONE, 0, 20 + (9 - i) * 0.55, 20, 1.2 + (9 - i) * 0.9, 0, 0.38 * (i + 1));
    posts(s, 35, 32, 3.4, 12.6, 9, 8);
    s.box(DARKRED, 0, 16.2, 19, 0.5, 4, 10.4); lantern(s, 0, 17.6, 5.6, 1.75, 4.5);
    for (const x of [-10, -5, 5, 10]) s.box(RED, x, 21.4, 0.8, 0.8, 0, 11.2); s.bar(RED, [-10.6, 10.8, 21.4], [10.6, 10.8, 21.4], 0.8, 1);
    // The porch roof over the steps, and the great roof.
    s.quad(TILE, [-11.5, 10.8, 24.6], [11.5, 10.8, 24.6], [11.5, 15.4, 14], [-11.5, 15.4, 14]); s.quad(DARKRED, [-11.5, 10.4, 24.6], [-11.5, 15, 14], [11.5, 15, 14], [11.5, 10.4, 24.6]); s.bar(DARKRED, [-11.5, 10.6, 24.6], [11.5, 10.6, 24.6], 0.4, 0.5);
    hall(s, 48.8, 45, 12.8, 28.8, { lift: 1.5, gable: 0.66, share: 0.4 });
    return { s: s.turn(-5.5), at: [35.714735, 139.796753] };
  },
  "senso-ji-pagoda"() {
    const s = shape();
    s.skin(STONE, [rect(0, 0, 18.4, 18.4, 0), rect(0, 0, 18.4, 18.4, 5)]);
    let y = 5;
    for (let i = 0; i < 5; i++) { const w = 9.2 - i * 0.65, eave = 17 - i * 0.95, tall = i ? 3.4 : 4.6; posts(s, w, w, y, y + tall, 3, 3, { thick: 0.45 }); if (i) { s.box(RED, 0, 0, w + 2, w + 2, y - 0.1, y + 0.15); } const top = i === 4 ? 4.6 : 2.9; slopes(s, [eave, eave], i === 4 ? [0.8, 0.8] : [w - 0.6, w - 0.6], y + tall, y + tall + top, { lift: 0.7, thick: 0.35, steps: 5 }); y += tall + top - (i === 4 ? 0 : 0.1); }
    // The spire and its nine rings, up to 53 m with the base.
    s.skin(GOLD, [round(0.22, y - 0.4, 8), round(0.16, 53, 8)]); s.box(GOLD, 0, 0, 1.5, 1.5, y - 0.3, y + 0.5);
    for (let i = 0; i < 9; i++) { const h = y + 1.4 + i * ((53 - y - 4) / 9), r = 0.95 - i * 0.05; s.skin(GOLD, [round(r, h, 16), round(r, h + 0.22, 16)], { base: true }); }
    return { s: s.turn(-5.1), at: [35.714101, 139.796039] };
  },
  "hozo-mon"() { return gate({ w: 21, d: 8, roof: [29, 16.5], lower: [27, 14.5], floors: [7.6, 13], top: 21.7, nx: 5, lamp: [1.35, 3.75], turn: -4.6, at: [35.713933, 139.796659] }); },
  "sangedatsu-mon"() { return gate({ w: 19.5, d: 9, roof: [28.5, 17.6], lower: [27.5, 17], floors: [7.4, 13], top: 21, nx: 5, turn: 84, at: [35.657261, 139.749999] }); },
  kaminarimon() {
    const s = shape(); s.box(STONE, 0, 0, 13, 7.4, 0, 0.3); posts(s, 11.4, 5.6, 0.3, 6.6, 3, 2, { open: true, thick: 0.6 });
    for (const e of [-1, 1]) { s.box(WHITE, e * 3.85, 0, 3.2, 4.8, 0.3, 6.2); for (const f of [1, -1]) s.box(DARKRED, e * 3.85, f * 2.45, 2.6, 0.12, 1, 4.6); }
    lantern(s, 0, 0, 1.9, 1.65, 3.9);
    const n = 8, ridge = 11.2, line = (x, f) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x, mix(6.6, ridge, t ** 1.35), f * 6 * (1 - t)]; });
    for (const f of [1, -1]) { const a = line(-8, f), b = line(8, f); for (let i = 0; i < n; i++) { const q = [a[i], b[i], b[i + 1], a[i + 1]], low = q.map((p) => [p[0], p[1] - 0.45, p[2]]); if (f < 0) { q.reverse(); low.reverse(); } s.quad(TILE, ...q); s.quad(DARKRED, ...low.reverse()); } for (const l of [a, b]) for (let i = 0; i < n; i++) s.bar(RIDGE, l[i], l[i + 1], 0.5); s.bar(DARKRED, plus(a[0], [0, -0.2, 0]), plus(b[0], [0, -0.2, 0]), 0.3, 0.45); }
    for (const e of [1, -1]) for (const g of [0]) { const a = [e * 5.7, 6.5, 2.8], b = [e * 5.7, 6.5, -2.8], c = [e * 5.7, ridge - 0.5, 0]; s.tri(WHITE, ...(e > 0 ? [a, b, c] : [b, a, c])); }
    s.bar(RIDGE, [-8.3, ridge + 0.05, 0], [8.3, ridge + 0.05, 0], 0.7, 0.9);
    return { s: s.turn(-4.8), at: [35.711135, 139.796369] };
  },
};
/** A temple gate with two floors and a roof over each. */
function gate({ w, d, roof, lower, floors: [first, second], top, nx, lamp, turn, at }) {
  const s = shape();
  s.box(STONE, 0, 0, w + 3, d + 3, 0, 0.6); posts(s, w, d, 0.6, first, nx, 2, { open: true, thick: 0.8 });
  // Solid bays at both ends, and an open way through the middle.
  for (const e of [-1, 1]) s.box(DARKRED, e * (w / 2 - w / nx / 2), 0, w / nx - 0.7, d - 1, 0.6, first - 1.8);
  s.box(DARKRED, 0, 0, w, d, first - 0.6, first);
  if (lamp) lantern(s, 0, 0, 2.1, ...lamp);
  slopes(s, lower, [w - 0.5, d - 0.5], first, first + 2.6, { lift: 0.8 });
  posts(s, w - 1.2, d - 1.2, first + 2.4, second, nx, 3, { thick: 0.6 }); s.box(RED, 0, 0, w + 1.4, d + 1.4, first + 2.5, first + 2.8);
  for (const y of [first + 3.8]) for (const e of [1, -1]) { s.bar(RED, [-w / 2 - 0.6, y, e * (d / 2 + 0.6)], [w / 2 + 0.6, y, e * (d / 2 + 0.6)], 0.2); s.bar(RED, [e * (w / 2 + 0.6), y, -d / 2 - 0.6], [e * (w / 2 + 0.6), y, d / 2 + 0.6], 0.2); }
  hall(s, ...roof, second, top - 0.6, { lift: 1.1, gable: 0.68, share: 0.42 });
  return { s: s.turn(turn), at };
}

const PANE = "glass #46586a", lines = (step, color = "metal #c3c9cc") => ({ style: "lines", floor: step, sill: step - 0.5, tall: 0.45, color, out: 0.12 });
const REAL = {
  "metropolitan-government": { id: "94caaf", near: [35.6895, 139.69172], top: 242.9, wall: "stone #b4b3b0", roof: "concrete #a5a5a2", windows: { style: "grid", floor: 4, sill: 1.1, tall: 1.9, pitch: 3.2, wide: 2.1, color: PANE } },
  "tokyo-station": { id: "6af58c", near: [35.68119, 139.76605], top: 35.5, wall: "brick #96493a", roof: "slate #4d5358", windows: { style: "grid", floor: 5.2, sill: 1.5, tall: 2.6, pitch: 3.6, wide: 1.5, color: "paint #e4ddcf", out: 0.05 } },
  "roppongi-hills": { id: "6006c1", near: [35.66023, 139.72904], top: 238, wall: "glass #5d7a90", roof: "concrete #a4a6a6", windows: lines(4.2) },
  "azabudai-hills": { id: "433bc5", near: [35.66089, 139.74049], top: 325.2, wall: "glass #64859c", roof: "concrete #b0b3b4", windows: lines(4.8, "metal #d6dadc") },
  "shibuya-scramble-square": { id: "7b0067", near: [35.65838, 139.70224], top: 229.7, wall: "glass #587a94", roof: "concrete #a9abab", windows: lines(4.4) },
  "cocoon-tower": { id: "4e9ced", near: [35.69158, 139.69709], top: 204, wall: "glass #3f5a75", roof: "glass #3f5a75" },
  "shibuya-hikarie": { id: "9ad5b6", near: [35.65908, 139.70366], top: 180, wall: "glass #6b8698", roof: "concrete #a9abab", windows: lines(4.6) },
  "izumi-garden": { id: "46d4fd", near: [35.66467, 139.73975], top: 201, wall: "glass #5c7f8f", roof: "concrete #a6a8a8", windows: lines(4.3) },
  "senso-ji-court": { id: "ecf0af", near: [35.71409, 139.79597], top: 14.8, wall: "stone #ddd7ca", roof: "tile #62686c", windows: { style: "bands", floor: 4, sill: 1.2, tall: 1.3, color: PANE } },
  "zojo-ji": { id: "e1565e", near: [35.6571, 139.74828], top: 38.9, wall: "stone #d8d3c8", roof: "tile #6b7074", windows: { style: "bands", floor: 3.9, sill: 1.2, tall: 1.5, color: PANE } },
};

const [out, ...names] = process.argv.slice(2);
if (!out) { console.log("Say where the .glb files go."); process.exit(1); }
mkdirSync(out, { recursive: true });
for (const name of names.length ? names : [...Object.keys(MAIN), ...Object.keys(REAL)]) {
  const { s, at } = MAIN[name] ? MAIN[name]() : await fromPlateau(REAL[name]);
  if (name === "cocoon-tower") {
    // White bars cross over the curved glass.
    const far = reachOf(s), bars = 15, step = 5;
    for (const way of [1, -1]) for (let k = 0; k < bars; k++) for (let y = 2; y + step < 198; y += step) { const p = [y, y + step].map((h) => { const a = (k / bars) * 2 * PI + way * h * 0.0125, r = far(a, h) + 0.25; return [r * cos(a), h, r * sin(a)]; }); if (hypot(p[0][0], p[0][2]) > 4 && hypot(p[1][0], p[1][2]) > 4 && hypot(...sub(p[0], p[1])) < 14) s.bar("paint #dfe3e4", ...p, 1, 0.5); }
  }
  let count = 0, tall = 0; for (const p of s.sets.values()) { count += p.length / 9; for (let i = 1; i < p.length; i += 3) tall = max(tall, p[i]); }
  writeFileSync(join(out, `${name}.glb`), glb(s));
  console.log(`${name}: ${count} triangles, ${tall.toFixed(1)} m, --at "${at.map((v) => v.toFixed(6)).join(", ")}"`);
}
