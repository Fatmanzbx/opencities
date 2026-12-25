import * as THREE from "three";
import { aside } from "./aside.ts";
import type { Ground } from "./hills.ts";
import { sceneryStream, type Scenery } from "./scenery.ts";
import { treeVariation } from "./scenery-format.mjs";
import { treeFragment, treeShadowVertex, treeVertex } from "./shaders.ts";
export type { Scenery } from "./scenery.ts";

/** Where a place's photos and trees are, and half the width of each photo in meters. Null means the place has no photos. */
export type Extras = { /** Pines and firs instead of trees with round crowns. */ conifers?: boolean; /** Traffic drives on the left. */ left?: boolean; /** Tiny photos to show first, which opencities.dev makes for each place. */ first?: boolean; base: string; photos: [near: number, mid: number, far: number] | null; /** The middle of the near and the mid photo, in meters east and north of the center. */ spots?: { near?: [east: number, north: number]; mid?: [east: number, north: number] }; /** Where people look from on a map too wide for a phone to plant all of, as east and south. Without any, that is the center. */ focus?: [east: number, south: number][]; scenery?: Scenery };
/** How far around the center shadows also fall on other buildings, in meters. */
const SHADED = 1750;
/** The same for the wider map that hilly cities use. */
const WIDE = 6300;
const CELL = 800;

type Uniforms = Record<string, THREE.IUniform>;
type Cell = { middle: THREE.Vector3; near: THREE.Mesh; far: THREE.Mesh; shadow: THREE.Mesh; /** How much of a simple tree is leaves. */ crown: number };

/** A ball pushed in and out, so a crown isn't round. */
function lump(detail: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 5 + seed) * Math.sin(v.y * 4 + seed * 2) + 0.1 * Math.sin(v.z * 7 + seed * 3));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** A tree one meter tall. `aLeaf` is 1 on leaves and 0 on the trunk. Normals point out of the whole crown, which lights it softly. A simple tree ends with a plain trunk, which only a headset draws, because there it stands close by. */
export function treeGeometry(fine: boolean, conifer = false) {
  const position: number[] = [], normal: number[] = [], leaf: number[] = [], n = new THREE.Vector3();
  const add = (g: THREE.BufferGeometry, isLeaf: number) => {
    const flat = g.index ? g.toNonIndexed() : g, p = flat.attributes.position, own = flat.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      n.set(p.getX(i), (p.getY(i) - 0.55) * 1.1, p.getZ(i)).normalize();
      if (isLeaf) n.multiplyScalar(0.65).add(new THREE.Vector3(own.getX(i), own.getY(i), own.getZ(i)).multiplyScalar(0.35)).normalize();
      normal.push(n.x, n.y, n.z);
      leaf.push(isLeaf);
    }
  };
  if (conifer) {
    // Tiers of branches that narrow to a point, each a little out of round.
    if (fine) add(new THREE.CylinderGeometry(0.008, 0.02, 0.4, 5, 1, true).translate(0, 0.2, 0), 0);
    const tiers = fine ? 6 : 2;
    for (let i = 0; i < tiers; i++) {
      const low = 0.14 + (0.66 * i) / tiers, high = Math.min(1, low + (fine ? 0.32 : 0.62)), g = new THREE.ConeGeometry(0.17 * (1 - (0.78 * i) / tiers), high - low, fine ? 9 : 6, 1, true).rotateY(i * 1.3).translate(0, (low + high) / 2, 0), p = g.attributes.position;
      if (fine) for (let k = 0; k < p.count; k++) if (p.getY(k) < low + 0.01) { const w = 0.82 + 0.3 * Math.abs(Math.sin(Math.atan2(p.getZ(k), p.getX(k)) * 2.5 + i)); p.setXYZ(k, p.getX(k) * w, low - 0.03 * w, p.getZ(k) * w); }
      add(g, 1);
    }
  } else if (fine) {
    add(new THREE.CylinderGeometry(0.014, 0.028, 0.45, 5, 1, true).translate(0, 0.22, 0), 0);
    for (const [x, y, z, r, k] of [[0, 0.74, 0, 0.25, 1], [0.17, 0.58, 0.06, 0.21, 2], [-0.15, 0.6, 0.11, 0.21, 3], [0.02, 0.56, -0.18, 0.2, 4], [-0.08, 0.46, -0.04, 0.2, 5], [0.08, 0.47, 0.17, 0.17, 6]]) add(lump(1, k).scale(r, r * 0.92, r).translate(x, y, z), 1);
  } else add(lump(1, 2).scale(0.33, 0.37, 0.33).translate(0, 0.62, 0), 1);
  if (!fine) add(new THREE.CylinderGeometry(0.014, 0.028, 0.45, 3, 1, true).translate(0, 0.22, 0), 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("aLeaf", new THREE.Float32BufferAttribute(leaf, 1));
  return g;
}

/** How many corners of a tree are leaves. */
export const leavesOf = (g: THREE.BufferGeometry) => (g.attributes.aLeaf.array as Float32Array).reduce((n, leaf) => n + leaf, 0);

/** Loads a photo, unpacked away from the page's own work where the browser can. */
export async function picture(url: string): Promise<THREE.Texture> {
  if (!UNPACKS()) return new THREE.TextureLoader().loadAsync(url);
  const t = new THREE.Texture<ImageBitmap>(await new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }).loadAsync(url));
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/** Photos, trees and shadows between buildings. The plain city shows first, and this fades in when it arrives. */
/** Whether pictures can be unpacked away from the page's own work, right side up. Older versions of Safari and Firefox can't turn them. */
const UNPACKS = () => {
  const agent = navigator.userAgent, safari = /^((?!chrome|android).)*safari/i.test(agent) ? Number(/Version\/(\d+)/.exec(agent)?.[1] ?? 0) : Infinity, firefox = Number(/Firefox\/(\d+)/.exec(agent)?.[1] ?? Infinity);
  return typeof createImageBitmap === "function" && safari >= 17 && firefox >= 98;
};

export function buildDetail({ base, photos, spots, focus = [[0, 0]], conifers, first, scenery, town = 1 }: Extras & { town?: number }, scene: THREE.Scene, blocks: () => THREE.BufferGeometry[], light: Uniforms, ground: Ground, hilly: boolean, shadowOf: (vertexShader: string, geometry: THREE.BufferGeometry) => THREE.Mesh) {
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  blank.needsUpdate = true;
  const small = matchMedia("(pointer: coarse)").matches || innerWidth < 700;
  const ready = { value: 0 }, shaded = { value: 0 }, trees = { value: 0 };
  const uniforms: Uniforms = { uPhotoNear: { value: blank }, uPhotoMid: { value: blank }, uPhotoFar: { value: blank }, uPhoto: ready, uTown: { value: town }, uWidth: { value: new THREE.Vector3(...(photos ?? [1, 2, 3])) }, uNearAt: { value: new THREE.Vector2(...(spots?.near ?? [0, 0])) }, uMidAt: { value: new THREE.Vector2(...(spots?.mid ?? [0, 0])) }, uSunMap: { value: blank }, uSunView: { value: new THREE.Matrix4() }, uShaded: shaded, ...(hilly && { uWideMap: { value: blank }, uWideView: { value: new THREE.Matrix4() } }) };
  const defines: Record<string, number> = hilly ? { PHOTO: 1, HILLS: 1 } : { PHOTO: 1 };
  const owned: { dispose: () => void }[] = [blank], cells = new Set<Cell>();
  let loaded = false, grown = false, gone = false, planted: Int16Array | null = null;

  const maps = new Map<string, THREE.WebGLRenderTarget>();
  let drawer: THREE.WebGLRenderer | null = null;
  /** Draws every building from the sun's side. Nothing else moves, so this runs again only when the time of day changes. */
  const castShadows = (renderer: THREE.WebGLRenderer, reach: number, mapName: string, viewName: string) => {
    const size = Math.min(small ? 2048 : 4096, renderer.capabilities.maxTextureSize), back = reach * 2;
    const target = maps.get(mapName) ?? new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) });
    const camera = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 10, back * 2), only = new THREE.Scene();
    camera.position.copy(light.uSun.value).multiplyScalar(back);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    for (const g of blocks()) { const m = new THREE.Mesh(g, plain); m.frustumCulled = false; only.add(m); }
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.clear();
    aside(renderer, () => renderer.render(only, camera));
    renderer.setRenderTarget(before);
    plain.dispose();
    uniforms[mapName].value = target.depthTexture;
    uniforms[viewName].value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    shaded.value = 1;
    if (!maps.has(mapName)) { maps.set(mapName, target); owned.push(target); }
  };

  /** Which photos are the sharp ones by now, so a small one that comes late never takes their place. */
  const sharp = new Set<string>();
  const photosFrom = (renderer: THREE.WebGLRenderer, tiny = false) => (photos ? (["far", "mid", "near"] as const) : []).map(async (name) => {
    const t = await picture(`${base}/${name}${tiny ? "-first" : small ? "-small" : ""}.webp`), own = `uPhoto${name[0].toUpperCase()}${name.slice(1)}`, before = uniforms[own].value;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (gone || (tiny && sharp.has(name))) return t.dispose();
    if (!tiny) sharp.add(name);
    renderer.initTexture(t);
    // The graphics chip has it now, and the unpacked picture is large.
    if (typeof ImageBitmap === "function" && t.image instanceof ImageBitmap) t.image.close();
    if (before !== blank) before.dispose();
    owned.push(t);
    uniforms[own].value = t;
  });

  const shade = () => {
    if (!drawer || gone) return;
    castShadows(drawer, hilly ? 1100 : SHADED, "uSunMap", "uSunView");
    if (hilly) castShadows(drawer, WIDE, "uWideMap", "uWideView");
  };

  let brush: { shapes: THREE.BufferGeometry[]; crown: number; material: THREE.ShaderMaterial } | undefined;
  const plant = (list: Int16Array) => {
    const groups = new Map<string, number[]>(), own: Cell[] = [];
    for (let i = 0; i < list.length; i += 3) {
      const x = list[i] / 2, z = -list[i + 1] / 2;
      if (!scenery && small && focus.every(([a, b]) => Math.hypot(x - a, z - b) > 4500)) continue;
      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      if (!groups.has(key)) groups.set(key, []);
      const variation = scenery ? treeVariation(list[i], list[i + 1]) : (i * 0.137) % 1;
      groups.get(key)!.push(x, z, list[i + 2] / 10, variation);
    }
    if (!brush) {
      const shapes = [treeGeometry(true, conifers), treeGeometry(false, conifers)];
      brush = { shapes, crown: leavesOf(shapes[1]), material: new THREE.ShaderMaterial({ defines, vertexShader: treeVertex, fragmentShader: treeFragment, uniforms: { ...light, ...uniforms, uGrown: trees } }) };
      owned.push(brush.material, ...brush.shapes);
    }
    const { shapes, crown, material } = brush;
    for (const [key, numbers] of groups) {
      const [cx, cz] = key.split(",").map((n) => (Number(n) + 0.5) * CELL), spots = new THREE.InstancedBufferAttribute(new Float32Array(numbers), 4);
      const under = new Float32Array((numbers.length / 4) * 3), middle = ground(cx, cz);
      for (let i = 0; i < numbers.length / 4; i++) {
        const [x, z] = [numbers[i * 4], numbers[i * 4 + 1]];
        if (hilly) under.set([ground(x, z), (ground(x + 8, z) - ground(x - 8, z)) / 16, (ground(x, z + 8) - ground(x, z - 8)) / 16], i * 3);
      }
      const feet = new THREE.InstancedBufferAttribute(under, 3);
      const [near, far] = shapes.map((shape) => {
        const g = new THREE.InstancedBufferGeometry();
        for (const name of ["position", "normal", "aLeaf"]) g.setAttribute(name, scenery ? shape.attributes[name].clone() : shape.attributes[name]);
        g.setAttribute("aTree", spots);
        g.setAttribute("aGround", feet);
        g.instanceCount = numbers.length / 4;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, middle + 10, cz), CELL * (hilly ? 0.85 : 0.75));
        const m = new THREE.Mesh(g, material);
        m.renderOrder = 11;
        scene.add(m);
        return m;
      });
      far.geometry.setDrawRange(0, crown);
      const shadow = shadowOf(treeShadowVertex, far.geometry);
      const cell = { middle: new THREE.Vector3(cx, middle + 10, cz), near, far, shadow, crown };
      own.push(cell);
      cells.add(cell);
    }
    return () => {
      for (const c of own) {
        cells.delete(c);
        scene.remove(c.near, c.far, c.shadow);
        c.near.geometry.dispose();
        c.far.geometry.dispose();
        for (const material of [c.shadow.material].flat()) material.dispose();
      }
    };
  };

  const photoNames = ["uPhotoNear", "uPhotoMid", "uPhotoFar"];
  const streaming = scenery ? sceneryStream(base, scenery, photos, small, (rows) => { grown = true; return plant(rows); }, (band, texture) => {
    uniforms[photoNames[band]].value = texture ?? blank;
    loaded = photoNames.every((name) => uniforms[name].value !== blank);
  }) : null;
  if (streaming?.tiled) {
    defines.STREAMED_SCENERY = 1;
    Object.assign(uniforms, streaming.uniforms);
  }

  return {
    uniforms,
    defines,
    small,
    trees: () => streaming ? streaming.trees() : planted,
    sceneryStatus: () => streaming?.status() ?? { active: [], pending: [], failed: [], bytes: 0 },
    retryScenery: () => streaming?.retry(),
    treesReady: (x: number, z: number) => streaming?.treesReady(x, z) ?? true,
    treesFailed: (x: number, z: number) => streaming?.treesFailed(x, z) ?? false,
    cancelTreesPrep: () => streaming?.cancelTreesPrep(),
    shade,
    load(renderer: THREE.WebGLRenderer, done: () => void) {
      drawer = renderer;
      shade();
      if (streaming) { streaming.start(done); return; }
      const forest = fetch(`${base}/trees.bin`).then((r) => { if (!r.ok) throw new Error(`Trees: ${r.status}`); return r.arrayBuffer(); });
      const grow = (list: ArrayBuffer) => { if (gone) return; plant((planted = new Int16Array(list))); grown = true; done(); };
      // Without these the plain city stays.
      forest.then(grow).catch(() => {});
      if (!photos) return;
      // Small photos show within moments, and turn sharp when the full ones arrive.
      const seen = () => { if (gone) return; loaded = true; done(); };
      if (first) Promise.all(photosFrom(renderer, true)).then(seen, () => {});
      Promise.all(photosFrom(renderer)).then(seen, () => {});
    },
    /** Gets the photos again after the graphics chip lost them. */
    again(renderer: THREE.WebGLRenderer, done: () => void) {
      if (streaming) { streaming.restore(); done(); }
      else if (loaded) void Promise.all(photosFrom(renderer)).then(done, () => {});
    },
    settle(step: number) {
      if (photos && loaded) ready.value += (1 - ready.value) * step;
      if (grown) trees.value += (1 - trees.value) * step;
    },
    /** `worn` is for a headset, which draws everything twice: trees turn simple closer by, because they are most of what a street draws. */
    follow(eye: THREE.Vector3, target = eye, distance = 0, worn = 0) {
      const [full, most, shade] = worn ? [180, worn * 0.6, 450] : small ? [700, 3000, 1500] : [1300, 5200, 3000];
      streaming?.follow(eye, target, distance);
      for (const c of cells) {
        const away = eye.distanceTo(c.middle), close = away < full;
        c.far.geometry.setDrawRange(0, worn ? Infinity : c.crown);
        c.near.visible = close;
        c.far.visible = !close && away < most;
        c.shadow.visible = away < shade;
      }
    },
    dispose() {
      gone = true;
      streaming?.dispose();
      for (const o of owned) o.dispose();
    },
  };
}
