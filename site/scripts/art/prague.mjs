// Prague's landmarks, from the city's own 3D model of its buildings and bridges (IPR Praha, CC BY 4.0). Run with: node site/scripts/art/prague.mjs OUT_FOLDER [name ...]
// Then put each on the map with npm run landmark. The commands are printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { ShapeUtils, Vector2 } from "three";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { inside, METERS, project } from "../../../packages/opencities/src/builder/geo.mjs";
import { getBytes } from "../../../packages/opencities/src/builder/net.mjs";
import { filesIn } from "../../../packages/opencities/src/builder/poland.mjs";
import { paintOf, PRAGUE_PHOTO } from "../../../packages/opencities/src/builder/prague.mjs";
import { cross, dot, glb, rect, round as ringOf, shape, sub, unit } from "./tools.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";

const { PI, sin, cos, tan, atan, asin, sqrt, hypot, floor, round, min, max, abs, ceil } = Math, RAD = PI / 180;

/** From latitude and longitude to the Czech grid (S-JTSK / Krovak East North, EPSG:5514), in meters. First onto the older Bessel ellipsoid, then the oblique cone. */
export function krovak(lat, lon) {
  const a0 = 6378137, f0 = 1 / 298.257223563, e0 = f0 * (2 - f0), p = lat * RAD, l = lon * RAD, n0 = a0 / sqrt(1 - e0 * sin(p) ** 2), X = n0 * cos(p) * cos(l), Y = n0 * cos(p) * sin(l), Z = n0 * (1 - e0) * sin(p);
  const s = 1 - 3.56e-6, [rx, ry, rz] = [4.998, 1.587, 5.261].map((v) => (v / 3600) * RAD), x = s * (X + rz * Y - ry * Z) - 570.8, y = s * (-rz * X + Y + rx * Z) - 85.7, z = s * (ry * X - rx * Y + Z) - 462.8;
  const a = 6377397.155, f = 1 / 299.1528128, e2 = f * (2 - f), e = sqrt(e2), d = hypot(x, y);
  let u = Math.atan2(z, d * (1 - e2));
  for (let i = 0; i < 6; i++) u = Math.atan2(z + e2 * (a / sqrt(1 - e2 * sin(u) ** 2)) * sin(u), d);
  const w = Math.atan2(y, x), p0 = 49.5 * RAD, B = sqrt(1 + (e2 * cos(p0) ** 4) / (1 - e2)), A = (a * sqrt(1 - e2)) / (1 - e2 * sin(p0) ** 2), g0 = asin(sin(p0) / B), t0 = (tan(PI / 4 + g0 / 2) * ((1 + e * sin(p0)) / (1 - e * sin(p0))) ** ((e * B) / 2)) / tan(PI / 4 + p0 / 2) ** B;
  const P = 78.5 * RAD, C = 30.28813975277778 * RAD, n = sin(P), r0 = (0.9999 * A) / tan(P), U = 2 * (atan((t0 * tan(u / 2 + PI / 4) ** B) / ((1 + e * sin(u)) / (1 - e * sin(u))) ** ((e * B) / 2)) - PI / 4), V = B * ((24 + 50 / 60) * RAD - w);
  const T = asin(cos(C) * sin(U) + sin(C) * cos(U) * cos(V)), D = asin((cos(U) * sin(V)) / cos(T)), r = r0 * (tan(P / 2 + PI / 4) / tan(T / 2 + PI / 4)) ** n;
  return [-r * sin(n * D), -r * cos(n * D)];
}

/** The triangles and rings of every building in a multipatch shapefile, as lists of [east, north, up] on the Czech grid. */
export function patches(shp) {
  const out = [];
  for (let at = 100; at + 8 < shp.length; ) {
    const size = shp.readInt32BE(at + 4) * 2, b = shp.subarray(at + 8, at + 8 + size), number = shp.readInt32BE(at);
    at += 8 + size;
    if (b.readInt32LE(0) !== 31) continue;
    const box = [4, 12, 20, 28].map((k) => b.readDoubleLE(k)), parts = b.readInt32LE(36), points = b.readInt32LE(40), starts = Array.from({ length: parts }, (_, i) => b.readInt32LE(44 + i * 4)), kinds = Array.from({ length: parts }, (_, i) => b.readInt32LE(44 + (parts + i) * 4)), xy = 44 + parts * 8, z = xy + points * 16 + 16;
    out.push({ number, box, kinds, rings: starts.map((s, i) => Array.from({ length: (starts[i + 1] ?? points) - s }, (_, k) => [b.readDoubleLE(xy + (s + k) * 16), b.readDoubleLE(xy + (s + k) * 16 + 8), b.readDoubleLE(z + (s + k) * 8)])) });
  }
  return out;
}

const CACHE = ".cache", ITEM = "https://www.arcgis.com/sharing/rest/content/items";
/** The sheet of the map that holds the old town and the castle, the one with the television tower, and every bridge in the city. */
export const SHEETS = { east: "f7bc714300744990b2ab376de4c24fd5", zizkov: "d09c9d714b8546029c4ebd543d5ebef1", center: "3e78e0f6dcb7446baebe1a0f5c73dd56", bridges: "65f44fd8907e4872957cab149d09b672" };
export async function sheet(name) {
  const file = join(CACHE, `prague-${name}.zip`);
  if (!existsSync(file)) { const r = await fetch(`${ITEM}/${SHEETS[name]}/data`, { headers: { "User-Agent": "3d-city-builder/0.1" } }); if (!r.ok) throw new Error(`The city's 3D model answered ${r.status}`); mkdirSync(CACHE, { recursive: true }); writeFileSync(file, Buffer.from(await r.arrayBuffer())); }
  return patches(filesIn(readFileSync(file)).find((f) => f.name.endsWith(".shp")).read());
}

/** From the Czech grid back to latitude and longitude, by stepping closer until it fits. */
export function fromKrovak(east, north) {
  let lat = 50.08, lon = 14.42;
  for (let i = 0; i < 8; i++) {
    const [e, n] = krovak(lat, lon), d = 1e-5, [e1, n1] = krovak(lat + d, lon), [e2, n2] = krovak(lat, lon + d), a = (e1 - e) / d, b = (e2 - e) / d, c = (n1 - n) / d, f = (n2 - n) / d, det = a * f - b * c, x = east - e, y = north - n;
    lat += (x * f - b * y) / det; lon += (a * y - x * c) / det;
  }
  return [lat, lon];
}

const PLACE = "places/cz/prague", open = (f) => JSON.parse(readFileSync(join(PLACE, f), "utf8"));
/** The outlines that the map draws, by id, in half meters from the center. */
function outlines(scene) {
  const out = new Map(), add = (id, r) => { if (id) (out.get(id) ?? out.set(id, []).get(id)).push(Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]])); };
  for (const [id, , ...r] of scene.buildings) add(id, r);
  for (const p of scene.parts) add(p[9], p.slice(10));
  return out;
}

/** The photo around a spot, as a color for meters east and south of it. */
async function photoAround([lat, lon], half) {
  const kx = METERS * cos(lat * RAD), size = min(2000, half * 4), { data, info } = await sharp(await getBytes(PRAGUE_PHOTO.at([lon - half / kx, lat - half / METERS, lon + half / kx, lat + half / METERS], size), { timeout: 90_000 })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (x, z) => { const c = floor(((x + half) / (2 * half)) * info.width), r = floor(((z + half) / (2 * half)) * info.height), k = (r * info.width + c) * 3; return c >= 0 && r >= 0 && c < info.width && r < info.height ? [data[k], data[k + 1], data[k + 2]] : null; };
}
const SURFACE = (hex) => (/^#(6f9|86a)/.test(hex) ? `copper ${hex}` : /^#(7d4|945|a65|b56)/.test(hex) ? `tile ${hex}` : `slate ${hex}`);

/** Windows in rows on every upright face. Walls come as loose triangles, so those in one plane are read together, and a pane goes only where the wall is whole behind it. */
function glaze(s, walls, { floor: step, sill, tall, wide, pitch, low = 0, high = Infinity, color = "glass #39424a", frame, arch = false }) {
  const planes = new Map();
  for (const { t, n } of walls) { const a = round((Math.atan2(n[2], n[0]) / PI) * 60), k = `${a},${round(dot(t[0], n) * 2.5)}`; (planes.get(k) ?? planes.set(k, []).get(k)).push({ t, n }); }
  for (const list of planes.values()) {
    const n = unit([list.reduce((v, q) => v + q.n[0], 0), 0, list.reduce((v, q) => v + q.n[2], 0)]), u = [n[2], 0, -n[0]], off = max(...list.flatMap(({ t }) => t.map((p) => dot(p, n)))), faces = list.map(({ t }) => t.map((p) => [dot(p, u), p[1]]));
    const wall = (y) => { const x = []; for (const f of faces) { const c = []; f.forEach(([a, b], i) => { const [d, e] = f[(i + 1) % 3]; if (b > y !== e > y) c.push(a + ((y - b) / (e - b)) * (d - a)); }); if (c.length === 2) x.push(c.sort((p, q) => p - q)); } x.sort((p, q) => p[0] - q[0]); const out = []; for (const [a, b] of x) { if (out.length && a < out.at(-1)[1] + 0.15) out.at(-1)[1] = max(out.at(-1)[1], b); else out.push([a, b]); } return out; };
    const bottom = max(low, min(...faces.flat().map((p) => p[1]))), top = min(high, max(...faces.flat().map((p) => p[1])));
    for (let y = low + sill + max(0, ceil((bottom + 0.6 - low - sill) / step)) * step; y + tall < top - 0.4; y += step) {
      const [a, b] = [wall(y - 0.3), wall(y + tall + 0.3)];
      for (const [p0, p1] of a) for (const [q0, q1] of b) {
        const x0 = max(p0, q0) + 0.5, x1 = min(p1, q1) - 0.5, count = floor((x1 - x0) / pitch + 0.35);
        if (x1 - x0 < wide + 0.3) continue;
        const many = max(1, count), room = (x1 - x0) / many, at = (x, h, out) => [u[0] * x + n[0] * (off + out), h, u[2] * x + n[2] * (off + out)];
        for (let i = 0; i < many; i++) { const m = x0 + room * (i + 0.5), pane = (c, w, l, h, out) => s.quad(c, at(m - w / 2, l, out), at(m + w / 2, l, out), at(m + w / 2, h, out), at(m - w / 2, h, out)); if (frame) pane(frame, wide + 0.5, y - 0.25, y + tall + 0.25, 0.05); pane(color, wide, y, y + tall, 0.1); if (arch) s.tri(color, at(m - wide / 2, y + tall, 0.1), at(m + wide / 2, y + tall, 0.1), at(m, y + tall + wide * 0.9, 0.1)); }
      }
    }
  }
}

/** One or more of the city's buildings as a model. Heights count from the map's own ground at the model's spot. */
async function fromCity({ numbers, spot, from = "center", wall, roof, windows, over: tall, tips = [], part, clocks }) {
  const all = await sheet(from), [e0, n0] = spot ? krovak(...spot) : [], mine = spot ? [all.filter((f) => f.box[0] < e0 + 12 && f.box[2] > e0 - 12 && f.box[1] < n0 + 12 && f.box[3] > n0 - 12).sort((p, q) => q.rings.length - p.rings.length)[0]] : all.filter((f) => numbers.includes(f.number)), points = mine.flatMap((f) => f.rings.flat()), mid = [0, 1].map((j) => (min(...points.map((p) => p[j])) + max(...points.map((p) => p[j]))) / 2);
  const at = fromKrovak(...mid), scene = open("scene.json"), { center } = open("place.json"), [x0, y0] = project(center).to({ lat: at[0], lon: at[1] }), ground = groundFrom(scene.hills)([x0, y0]) + scene.hills.low, kx = METERS * cos(at[0] * RAD);
  const s = shape(), walls = [], roofs = [], seen = new Map(), to = ([e, n, z]) => { const k = `${e},${n}`; if (!seen.has(k)) { const [lat, lon] = fromKrovak(e, n); seen.set(k, [(lon - at[1]) * kx, -(lat - at[0]) * METERS]); } const [x, y] = seen.get(k); return [x, z - ground, y]; };
  const half = ceil(max(...points.map((p) => max(abs(p[0] - mid[0]), abs(p[1] - mid[1])))) + 20), photo = roof ? null : await photoAround(at, half);
  for (const f of mine) for (const [i, ring] of f.rings.entries()) {
    const r = ring.slice(0, -1).map(to), list = [];
    if (r.length < 3 && f.kinds[i] !== 1) continue;
    if (r.length > 3) { const n = unit(r.reduce((v, p, k) => { const c = cross(p, r[(k + 1) % r.length]); return v.map((q, j) => q + c[j]); }, [0, 0, 0])), up = abs(n[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0], u = unit(cross(up, n)), v = cross(n, u); for (const [a, b, c] of ShapeUtils.triangulateShape(r.map((p) => new Vector2(dot(p, u), dot(p, v))), [])) list.push([r[a], r[b], r[c]]); }
    else list.push(ring.length === 3 ? ring.map(to) : r);
    for (const t of list) { if (t.length < 3) continue; const c = cross(sub(t[1], t[0]), sub(t[2], t[0])), size = hypot(...c) / 2; if (size > 1e-3) { const n = unit(c); (abs(n[1]) < 0.06 ? walls : roofs).push({ t, n, size }); } }
  }
  // The city keeps some neighbors as one building. `part` is a spot, a distance, and whether to keep what is nearer or farther.
  if (part) { const [px, pz] = [(part.at[1] - at[1]) * kx, -(part.at[0] - at[0]) * METERS], mine = ({ t }) => { const [x, z] = [0, 2].map((j) => (t[0][j] + t[1][j] + t[2][j]) / 3); return max(abs(x - px), abs(z - pz)) < part.reach === part.near; }; for (const list of [walls, roofs]) list.splice(0, list.length, ...list.filter(mine)); }
  // The city's faces run the other way around, so their roofs look down until they are turned.
  const faces = [...walls, ...roofs], up = roofs.reduce((v, { n, size }) => v + n[1] * size, 0);
  if (up < 0) for (const f of faces) { f.t.reverse(); f.n = f.n.map((v) => -v); }
  // Its walls run either way, so the side with the building's own roof above it is the inside.
  const tops = roofs.filter(({ n }) => n[1] > 0).map(({ t }) => t), topAt = (x, z) => { let y = -Infinity; for (const [a, b, c] of tops) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]), i = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, j = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (i >= 0 && j >= 0 && i + j <= 1) y = max(y, i * a[1] + j * b[1] + (1 - i - j) * c[1]); } return y; };
  const turn = (f) => { f.t.reverse(); f.n = f.n.map((v) => -v); }, votes = walls.map(({ t, n }) => { let v = 0; for (const [a, b, c] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]]) { const [x, y, z] = [0, 1, 2].map((j) => (t[0][j] * a + t[1][j] * b + t[2][j] * c) / (a + b + c)), under = (k) => topAt(x + n[0] * k, z + n[2] * k) > y + 0.05; v += under(0.35) - under(-0.35); } return v; }), most = votes.reduce((s, v) => s + Math.sign(v), 0);
  walls.forEach((f, i) => { if ((votes[i] || most) > 0) turn(f); });
  const high = max(...faces.flatMap(({ t }) => t.map((p) => p[1]))), base = min(...faces.flatMap(({ t }) => t.map((p) => p[1])));
  for (const f of walls) s.tri(wall(f, high), ...f.t);
  // A roof is one color all over, read from all of its spots in the photo. Small faces take the color of the largest roof.
  const planes = new Map(), over = roofs.filter(({ n, t }) => n[1] > 0 || max(...t.map((p) => p[1])) > base + 1.5);
  for (const f of over) { const k = `${f.n.map((v) => round(v * 8))},${round(dot(f.t[0], f.n) / 1.5)}`; (planes.get(k) ?? planes.set(k, []).get(k)).push(f); }
  const colorOf = (list) => { const seen = []; for (const { t } of list) { const [a, b, c] = t, steps = min(30, ceil(hypot(...sub(b, a)) + hypot(...sub(c, a)))); for (let i = 0; i <= steps; i++) for (let j = 0; i + j <= steps; j++) { const p = photo(a[0] + ((b[0] - a[0]) * i + (c[0] - a[0]) * j) / steps, a[2] + ((b[2] - a[2]) * i + (c[2] - a[2]) * j) / steps); if (p) seen.push(p); } } const clay = seen.filter(([r, g, b]) => r > g * 1.12 && r > b * 1.18), green = seen.filter(([r, g, b]) => g > r * 1.08 && g > b * 1.02 && b > r * 0.98), use = clay.length > seen.length * 0.35 ? clay : green.length > seen.length * 0.45 ? green : seen; return use.length ? paintOf([0, 1, 2].map((k) => use.reduce((v, q) => v + q[k], 0) / use.length)) : "#6e7174"; };
  const sorted = [...planes.values()].map((list) => ({ list, size: list.reduce((v, f) => v + f.size * abs(f.n[1]), 0) })).sort((p, q) => q.size - p.size), main = photo && colorOf(sorted.slice(0, 4).flatMap((q) => q.list));
  for (const { list, size } of sorted) { const m = photo ? SURFACE(size > 8 ? colorOf(list) : main) : null; for (const f of list) s.tri(roof ? roof(f) : tall && min(...f.t.map((p) => p[1])) > tall[0] ? tall[1] : m, ...f.t); }
  for (const w of windows ?? []) glaze(s, walls, w);
  if (clocks) clocks({ s, walls });
  // The survey stops where a spire gets thin, so its last meters, with a gilded ball, reach up to the published height.
  for (const [x, z, top] of tips) { const p = faces.flatMap(({ t }) => t).filter((q) => hypot(q[0] - x, q[2] - z) < 3).reduce((a, b) => (b[1] > a[1] ? b : a)), at = (r, y) => ringOf(r, y, 8, p[0], p[2]); s.skin("slate #42474c", [at(0.45, p[1] - 1.6), at(0.12, top - 1.6), at(0.05, top)]); s.skin("gold #c9a14a", [[0.05, -0.5], [0.4, -0.3], [0.5, 0], [0.4, 0.3], [0.05, 0.5]].map(([r, y]) => at(r, (p[1] + top) / 2 + y))); }
  // The map's own outlines that lie under the model.
  const [sx, sy] = [x0, y0], shadow = over.filter(({ n }) => n[1] > 0).map(({ t }) => t.map(([x, , z]) => [sx + x * 2, sy - z * 2])), covered = (q) => shadow.some((t) => inside(q, t)), under = [];
  for (const [id, rings] of outlines(scene)) { let all = 0, hit = 0; for (const r of rings) { const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]), [l, b, e, t] = [min(...xs), min(...ys), max(...xs), max(...ys)]; if (l > sx + half * 2 || e < sx - half * 2 || b > sy + half * 2 || t < sy - half * 2) continue; for (let i = 0.5; i < 14; i++) for (let j = 0.5; j < 14; j++) { const q = [l + ((e - l) * i) / 14, b + ((t - b) * j) / 14]; if (inside(q, r)) { all++; if (covered(q)) hit++; } } } if (all && hit / all > 0.6) under.push(id); }
  return { s, at, ground, base, high: max(high, ...tips.map((q) => q[2])), under, roofs: over, walls };
}

const BUILDINGS = "https://geoportalpraha.cz/data-a-sluzby/7e6316e95cfe4f36ae06bbfb687bf34b", BRIDGES = "https://geoportalpraha.cz/data-a-sluzby/ae7594eb61f347a39b97315a02445e21";
const same = (m) => () => m;

/** The dials of the Old Town Hall: one on each side of the tower under its gallery, and the astronomical clock with its calendar down by the street. */
function townClocks({ s, walls }) {
  const mid = [25, -7], hit = (n, y) => { const u = [n[2], 0, -n[0]]; let far = null; for (const { t, n: m } of walls) { if (dot(m, n) < 0.9 || min(...t.map((p) => p[1])) > y - 0.5 || max(...t.map((p) => p[1])) < y + 0.5) continue; const over = t.map((p) => (p[0] - mid[0]) * u[0] + (p[2] - mid[1]) * u[2]); if (min(...over) > 1.5 || max(...over) < -1.5) continue; const d = (t[0][0] - mid[0]) * n[0] + (t[0][2] - mid[1]) * n[2]; if (d > 0 && d < 14 && (far === null || d > far)) far = d; } return far; };
  const dial = (n, y, r, face, { hands = true, rim = 0.22, off = 0 } = {}) => {
    const d = hit(n, y); if (d === null) return;
    const u = [n[2], 0, -n[0]], at = (a, h, out) => [mid[0] + n[0] * (d + out) + u[0] * (a + off), y + h, mid[1] + n[2] * (d + out) + u[2] * (a + off)], around = (q, out) => Array.from({ length: 32 }, (_, i) => at(q * cos((i / 16) * PI), q * sin((i / 16) * PI), out)), fan = (m, q, out) => { const e = around(q, out); e.forEach((p, i) => s.tri(m, at(0, 0, out), p, e[(i + 1) % 32])); };
    fan("gold #c9a14a", r + rim, 0.12); fan(face, r, 0.16);
    for (let i = 0; i < 12; i++) { const a = (i / 6) * PI; s.bar("gold #c9a14a", at(cos(a) * r * 0.78, sin(a) * r * 0.78, 0.2), at(cos(a) * r * 0.94, sin(a) * r * 0.94, 0.2), 0.12, 0.05); }
    if (hands) { s.bar("gold #c9a14a", at(0, 0, 0.26), at(-0.42 * r, 0.3 * r, 0.26), 0.2, 0.05); s.bar("gold #c9a14a", at(0, 0, 0.26), at(0.2 * r, 0.68 * r, 0.26), 0.14, 0.05); }
  };
  // The tower's own four directions, from its largest walls.
  const sides = []; for (const { n, size } of walls.filter(({ t }) => t.every((p) => hypot(p[0] - mid[0], p[2] - mid[1]) < 9 && p[1] > 8)).sort((a, b) => b.size - a.size)) if (size > 20 && sides.every((m) => dot(m, n) < 0.7)) sides.push(n);
  for (const n of sides) dial(n, 36, 1.7, "paint #27324a");
  const south = sides.reduce((a, b) => (b[2] > a[2] ? b : a));
  dial(south, 7.6, 1.35, "paint #2f5f8f"); dial(south, 3.9, 1.15, "paint #b98d3e", { hands: false });
}
/** What to make. `numbers` are the city's own, on its sheet. */
const LANDMARKS = {
  "st-vitus-cathedral": { building: "w1568419039", name: "St. Vitus Cathedral", numbers: [279], tips: [[-6.7, 21.6, 96.6]], wall: same("ashlar #a0968a"), roof: ({ t, n }) => { const [x, y, z] = [0, 1, 2].map((j) => (t[0][j] + t[1][j] + t[2][j]) / 3), tower = hypot(x + 7, z - 21.6) < 13; return y > 40 && tower ? "copper #7c9f8f" : y > 40 && x < -30 ? "ashlar #8d857a" : y < 22 && n[1] < 0.95 ? "copper #86aa98" : "slate #525a63"; }, windows: [{ floor: 17, sill: 4, tall: 9, wide: 2.2, pitch: 5, arch: true, color: "glass #333b44" }] },
  "prague-castle": { building: "r3367557", name: "Prague Castle", numbers: [270], wall: same("paint #ddd0b4"), windows: [{ floor: 4.6, sill: 1.4, tall: 2.3, wide: 1.25, pitch: 3.2, frame: "stone #efe8d8" }] },
  "old-town-hall": { building: "w255771323", name: "Old Town Hall", numbers: [1493], clocks: townClocks, over: [36, "slate #474c51"], wall: ({ t }) => (max(...t.map((p) => p[1])) > 24 ? "ashlar #a2917a" : "paint #d8c3a0"), windows: [{ floor: 4.4, sill: 1.4, tall: 2.1, wide: 1.2, pitch: 2.9, high: 22, frame: "stone #e9dfca" }, { floor: 9, low: 24, sill: 2, tall: 3.4, wide: 1.3, pitch: 3.4, arch: true }] },
  "tyn-church": { building: "w379512802", name: "Church of Our Lady before Týn", numbers: [1412], wall: same("ashlar #a89c89"), over: [38, "slate #42474c"], tips: [[-18.3, 15.5, 80], [-24, -3.6, 79]], windows: [{ floor: 15, sill: 6, tall: 7.5, wide: 1.7, pitch: 4.6, arch: true }] },
  "st-nicholas-lesser-town": { building: "w7645355", name: "St. Nicholas Church", numbers: [919], over: [27, "copper #7fa394"], wall: same("stone #d8ccb0"), windows: [{ floor: 9.5, sill: 2.6, tall: 4.6, wide: 1.8, pitch: 4.6, arch: true, frame: "stone #ece3cd" }] },
  "st-nicholas-old-town": { name: "St. Nicholas Church, Old Town", spot: [50.08772, 14.41975], over: [18, "copper #86aa98"], wall: same("stone #e3ddcd"), windows: [{ floor: 9, sill: 2.4, tall: 4.4, wide: 1.5, pitch: 3.8, arch: true, frame: "stone #f0ebde" }] },
  "powder-tower": { name: "Powder Tower", from: "east", spot: [50.08724, 14.42776], part: { at: [50.08724, 14.42776], reach: 8.5, near: true }, over: [30, "slate #474c51"], wall: same("ashlar #7d725f"), windows: [{ floor: 11, sill: 10, tall: 5, wide: 1.8, pitch: 4.5, arch: true }] },
  "municipal-house": { name: "Municipal House", from: "east", spot: [50.08724, 14.42776], part: { at: [50.08724, 14.42776], reach: 8.5, near: false }, wall: same("stone #d9ccae"), windows: [{ floor: 5.6, sill: 1.6, tall: 3, wide: 1.6, pitch: 3.6, frame: "stone #ebe2cb" }] },
  "national-theatre": { name: "National Theatre", spot: [50.08110, 14.41365], wall: same("stone #b9a889"), windows: [{ floor: 7.2, sill: 2, tall: 3.8, wide: 1.7, pitch: 3.9, arch: true, frame: "stone #cdbf9f" }] },
  "national-museum": { name: "National Museum", from: "zizkov", spot: [50.07885, 14.43075], wall: same("stone #cbbd9f"), windows: [{ floor: 6.4, sill: 1.9, tall: 3.2, wide: 1.5, pitch: 3.7, frame: "stone #ddd2b8" }] },
  "old-town-bridge-tower": { name: "Old Town Bridge Tower", numbers: [1546], wall: same("ashlar #857a67"), roof: same("slate #4f5459"), windows: [{ floor: 9, sill: 9, tall: 3.4, wide: 1.4, pitch: 4, arch: true }] },
  "lesser-town-bridge-tower": { name: "Lesser Town Bridge Tower", numbers: [1231], wall: same("ashlar #8d816c"), roof: same("slate #4f5459"), windows: [{ floor: 9, sill: 9, tall: 3, wide: 1.3, pitch: 4, arch: true }] },
  "charles-bridge": { building: "w119016167", name: "Charles Bridge", from: "bridges", draw: charlesBridge, notes: "The bridge is the city's own 3D model, turned into this map's form by site/scripts/art/prague.mjs. The 30 groups of statues stand where OpenStreetMap has them, and their shapes are simple stand-ins." },
  "zizkov-television-tower": { building: "w457404360", name: "Žižkov Television Tower", from: "zizkov", numbers: [18], wall: ({ t }) => (max(...t.map((p) => p[1])) > 140 ? "paint #eceae4" : "paint #cfd4d6"), roof: same("paint #b9bfc2") },
};

// ---- Charles Bridge ----

/** The middle of the road over the bridge, and where each group of statues stands, as OpenStreetMap has them. The number is how many figures stand together. */
const ROAD = [[50.0871739, 14.407145], [50.0871028, 14.4074313], [50.0870362, 14.4077376], [50.0868403, 14.4087562], [50.086758, 14.4092038], [50.0866671, 14.4098041], [50.0863704, 14.4123674], [50.0861866, 14.4135349]];
const STATUES = [[50.086179, 14.4131625, 3], [50.0862489, 14.4127466, 3], [50.0862886, 14.4123372, 3], [50.0863697, 14.4119144, 1], [50.0864162, 14.4114886, 3], [50.0864601, 14.4110666, 1], [50.0865084, 14.4106414, 1], [50.0865599, 14.4102121, 1], [50.0866136, 14.4097898, 3], [50.0869887, 14.4076799, 3], [50.0870766, 14.4073042, 1], [50.0863006, 14.4132146, 3], [50.0863702, 14.4127948, 3], [50.0864369, 14.4123911, 0], [50.0864768, 14.4119476, 3], [50.0865268, 14.4115165, 3], [50.0865766, 14.4111014, 1], [50.0866287, 14.4106731, 3], [50.0866796, 14.410249, 1], [50.0867124, 14.40982, 1], [50.0867842, 14.4094202, 1], [50.0871792, 14.4073533, 3], [50.0868498, 14.4089848, 1], [50.0870133, 14.4081475, 1], [50.086937, 14.4085683, 1], [50.0868476, 14.4085203, 3], [50.0867618, 14.4089529, 3], [50.0869101, 14.4081004, 1], [50.087095, 14.4077302, 1], [50.0866842, 14.4093779, 3]];
const SAND = "stone #877c69", DARK = "stone #6f6759";
/** One standing figure in a long robe. */
const figure = (s, x, z, y, tall) => { s.skin(DARK, [[0, 0.42], [0.25, 0.4], [0.55, 0.3], [0.74, 0.33], [0.84, 0.13]].map(([h, r]) => ringOf(r * (tall / 2.4), y + h * tall, 8, x, z))); s.skin(DARK, [[0.83, 0.08], [0.88, 0.16], [0.95, 0.15], [1, 0.04]].map(([h, r]) => ringOf(r * (tall / 2.4), y + h * tall, 8, x, z))); };

async function charlesBridge() {
  const f = (await sheet("bridges")).find((q) => q.number === 471), points = f.rings.flat(), at = fromKrovak(...[0, 1].map((j) => (min(...points.map((p) => p[j])) + max(...points.map((p) => p[j]))) / 2)), scene = open("scene.json"), kx = METERS * cos(at[0] * RAD), zero = scene.hills.low, s = shape(), tris = [];
  const flat = ([lat, lon]) => [(lon - at[1]) * kx, -(lat - at[0]) * METERS], to = ([e, n, z]) => { const [x, y] = flat(fromKrovak(e, n)); return [x, z - zero, y]; };
  for (const ring of f.rings) {
    const r = ring.slice(0, -1).map(to), sum = r.reduce((v, p, k) => { const c = cross(p, r[(k + 1) % r.length]); return v.map((q, j) => q + c[j]); }, [0, 0, 0]);
    if (r.length < 3 || hypot(...sum) < 1e-3) continue;
    const n = unit(sum), u = unit(cross(abs(n[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0], n)), v = cross(n, u);
    for (const [a, b, c] of ShapeUtils.triangulateShape(r.map((p) => new Vector2(dot(p, u), dot(p, v))), [])) { const t = [r[a], r[b], r[c]]; if (dot(cross(sub(t[1], t[0]), sub(t[2], t[0])), n) < 0) t.reverse(); tris.push({ t, n, size: hypot(...cross(sub(t[1], t[0]), sub(t[2], t[0]))) / 2 }); }
  }
  // The highest face over a spot tells which way the faces run, and how high the road is.
  const over = (x, z) => { let best = null; for (const q of tris) { const [a, b, c] = q.t, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (abs(d) < 1e-6) continue; const i = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, j = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (i < 0 || j < 0 || i + j > 1) continue; const y = i * a[1] + j * b[1] + (1 - i - j) * c[1]; if (!best || y > best.y) best = { y, q }; } return best; };
  const line = ROAD.map(flat), stops = [];
  line.forEach((p, i) => { const q = line[i + 1]; if (!q) return stops.push(p); const many = max(1, round(hypot(q[0] - p[0], q[1] - p[1]) / 15)); for (let k = 0; k < many; k++) stops.push([p[0] + ((q[0] - p[0]) * k) / many, p[1] + ((q[1] - p[1]) * k) / many]); });
  const seen = stops.map(([x, z]) => ({ x, z, hit: over(x, z) })).filter((q) => q.hit), turned = seen.filter((q) => q.hit.q.n[1] < 0).length > seen.length / 2, along = seen.map(({ x, z, hit }) => [+(at[0] - z / METERS).toFixed(6), +(at[1] + x / kx).toFixed(6), +hit.y.toFixed(2)]), deck = along.map((q) => q[2]).sort((a, b) => a - b)[along.length >> 1], foot = deck - 0.2;
  for (const { t, n } of tris) { if (turned) t.reverse(); const up = turned ? -n[1] : n[1]; s.tri(up > 0.5 ? SAND : "ashlar #8d816c", ...t.map(([x, y, z]) => [x, y - foot, z])); }
  for (const [lat, lon, many] of STATUES) {
    const [x, z] = flat([lat, lon]), near = seen.reduce((b, q) => (hypot(q.x - x, q.z - z) < hypot(b.x - x, b.z - z) ? q : b)), base = near.hit.y - foot + 1.1;
    // Groups stand side by side along the bridge.
    const i = seen.indexOf(near), [a, b] = [seen[max(0, i - 1)], seen[min(seen.length - 1, i + 1)]], d = unit([b.x - a.x, 0, b.z - a.z]), wide = many > 1 ? 3 : 1.5, turn = (y, w, l) => rect(0, 0, w, l, y).map(([p, h, q]) => [x + p * d[0] - q * d[2], h, z + p * d[2] + q * d[0]]);
    s.skin(SAND, [turn(base - 2.5, wide, 1.4), turn(base + 0.3, wide, 1.4), turn(base + 0.3, wide * 0.86, 1.15), turn(base + 1.9, wide * 0.86, 1.15), turn(base + 1.9, wide, 1.35), turn(base + 2.15, wide, 1.35)]);
    if (!many) { const g = "gold #b8923f"; s.bar(g, [x, base + 2.1, z], [x, base + 7, z], 0.22); s.bar(g, [x - d[0] * 1.2, base + 5.8, z - d[2] * 1.2], [x + d[0] * 1.2, base + 5.8, z + d[2] * 1.2], 0.2); for (const k of [-1, 1]) figure(s, x + d[0] * k, z + d[2] * k, base + 2.15, 2.1); continue; }
    for (let k = 0; k < many; k++) { const off = many > 1 ? k - 1 : 0; figure(s, x + d[0] * off * 0.9, z + d[2] * off * 0.9, base + 2.15 + (many > 1 && !off ? 0.7 : 0), many > 1 ? 2.2 : 2.6); }
  }
  return { s, at, under: [], base: min(...tris.flatMap((q) => q.t.map((p) => p[1]))) - foot, high: deck, road: { height: +deck.toFixed(2), width: 9.5, ends: [along[0].slice(0, 2), along.at(-1).slice(0, 2)], along } };
}

if (process.argv[1]?.endsWith("prague.mjs")) {
  const [out = ".", ...rest] = process.argv.slice(2), put = rest.includes("--place"), only = rest.filter((q) => q !== "--place");
  mkdirSync(out, { recursive: true });
  for (const [id, l] of Object.entries(LANDMARKS)) {
    if (only.length && !only.includes(id)) continue;
    const m = l.draw ? await l.draw() : await fromCity(l), file = join(out, `${id}.glb`), before = join(PLACE, "models", `${id}.json`), under = existsSync(before) ? JSON.parse(readFileSync(before, "utf8")).replaces : m.under, building = l.building ?? (existsSync(before) ? JSON.parse(readFileSync(before, "utf8")).building : under[0]);
    writeFileSync(file, glb(m.s));
    console.log(JSON.stringify({ id, building, base: +m.base.toFixed(1), high: +m.high.toFixed(1), under, road: m.road, triangles: [...m.s.sets].map(([k, p]) => `${k} ${p.length / 9}`) }));
    if (put) await addLandmark(PLACE, file, { id, building, name: l.name, by: "armandParser", at: m.at, replaces: under.filter((q) => q !== building), road: m.road, source: l.from === "bridges" ? BRIDGES : BUILDINGS, license: "CC-BY-4.0", credit: "Institut plánování a rozvoje hlavního města Prahy (IPR Praha), edited by OpenCities", notes: l.notes ?? "The city's own 3D model, turned into this map's form by site/scripts/art/prague.mjs. Roof colors are read from the city's photo of June 8, 2024. Windows and wall colors are typical ones, not measured." }, console.log);
  }
}
