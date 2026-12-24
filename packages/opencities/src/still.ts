// Draws one building or bridge as an architect's scale model, without a browser or a graphics card.
// The city around it is plain card, and the piece someone contributed keeps its real shape and colors.
import sharp from "sharp";
import * as THREE from "three";
import type { SceneData } from "./engine/build.ts";
import { applyEdits, type Edits } from "./engine/data.ts";
import { pairs } from "./engine/facades.ts";
import { deckGeometry } from "./engine/hills.ts";
import { landmarkGeometry } from "./engine/landmarks.ts";
import { modelGeometry } from "./engine/models.ts";
import { type Part, partGeometry } from "./engine/parts.ts";
import { STYLES } from "./engine/styles.ts";

/** The small piece of a map around one contribution, as `prepare.mjs` cuts it out. Distances are half meters, like the scene. */
export type Clip = {
  center: [lat: number, lon: number]; style: string; scene: SceneData; edits: Edits;
  /** The middle of the contribution, and how far around it the piece reaches. */
  at: [x: number, y: number]; reach: number;
  /** A building's map id. */
  id?: string;
  /** Both ends and the towers of a bridge, and its width in meters. */
  bridge?: { line: [x: number, y: number][]; width: number };
};
export type Paper = { /** The card the city is made of. */ card: string; ground: string; water: string; green: string; road: string; /** What the model fades into. */ back: string };

const FLAT = () => 0, nothing = () => 0;
/** Where the lamp stands, seen from the camera: to the left, above and behind it. */
const LAMP = [-0.72, 0.86, 0.5];
const linear = (c: string) => new THREE.Color(c).toArray() as [number, number, number];
const GAMMA = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const shown = (v: number) => GAMMA[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];

/** Three corners for each triangle: position, normal, wall coordinates and paint, plus whose it is. */
type Mesh = { position: Float32Array; normal: Float32Array; wall: Float32Array; paint: Float32Array; owner: Int32Array; mine: Uint8Array; facade: Uint8Array; count: number; owners: number };

function gather(pieces: { geometry: THREE.BufferGeometry; mine: boolean }[]): Mesh {
  const total = pieces.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
  const m: Mesh = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), wall: new Float32Array(total * 2), paint: new Float32Array(total * 3), owner: new Int32Array(total / 3), mine: new Uint8Array(pieces.length), facade: new Uint8Array(total / 3), count: total / 3, owners: pieces.length };
  let at = 0;
  pieces.forEach(({ geometry: { attributes: a }, mine }, owner) => {
    m.position.set(a.position.array, at * 3); m.normal.set(a.normal.array, at * 3); m.wall.set(a.aWall.array, at * 2); m.paint.set(a.aPaint.array, at * 3);
    m.mine[owner] = Number(mine);
    for (let i = 0; i < a.position.count / 3; i++) { m.owner[at / 3 + i] = owner; m.facade[at / 3 + i] = a.aBuild.array[i * 12 + 2]; }
    at += a.position.count;
  });
  return m;
}

/** All that stands on the ground, one piece for each building. */
function pieces({ scene, edits, center, id, bridge }: Clip) {
  const data = applyEdits(scene, edits, center), out: { geometry: THREE.BufferGeometry; mine: boolean }[] = [], groups = new Map<number, Part[]>();
  data.buildings.forEach(([own, height, ...ring], i) => groups.set(-1 - i, [[height, 0, 0, 0, 0, 0, "", "", i, own, ...ring]]));
  for (const p of data.parts ?? []) groups.set(p[8], [...(groups.get(p[8]) ?? []), p]);
  for (const parts of groups.values()) out.push({ geometry: partGeometry(parts, nothing, FLAT), mine: Boolean(id) && parts.some((p) => p[9] === id) });
  for (const m of data.models ?? []) out.push({ geometry: modelGeometry([{ ...m, corners: m.corners.map((v, i) => (i === 1 ? v - m.foot : v)), foot: 0 }], nothing), mine: Boolean(id) && m.id === id });
  for (const [height, ...ring] of data.stadiums) out.push({ geometry: partGeometry([[height * 2, 0, 0, 0, 0, 3, "", "", 1, 0, ...ring]], nothing, FLAT), mine: false });
  const near = (x: number, y: number, room: number) => Boolean(bridge?.line.some(([ax, ay], i) => {
    const b = bridge.line[i + 1];
    if (!b) return false;
    const [dx, dy] = [b[0] - ax, b[1] - ay], t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(ax + dx * t - x, ay + dy * t - y) < room;
  }));
  const wide = (bridge?.width ?? 0) + 24;
  for (const mine of [true, false]) {
    const beams = (data.beams ?? []).filter((b) => near((b[2] + b[5]) / 2, (b[3] + b[6]) / 2, wide) === mine), decks: NonNullable<SceneData["decks"]> = [], colors: string[] = [];
    data.decks?.forEach((d, i) => { const k = 1 + Math.floor((d.length - 1) / 6) * 3; if (near(d[k], d[k + 1], wide) === mine) { decks.push(d); colors.push(data.deckColors?.[i] ?? ""); } });
    // Tapered landmarks carry no map id, so they stay part of the city.
    if (beams.length || (!mine && data.tapers?.length)) out.push({ geometry: landmarkGeometry(mine ? [] : data.tapers ?? [], beams, FLAT), mine });
    if (decks.length) out.push({ geometry: deckGeometry(decks, "#6b6b6e", colors), mine });
  }
  return out;
}

/** The streets, water and parks, painted once and then laid under the model. */
async function floor({ scene, at, reach }: Clip, paper: Paper, size: number) {
  const k = size / (reach * 2), point = (x: number, y: number) => `${((x - at[0] + reach) * k).toFixed(1)} ${((at[1] + reach - y) * k).toFixed(1)}`;
  const line = (ring: number[], from = 0) => { let d = ""; for (let i = from; i < ring.length; i += 2) d += `${d ? "L" : "M"}${point(ring[i], ring[i + 1])}`; return d; };
  const fill = (rings: number[][], color: string) => (rings.length ? `<path fill="${color}" d="${rings.map((r) => `${line(r)}Z`).join("")}" fill-rule="nonzero"/>` : "");
  const roads = scene.roads.map((r) => `<path d="${line(r, 1)}" stroke-width="${(r[0] * 2 * k).toFixed(1)}"/>`).join("");
  const coastal = !scene.inland && scene.land.length > 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="${coastal ? paper.water : paper.ground}"/>${coastal ? fill(scene.land, paper.ground) : ""}${scene.green.map((g) => fill([g], paper.green)).join("")}${fill(scene.water, paper.water)}${fill(scene.islands, paper.green)}${fill(scene.piers, paper.ground)}<g fill="none" stroke="${paper.road}" stroke-linejoin="round" stroke-linecap="round">${roads}</g></svg>`;
  return sharp(Buffer.from(svg), { unlimited: true }).removeAlpha().raw().toBuffer();
}

/** Turns a point into a spot on the picture: x, y and depth. */
type Eye = { matrix: Float64Array; from: THREE.Vector3 };
function project(eye: Eye, p: Float32Array, i: number, w: number, h: number, out: Float64Array, k: number) {
  const m = eye.matrix, x = p[i], y = p[i + 1], z = p[i + 2], q = m[3] * x + m[7] * y + m[11] * z + m[15];
  out[k] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / q * 0.5 + 0.5) * w;
  out[k + 1] = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / q * 0.5) * h;
  out[k + 2] = 1 / q;
}

/** Visits every pixel of every triangle. `at` gets the pixel, 1 / depth, and the weights of the first two corners. */
function raster(mesh: Mesh, eye: Eye, w: number, h: number, skip: (tri: number) => boolean, at: (pixel: number, near: number, tri: number, a: number, b: number) => void) {
  const s = new Float64Array(9);
  for (let t = 0; t < mesh.count; t++) {
    if (skip(t)) continue;
    for (let j = 0; j < 3; j++) project(eye, mesh.position, t * 9 + j * 3, w, h, s, j * 3);
    // Behind the camera.
    if (s[2] <= 0 || s[5] <= 0 || s[8] <= 0) continue;
    const area = (s[3] - s[0]) * (s[7] - s[1]) - (s[4] - s[1]) * (s[6] - s[0]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(s[0], s[3], s[6]))), x1 = Math.min(w - 1, Math.ceil(Math.max(s[0], s[3], s[6]))), y0 = Math.max(0, Math.floor(Math.min(s[1], s[4], s[7]))), y1 = Math.min(h - 1, Math.ceil(Math.max(s[1], s[4], s[7])));
    const s0 = s[0], s1 = s[1], s2 = s[2], s5 = s[5], s8 = s[8], bx = (s[7] - s1) / area, by = (s0 - s[6]) / area, cx = (s1 - s[4]) / area, cy = (s[3] - s0) / area;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5 - s1, b0 = py * by - s0 * bx, c0 = py * cy - s0 * cx;
      for (let x = x0; x <= x1; x++) {
        const b = b0 + (x + 0.5) * bx, c = c0 + (x + 0.5) * cx, a = 1 - b - c;
        if (a < 0 || b < 0 || c < 0) continue;
        const near = a * s2 + b * s5 + c * s8;
        at(y * w + x, near, t, (a * s2) / near, (b * s5) / near);
      }
    }
  }
}

export type Shot = { width: number; height: number; paper: Paper };

/** The picture, as PNG. */
export async function still(clip: Clip, { width, height, paper }: Shot): Promise<Buffer> {
  const mesh = gather(pieces(clip)), looks = (STYLES[clip.style] ?? STYLES.city), box = new THREE.Box3(), points: THREE.Vector3[] = [], met = new Set<string>();
  const mine = (t: number) => mesh.mine[mesh.owner[t]] === 1;
  for (let t = 0; t < mesh.count; t++) if (mine(t)) for (let j = 0; j < 3; j++) { const p = new THREE.Vector3().fromArray(mesh.position, t * 9 + j * 3); box.expandByPoint(p); const key = `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`; if (!met.has(key)) { met.add(key); points.push(p); } }
  if (box.isEmpty()) throw new Error("There is nothing to draw here");
  const middle = box.getCenter(new THREE.Vector3()), tall = box.max.y;

  const camera = new THREE.PerspectiveCamera(24, width / height, 1, 1e5), rise = clip.bridge ? 0.3 : 0.44;
  const look = (turn: number): Eye => {
    let far = 200;
    const target = middle.clone(), aim = () => { camera.position.set(target.x + Math.sin(turn) * Math.cos(rise) * far, target.y + Math.sin(rise) * far, target.z + Math.cos(turn) * Math.cos(rise) * far); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
    // Step back until the piece fills most of the picture, and keep it in the middle.
    for (let i = 0; i < 14; i++) {
      aim();
      const edge = new THREE.Box2(), p = new THREE.Vector3();
      for (const q of points) { p.copy(q).project(camera); edge.expandByPoint(new THREE.Vector2(p.x, p.y)); }
      const size = Math.max((edge.max.x - edge.min.x) / 2 / (clip.bridge ? 0.92 : 0.6), (edge.max.y - edge.min.y) / 2 / 0.7), off = edge.getCenter(new THREE.Vector2()), span = Math.tan((12 * Math.PI) / 180) * far;
      target.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), off.x * span * camera.aspect).addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), off.y * span);
      far *= Math.min(4, Math.max(0.3, size));
    }
    aim();
    return { matrix: Float64Array.from(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements), from: camera.position.clone() };
  };

  // Walk around the piece and stop where the most of it shows.
  const small = { w: 120, h: Math.round((120 * height) / width) };
  const seen = (eye: Eye) => {
    const depth = new Float32Array(small.w * small.h), hidden = new Map<number, number>();
    let shows = 0;
    raster(mesh, eye, small.w, small.h, (t) => !mine(t), (i, near) => { if (!depth[i]) shows++; if (near > depth[i]) depth[i] = near; });
    // Only what stands nearer than the camera can hide it.
    const P = mesh.position, room = eye.from.distanceTo(middle) ** 2, apart = (t: number) => { for (let k = t * 9; k < t * 9 + 9; k += 3) if ((P[k] - middle.x) ** 2 + (P[k + 2] - middle.z) ** 2 < room) return false; return true; };
    const covered = new Uint8Array(depth.length);
    raster(mesh, eye, small.w, small.h, (t) => mine(t) || apart(t), (i, near, t) => { if (depth[i] && near > depth[i]) { covered[i] = 1; hidden.set(mesh.owner[t], (hidden.get(mesh.owner[t]) ?? 0) + 1); } });
    return { shows, hidden, open: covered.reduce((n, c) => n - c, shows) };
  };
  const views = Array.from({ length: 12 }, (_, i) => { const turn = (i / 12) * Math.PI * 2 + 0.2, eye = look(turn); return { turn, eye, ...seen(eye) }; });
  const best = views.reduce((a, b) => (b.open > a.open ? b : a)), eye = best.eye;
  // Whatever still stands in the way is lifted out of the model.
  const lifted = new Set([...best.hidden].filter(([, n]) => n > best.shows * 0.004).map(([owner]) => owner));
  const out = (t: number) => lifted.has(mesh.owner[t]);

  // More samples than pixels, for smooth edges.
  const W = Math.round(width * 1.5), H = Math.round(height * 1.5), depth = new Float32Array(W * H), tri = new Int32Array(W * H).fill(-1), wa = new Float32Array(W * H), wb = new Float32Array(W * H);
  look(best.turn);
  raster(mesh, eye, W, H, out, (i, near, t, a, b) => { if (near > depth[i]) { depth[i] = near; tri[i] = t; wa[i] = a; wb[i] = b; } });

  // The lamp's own view of the model tells which spots it reaches.
  const lamp = new THREE.Vector3(...LAMP).applyAxisAngle(new THREE.Vector3(0, 1, 0), best.turn).normalize(), reach = clip.reach / 2;
  const flat = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 1, reach * 8), N = 2048, dark = new Float32Array(N * N).fill(-1e9);
  const spread = Math.min(reach, Math.max(tall * 2.6, middle.distanceTo(new THREE.Vector3(box.max.x, middle.y, box.max.z)) * 3));
  flat.left = flat.bottom = -spread; flat.right = flat.top = spread;
  flat.position.copy(middle).setY(0).addScaledVector(lamp, reach * 4); flat.lookAt(middle.x, 0, middle.z); flat.updateMatrixWorld(); flat.updateProjectionMatrix();
  const L = new THREE.Matrix4().multiplyMatrices(flat.projectionMatrix, flat.matrixWorldInverse).elements;
  const lx = (x: number, y: number, z: number) => ((L[0] * x + L[4] * y + L[8] * z + L[12]) * 0.5 + 0.5) * N, ly = (x: number, y: number, z: number) => ((L[1] * x + L[5] * y + L[9] * z + L[13]) * 0.5 + 0.5) * N, toward = (x: number, y: number, z: number) => x * lamp.x + y * lamp.y + z * lamp.z;
  {
    const P = mesh.position, u = [0, 0, 0], v = [0, 0, 0], d = [0, 0, 0];
    for (let t = 0; t < mesh.count; t++) {
      if (out(t)) continue;
      for (let j = 0; j < 3; j++) { const k = t * 9 + j * 3; u[j] = lx(P[k], P[k + 1], P[k + 2]); v[j] = ly(P[k], P[k + 1], P[k + 2]); d[j] = toward(P[k], P[k + 1], P[k + 2]); }
      const area = (u[1] - u[0]) * (v[2] - v[0]) - (v[1] - v[0]) * (u[2] - u[0]);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(...u))), x1 = Math.min(N - 1, Math.ceil(Math.max(...u))), y0 = Math.max(0, Math.floor(Math.min(...v))), y1 = Math.min(N - 1, Math.ceil(Math.max(...v)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - u[0], py = y + 0.5 - v[0], b = (px * (v[2] - v[0]) - py * (u[2] - u[0])) / area, c = ((u[1] - u[0]) * py - (v[1] - v[0]) * px) / area;
        if (b < 0 || c < 0 || b + c > 1) continue;
        const near = d[0] + b * (d[1] - d[0]) + c * (d[2] - d[0]);
        if (near > dark[y * N + x]) dark[y * N + x] = near;
      }
    }
  }
  const texel = (spread * 2) / N;
  const lit = (x: number, y: number, z: number, slack: number) => {
    const cx = Math.floor(lx(x, y, z)), cy = Math.floor(ly(x, y, z)), d = toward(x, y, z) + 0.25 + texel * slack;
    if (cx < 3 || cy < 3 || cx >= N - 3 || cy >= N - 3) return 1;
    let sum = 0;
    for (let j = -2; j <= 2; j += 2) for (let i = -2; i <= 2; i += 2) sum += dark[(cy + j) * N + cx + i] <= d ? 1 : 0;
    return sum / 9;
  };

  const size = 2200, under = await floor(clip, paper, size), card = linear(paper.card), back = linear(paper.back), walls = looks.walls.map(linear), roofs = looks.roofs.map(linear);
  const turned = new THREE.Matrix4().fromArray(eye.matrix).invert(), inv = turned.elements, pixels = Buffer.alloc(W * H * 3), P = mesh.position, wide = clip.reach / 2;
  const [mx, mz] = [clip.at[0] / 2, -clip.at[1] / 2], fadeFrom = wide * 0.5, fadeTo = wide * 0.94;
  const home = walls[(clip.id ? Number(clip.id.slice(1)) : 0) % walls.length], top = roofs[(clip.id ? Number(clip.id.slice(1)) : 0) % roofs.length];
  for (let i = 0; i < W * H; i++) {
    const t = tri[i];
    let r: number, g: number, b: number, x: number, y: number, z: number, light: number, own = false;
    if (t < 0) {
      // Where this pixel's line of sight meets the ground.
      const sx = (((i % W) + 0.5) / W) * 2 - 1, sy = 1 - ((Math.floor(i / W) + 0.5) / H) * 2, q = inv[3] * sx + inv[7] * sy + inv[11] + inv[15];
      const dx = (inv[0] * sx + inv[4] * sy + inv[8] + inv[12]) / q - eye.from.x, dy = (inv[1] * sx + inv[5] * sy + inv[9] + inv[13]) / q - eye.from.y, dz = (inv[2] * sx + inv[6] * sy + inv[10] + inv[14]) / q - eye.from.z, k = dy < 0 ? -eye.from.y / dy : 1e9;
      x = eye.from.x + dx * k; y = 0; z = eye.from.z + dz * k;
      const u = Math.floor(((x - mx + wide) / (wide * 2)) * size), v = Math.floor(((z - mz + wide) / (wide * 2)) * size);
      if (u < 0 || v < 0 || u >= size || v >= size) { [r, g, b] = back; light = 1; } else { const f = (v * size + u) * 3; r = LINEAR[under[f]]; g = LINEAR[under[f + 1]]; b = LINEAR[under[f + 2]]; light = 0.52 + 0.48 * lit(x, y, z, 2); }
    } else {
      const a = wa[i], c = wb[i], e = 1 - a - c, k = t * 9, w = t * 6;
      x = P[k] * a + P[k + 3] * c + P[k + 6] * e; y = P[k + 1] * a + P[k + 4] * c + P[k + 7] * e; z = P[k + 2] * a + P[k + 5] * c + P[k + 8] * e;
      const M = mesh.normal;
      let nx = M[k] * a + M[k + 3] * c + M[k + 6] * e, ny = M[k + 1] * a + M[k + 4] * c + M[k + 7] * e, nz = M[k + 2] * a + M[k + 5] * c + M[k + 8] * e;
      if (nx * (eye.from.x - x) + ny * (eye.from.y - y) + nz * (eye.from.z - z) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const face = nx * lamp.x + ny * lamp.y + nz * lamp.z, u = mesh.wall[w] * a + mesh.wall[w + 2] * c + mesh.wall[w + 4] * e, v = mesh.wall[w + 1] * a + mesh.wall[w + 3] * c + mesh.wall[w + 5] * e;
      own = mine(t);
      if (own) {
        const paint = mesh.paint[t * 9] >= 0 ? [mesh.paint[t * 9], mesh.paint[t * 9 + 1], mesh.paint[t * 9 + 2]] : v < 0 ? top : home;
        [r, g, b] = paint;
        // Windows, by the same rules as the map: 0 separate, 1 glass, 2 long bands, 3 tall piers, 5 none.
        const kind = mesh.facade[t], across = u - Math.floor(u), up = v / 3.6 - Math.floor(v / 3.6);
        if (v > 0 && kind < 4) {
          const pane = kind === 1 ? (across > 0.08 && up > 0.1 ? 1 : 0) : kind === 2 ? (up > 0.38 && up < 0.86 ? 1 : 0) : kind === 3 ? (across > 0.28 && across < 0.72 && up > 0.12 ? 1 : 0) : across > 0.3 && across < 0.7 && up > 0.3 && up < 0.8 ? 1 : 0;
          const shine = 0.75 + 0.5 * Math.min(1, y / Math.max(30, tall)), strength = pane * (kind === 1 ? 0.82 : 0.72);
          r += (0.075 * shine - r) * strength; g += (0.135 * shine - g) * strength; b += (0.2 * shine - b) * strength;
        }
      } else [r, g, b] = card;
      const sun = face > 0 ? face * lit(x, y, z, 2 + 5 * (1 - face)) : 0;
      // Light from the sky, which walls near the street get less of.
      light = (0.34 + 0.16 * ny) * (0.72 + 0.28 * Math.min(1, y / 14)) + 0.72 * sun;
      if (own) light *= 1.12;
    }
    // The edges of the model fade away, but never the piece itself.
    const away = own ? 0 : Math.min(1, Math.max(0, (Math.hypot(x - mx, z - mz) - fadeFrom) / (fadeTo - fadeFrom))), fade = away * away * (3 - 2 * away);
    pixels[i * 3] = shown(r * light * (1 - fade) + back[0] * fade); pixels[i * 3 + 1] = shown(g * light * (1 - fade) + back[1] * fade); pixels[i * 3 + 2] = shown(b * light * (1 - fade) + back[2] * fade);
  }
  return sharp(pixels, { raw: { width: W, height: H, channels: 3 } }).resize(width, height, { kernel: "cubic" }).png().toBuffer();
}
