import * as THREE from "three";
import { cornersOf } from "./corners.ts";
import { picture } from "./detail.ts";
import { beyondFragment, LIGHT, terrainFragment, terrainVertex } from "./shaders.ts";

/** Real ground heights on a square grid, in decimeters above the sea. Each number is the change from the one before it, row by row from the north, which keeps the file small. */
export type Hills = { half: number; across: number; steps: number[] };
/** Coarse heights around the hills, which leave a hole for them: `ring` is how many squares wide it is on each side. */
export type Beyond = Hills & { ring: number; /** It has no photo of its own. */ bare?: boolean };
/** A raised road, or a bridge cable when it is under 2 meters wide: width, then east, north and up for each point, in half meters. */
export type Deck = [width: number, ...line: number[]];
/** The ground's height in meters at a place in the scene. */
export type Ground = (x: number, z: number) => number;

const FLAT: Ground = () => 0;

export function groundOf(hills?: Hills): Ground {
  if (!hills) return FLAT;
  const { half, across } = hills, up = heightsOf(hills), cell = (2 * half) / (across - 1);
  return (x, z) => {
    const c = Math.min(across - 1.001, Math.max(0, (x + half) / cell)), r = Math.min(across - 1.001, Math.max(0, (z + half) / cell));
    const i = Math.floor(c), j = Math.floor(r), u = c - i, v = r - j, at = j * across + i;
    const [a, b, d, e] = [up[at], up[at + 1], up[at + across], up[at + across + 1]];
    // The same two triangles the ground is drawn with, so nothing floats or sinks.
    return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
  };
}

/** The highest ground on the map, in meters. */
export const highestOf = (hills?: Hills) => hills ? heightsOf(hills).reduce((a, b) => Math.max(a, b), 0) : 0;

const kept = new WeakMap<Hills, Float32Array>();
function heightsOf(hills: Hills) {
  let up = kept.get(hills);
  if (!up) {
    up = new Float32Array(hills.steps.length);
    let sum = 0;
    hills.steps.forEach((s, i) => (up![i] = (sum += s) / 10));
    kept.set(hills, up);
  }
  return up;
}

/** Where a building stands on a slope: the lowest ground under it, and how far its middle is above that. */
export function footing(ground: Ground, ring: THREE.Vector2[]) {
  if (ground === FLAT) return { foot: 0, rise: 0 };
  const under = ring.map((p) => ground(p.x, -p.y)), foot = Math.min(...under);
  return { foot, rise: under.reduce((a, b) => a + b, 0) / under.length - foot };
}

/** The hills, wearing the map's own colors until the photos arrive. `paint` holds the flat layers in the order they are painted. */
export function buildHills(hills: Hills, paint: { geometry: THREE.BufferGeometry; color: string; over?: boolean }[], uniforms: Record<string, THREE.IUniform>, cliffs = false, country = false, rock?: string) {
  const { half, across } = hills, up = heightsOf(hills), cell = (2 * half) / (across - 1);
  const position = new Float32Array(across * across * 3), normal = new Float32Array(across * across * 3), index = new Uint32Array((across - 1) ** 2 * 6);
  let used = 0;
  const at = (i: number, j: number) => up[Math.min(across - 1, Math.max(0, j)) * across + Math.min(across - 1, Math.max(0, i))];
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) {
    const k = (j * across + i) * 3;
    position[k] = i * cell - half; position[k + 1] = up[j * across + i]; position[k + 2] = j * cell - half;
    const x = at(i - 1, j) - at(i + 1, j), z = at(i, j - 1) - at(i, j + 1), long = Math.sqrt(x * x + 4 * cell * cell + z * z);
    normal[k] = x / long; normal[k + 1] = (2 * cell) / long; normal[k + 2] = z / long;
    if (i + 1 < across && j + 1 < across) { const a = j * across + i, d = a + across; index[used++] = a; index[used++] = d; index[used++] = a + 1; index[used++] = a + 1; index[used++] = d; index[used++] = d + 1; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const map = { value: null as THREE.Texture | null };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { PHOTO: 1, HILLS: 1, ...(cliffs && { CLIFFS: 1 }), ...(country && { COUNTRY: 1 }), ...(rock && { ROCK: 1 }) }, vertexShader: terrainVertex, fragmentShader: terrainFragment, uniforms: { ...uniforms, uPaint: map, uWaterColor: { value: new THREE.Color(LIGHT.water) }, uHalf: { value: half }, ...(rock && { uRock: { value: new THREE.Color(rock) } }) }, side: THREE.DoubleSide }));
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  let target: THREE.WebGLRenderTarget | null = null;
  return {
    mesh,
    /** Paints the land, parks and streets into one picture, once. Where nothing is painted, the sea shows. */
    draw(renderer: THREE.WebGLRenderer, small: boolean) {
      const size = Math.min(small ? 2048 : 4096, renderer.capabilities.maxTextureSize), only = new THREE.Scene();
      target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const eye = new THREE.OrthographicCamera(-half, half, half, -half, 1, 100);
      eye.position.set(0, 50, 0);
      eye.up.set(0, 0, -1);
      eye.lookAt(0, 0, 0);
      const used = paint.map(({ geometry, color, over }, i) => {
        // Streets and parks keep to the land, so one that crosses water doesn't paint a causeway.
        const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), side: THREE.DoubleSide, depthTest: false, depthWrite: false, ...(over && { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }) });
        const o = new THREE.Mesh(geometry, m);
        o.renderOrder = i;
        // Three draws see-through things last, so everything counts as see-through to keep the order.
        m.transparent = true;
        o.frustumCulled = false;
        only.add(o);
        return m;
      });
      const before = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(only, eye);
      renderer.setRenderTarget(before);
      renderer.setClearColor(color, alpha);
      used.forEach((m) => m.dispose());
      paint.forEach((p) => p.geometry.dispose());
      map.value = target.texture;
    },
    dispose() {
      target?.dispose();
    },
  };
}

/** Lower than this, in meters, coarse ground by the coast is taken for the sea. */
const SHORE = 1;

/** The mountains past the map's edge. By the sea, only what stands above the water is drawn. A strip closes the gap where the coarse ground meets the fine. */
export function buildBeyond(beyond: Beyond, hills: Hills, ground: Ground, wild: string, uniforms: Record<string, THREE.IUniform>, coastal = false, edge?: string) {
  const { half, across, ring } = beyond, up = heightsOf(beyond), cell = (2 * half) / (across - 1), last = across - 1 - ring;
  const position: number[] = [], normal: number[] = [], index: number[] = [], n = new THREE.Vector3();
  const at = (i: number, j: number) => up[Math.min(across - 1, Math.max(0, j)) * across + Math.min(across - 1, Math.max(0, i))];
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) {
    position.push(i * cell - half, at(i, j), j * cell - half);
    normal.push(...n.set(at(i - 1, j) - at(i + 1, j), 2 * cell, at(i, j - 1) - at(i, j + 1)).normalize().toArray());
    if (i + 1 < across && j + 1 < across && !(i >= ring && i < last && j >= ring && j < last) && !(coastal && Math.max(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)) < SHORE)) { const a = j * across + i, d = a + across; index.push(a, d, a + 1, a + 1, d, d + 1); }
  }
  const coarse = groundOf(beyond), fine = hills.across - 1;
  for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (let k = 0; k <= fine; k++) {
    const x = hills.half * (x0 + ((x1 - x0) * k) / fine), z = hills.half * (z0 + ((z1 - z0) * k) / fine), a = position.length / 3;
    position.push(x, ground(x, z), z, x, coarse(x, z), z);
    normal.push(0, 1, 0, 0, 1, 0);
    // Over the sea there is no gap to close.
    if (k < fine && !(coastal && coarse(x, z) < SHORE)) index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const g = new THREE.BufferGeometry(), photo = { value: null as THREE.Texture | null }, seen = { value: 0 };
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { ...(coastal && { SHORE: SHORE.toFixed(1) }), ...(edge && { EDGE: edge }) }, vertexShader: terrainVertex, fragmentShader: beyondFragment, uniforms: { ...uniforms, uBeyond: photo, uSeen: seen, uWild: { value: new THREE.Color(wild) }, uHalf: { value: half } }, side: THREE.DoubleSide }));
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  let gone = false;
  return {
    mesh,
    load(url: string, done: () => void) { picture(url).then((t) => { if (gone) return t.dispose(); photo.value?.dispose(); photo.value = t; done(); }, () => {}); },
    settle(step: number) { if (photo.value) seen.value += (1 - seen.value) * step; },
    dispose() { gone = true; photo.value?.dispose(); },
  };
}

type Raised = { ground?: (x: number, z: number) => number; /** Which decks are earth ramps. */ banks?: number[]; /** Supports, each as [east, north, height of the road, direction, width of the road]. */ posts?: number[][] };

/** Bridges and raised roads: a road on top, a side you can see, and a soffit. Ramps reach the ground, and edges have a low wall except where another road joins. */
export const deckGeometry = (decks: Deck[], road: string, colors?: string[], raised?: Raised) => decksOf(decks, road, colors, raised)();

/** The same, for making only some of the roads at a time. They still join the others. */
export function decksOf(decks: Deck[], road: string, colors?: string[], { ground = () => 0, banks, posts = [] }: Raised = {}) {
  let all: ReturnType<typeof cornersOf>;
  const top = new THREE.Color(road).toArray(), solid = new Set(banks), concrete = new THREE.Color("#a3a29d").toArray();
  const face = (p: THREE.Vector3[], n: THREE.Vector3, color: number[], isTop = false) => { for (const i of [0, 1, 2, 0, 2, 3]) { all.start(); all.add(p[i].x, p[i].y, p[i].z); all.add(n.x, n.y, n.z); all.add(0, isTop ? -1 : 20); all.add(5, 0, 5, 20); all.add(color[0], color[1], color[2]); all.end(); } };
  const CELL = 30, squares = new Map<string, { index: number; a: THREE.Vector3; b: THREE.Vector3; half: number }[]>();
  /** Whether another raised road carries on past this edge. */
  const joined = (index: number, x: number, y: number, z: number) => (squares.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []).some((s) => {
    if (s.index === index) return false;
    const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, t = Math.max(0, Math.min(1, ((x - s.a.x) * dx + (z - s.a.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(s.a.x + dx * t - x, s.a.z + dz * t - z) < s.half && Math.abs(s.a.y + (s.b.y - s.a.y) * t - y) < 1.3;
  });
  const lines = decks.map(([width, ...flat], index) => {
    const line: THREE.Vector3[] = [];
    for (let i = 0; i < flat.length; i += 3) line.push(new THREE.Vector3(flat[i] / 2, flat[i + 2] / 2, -flat[i + 1] / 2));
    if (banks && width >= 2) for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], half = width / 2 + 0.9; for (let x = Math.floor((Math.min(a.x, b.x) - half) / CELL); x <= Math.floor((Math.max(a.x, b.x) + half) / CELL); x++) for (let z = Math.floor((Math.min(a.z, b.z) - half) / CELL); z <= Math.floor((Math.max(a.z, b.z) + half) / CELL); z++) { const k = `${x},${z}`, l = squares.get(k), s = { index, a, b, half }; if (l) l.push(s); else squares.set(k, [s]); } }
    return line;
  });
  return (which = lines.map((_, i) => i), held = posts.map((_, i) => i)) => {
  all = cornersOf({ position: 3, normal: 3, aWall: 2, aBuild: 4, aPaint: 3 });
  for (const index of which) {
    const line = lines[index];
    const width = decks[index][0];
    // The Golden Gate Bridge is orange. Everything else here is concrete or steel.
    const side = colors ? (colors[index] ? new THREE.Color(colors[index]).toArray() : concrete) : line.some((p) => p.x < -4400 && p.z < -1300 && p.z > -2700) ? new THREE.Color("#b5452f").toArray() : concrete;
    const cable = width < 2;
    const across = line.map((_, i) => {
      const d = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]);
      return new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(cable ? 1.1 : width / 2 + 0.8);
    });
    const thick = cable ? 2.2 : banks ? 1.4 : width > 10 ? 2.6 : 1.8, down = (p: THREE.Vector3) => { const q = p.clone(); q.y = solid.has(index) ? Math.min(p.y - 0.4, ground(p.x, p.z) - 1.5) : p.y - thick; return q; };
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b, s, t] = [line[i], line[i + 1], across[i], across[i + 1]], [al, ar, bl, br] = [a.clone().sub(s), a.clone().add(s), b.clone().sub(t), b.clone().add(t)];
      face([al, ar, br, bl], new THREE.Vector3(0, 1, 0), cable ? side : top, true);
      if (!solid.has(index)) face([down(al), down(ar), down(br), down(bl)], new THREE.Vector3(0, -1, 0), side);
      face([al, bl, down(bl), down(al)], s.clone().negate().normalize(), side);
      face([ar, br, down(br), down(ar)], s.clone().normalize(), side);
      if (!banks || cable) continue;
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / 12));
      for (const way of [-1, 1]) for (let k = 0; k < n; k++) {
        const at = (u: number, m: number, up: number) => { const p = a.clone().lerp(b, u).addScaledVector(s.clone().lerp(t, u), (way * (width / 2 + 0.8 + m)) / (width / 2 + 0.8)); p.y += up; return p; }, [u, v] = [k / n, (k + 1) / n], mid = at((u + v) / 2, 0, 0), past = at((u + v) / 2, 1.4, 0);
        if (mid.y - ground(mid.x, mid.z) < 1 || joined(index, mid.x, mid.y, mid.z) || joined(index, past.x, past.y, past.z)) continue;
        const out = s.clone().multiplyScalar(way).normalize();
        face([at(u, -0.3, 0), at(v, -0.3, 0), at(v, -0.3, 0.85), at(u, -0.3, 0.85)], out.clone().negate(), side);
        face([at(u, -0.3, 0.85), at(v, -0.3, 0.85), at(v, 0, 0.85), at(u, 0, 0.85)], new THREE.Vector3(0, 1, 0), side);
        face([at(u, 0, 0), at(v, 0, 0), at(v, 0, 0.85), at(u, 0, 0.85)], out, side);
      }
    }
  }
  for (const [x, y, up, turn, width] of held.map((i) => posts[i])) {
    // A beam across the road, on one post or two.
    const c = Math.cos(turn), s = Math.sin(turn), box = (side: number, along: number, over: number, low: number, high: number) => {
      const p = [[-along, -over], [along, -over], [along, over], [-along, over]].map(([u, v]) => new THREE.Vector3(x / 2 + c * u - s * (v + side), 0, -y / 2 - s * u - c * (v + side)));
      p.forEach((a, i) => { const b = p[(i + 1) % 4], out = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize().negate(); face([a.clone().setY(low), b.clone().setY(low), b.clone().setY(high), a.clone().setY(high)], out, concrete); });
    };
    const high = up / 2 - 1.3, foot = ground(x / 2, -y / 2) - 1.5;
    box(0, 0.7, width / 2 - 0.4, high - 1.1, high);
    for (const side of width > 9 ? [-width / 4, width / 4] : [0]) box(side, 0.55, 0.55, foot, high - 1);
  }
  return all.done();
  };
}
