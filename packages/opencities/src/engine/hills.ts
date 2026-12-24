import * as THREE from "three";
import { LIGHT, terrainFragment, terrainVertex } from "./shaders.ts";

/** Real ground heights on a square grid, in decimeters above the sea. Each number is the change from the one before it, row by row from the north, which keeps the file small. */
export type Hills = { half: number; across: number; steps: number[] };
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
export function buildHills(hills: Hills, paint: { geometry: THREE.BufferGeometry; color: string; over?: boolean }[], uniforms: Record<string, THREE.IUniform>) {
  const { half, across } = hills, up = heightsOf(hills), cell = (2 * half) / (across - 1);
  const position = new Float32Array(across * across * 3), normal = new Float32Array(across * across * 3), index: number[] = [], n = new THREE.Vector3();
  const at = (i: number, j: number) => up[Math.min(across - 1, Math.max(0, j)) * across + Math.min(across - 1, Math.max(0, i))];
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) {
    const k = (j * across + i) * 3;
    position.set([i * cell - half, at(i, j), j * cell - half], k);
    normal.set(n.set(at(i - 1, j) - at(i + 1, j), 2 * cell, at(i, j - 1) - at(i, j + 1)).normalize().toArray(), k);
    if (i + 1 < across && j + 1 < across) { const a = j * across + i, d = a + across; index.push(a, d, a + 1, a + 1, d, d + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setIndex(index);
  const map = { value: null as THREE.Texture | null };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { PHOTO: 1, HILLS: 1 }, vertexShader: terrainVertex, fragmentShader: terrainFragment, uniforms: { ...uniforms, uPaint: map, uWaterColor: { value: new THREE.Color(LIGHT.water) }, uHalf: { value: half } }, side: THREE.DoubleSide }));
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

/** Bridges and raised freeways at their scanned heights: a road on top, a side you can see, and a soffit. */
export function deckGeometry(decks: Deck[], road: string, colors?: string[]) {
  const position: number[] = [], normal: number[] = [], wall: number[] = [], build: number[] = [], paint: number[] = [];
  const top = new THREE.Color(road).toArray();
  for (const [index, [width, ...flat]] of decks.entries()) {
    const line: THREE.Vector3[] = [];
    for (let i = 0; i < flat.length; i += 3) line.push(new THREE.Vector3(flat[i] / 2, flat[i + 2] / 2, -flat[i + 1] / 2));
    // The Golden Gate Bridge is orange. Everything else here is concrete or steel.
    const side = new THREE.Color(colors ? colors[index] || "#a3a29d" : line.some((p) => p.x < -4400 && p.z < -1300 && p.z > -2700) ? "#b5452f" : "#a3a29d").toArray();
    const cable = width < 2;
    const across = line.map((_, i) => {
      const d = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]);
      return new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(cable ? 1.1 : width / 2 + 0.8);
    });
    const thick = cable ? 2.2 : width > 10 ? 2.6 : 1.8;
    const quad = (p: THREE.Vector3[], n: THREE.Vector3, isTop: boolean) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        position.push(p[i].x, p[i].y, p[i].z);
        normal.push(n.x, n.y, n.z);
        wall.push(0, isTop ? -1 : 20);
        build.push(5, 0, 5, 20);
        paint.push(...(isTop && !cable ? top : side));
      }
    };
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b, s, t] = [line[i], line[i + 1], across[i], across[i + 1]], down = new THREE.Vector3(0, -thick, 0);
      const [al, ar, bl, br] = [a.clone().sub(s), a.clone().add(s), b.clone().sub(t), b.clone().add(t)];
      quad([al, ar, br, bl], new THREE.Vector3(0, 1, 0), true);
      quad([al.clone().add(down), ar.clone().add(down), br.clone().add(down), bl.clone().add(down)], new THREE.Vector3(0, -1, 0), false);
      quad([al, bl, bl.clone().add(down), al.clone().add(down)], s.clone().negate().normalize(), false);
      quad([ar, br, br.clone().add(down), ar.clone().add(down)], s.clone().normalize(), false);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["aWall", wall, 2], ["aBuild", build, 4], ["aPaint", paint, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return g;
}
