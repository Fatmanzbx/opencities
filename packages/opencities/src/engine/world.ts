import * as THREE from "three";
import { buildingGeometry, flatGeometry, roadGeometry, type SceneData } from "./build.ts";
import { compact, letGo } from "./corners.ts";
import { picture, treeGeometry } from "./detail.ts";
import { pairs } from "./facades.ts";
import { tileOf } from "./grid.ts";
import { type Deck, decksOf, type Ground, paintFlat } from "./hills.ts";
import { buildLight, type Time } from "./light.ts";
import { type Part, partGeometry } from "./parts.ts";
import { treeVariation } from "./scenery-format.mjs";
import { buildingFragment, buildingVertex, flatFragment, flatVertex, LIGHT, type Look, shadowFragment, skyFragment, skyVertex, terrainFragment, terrainVertex, treeFragment, treeShadowVertex, treeVertex } from "./shaders.ts";
import { STYLES } from "./styles.ts";
import { stream } from "./tiles.ts";
import type { CameraPose } from "./view.ts";
import { ACROSS, boxOf, CELLS, FULL, keyOf, PAD, SIMPLE, UNITS } from "./world-format.mjs";

// The shared map: every city in one scene, made of tiles that belong to a spot on Earth.
// A tile that isn't here yet shows as part of the simpler one above it.

/** The name of a tile's file, the name of its photo, and about how much memory it takes. */
type Entry = [name: string, photo: string, bytes: number];
type Flat = { land: number[][]; green: number[][]; water: number[][]; islands: number[][]; piers: number[][]; roads: number[][]; stadiums: number[][] };
type Town = { style: string; b: [number, string | 0, number, ...number[]][]; p: Part[]; t: Part[]; s: number[][]; k: Record<string, number> };
type Tile = Flat & { h: number[]; look: string; towns?: Town[]; decks?: [number, string, number, ...number[]][]; around?: [number, string, number, ...number[]][]; posts?: number[][]; trees?: string; blocks?: Record<string, Record<string, Town["b"]>>; kids?: Record<string, Entry> };
export type Node = { key: string; zoom: number; x: number; y: number; entry: Entry; /** In the scene's meters. */ box: THREE.Box3 };
type Seen = { eye: THREE.Vector3; focus: THREE.Vector3; frustum: THREE.Frustum; far: number; reach: number };

/** Tiles around the camera that show everything, in meters. */
const REACH = 6500, REACH_SMALL = 3200;
const SIDE = CELLS + 3;

/** Which tiles a view needs, most needed first. The simple ones come before the full ones inside them, so there is always something to show. */
export function wanted(nodes: Iterable<Node>, { eye, focus, frustum, far, reach }: Seen) {
  const out: { node: Node; score: number }[] = [];
  for (const node of nodes) {
    const away = node.box.distanceToPoint(eye), close = Math.min(away, node.box.distanceToPoint(focus)), seen = frustum.intersectsBox(node.box);
    if (node.zoom === FULL ? close > reach || (!seen && close > 900) : close > far || (!seen && close > 3000)) continue;
    out.push({ node, score: node.zoom === FULL ? close + away * 0.3 + (seen ? 0 : 3000) : (node.zoom - 100) * 1e6 + away });
  }
  return out.sort((a, b) => a.score - b.score).map(({ node }) => ({ key: node.key, bytes: node.entry[2] }));
}

/** The ground of one tile, from heights in decimeters that start one square outside its northwest corner. */
export function groundIn(up: Float32Array, x0: number, z0: number, wide: number, deep: number): Ground {
  return (x, z) => {
    const c = Math.min(SIDE - 1.001, Math.max(0, ((x - x0) / wide) * CELLS + 1)), r = Math.min(SIDE - 1.001, Math.max(0, ((z - z0) / deep) * CELLS + 1));
    const i = Math.floor(c), j = Math.floor(r), u = c - i, v = r - j, at = j * SIDE + i, [a, b, d, e] = [up[at], up[at + 1], up[at + SIDE], up[at + SIDE + 1]];
    return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
  };
}

/** Part of a tile's ground, with a short wall down from its edges that hides the gap where a finer tile meets a coarser one. */
function groundGeometry(up: Float32Array, [x0, z0, wide, deep]: number[], [i0, j0, i1, j1]: number[], drop: number) {
  const position: number[] = [], normal: number[] = [], index: number[] = [], n = new THREE.Vector3(), cw = wide / CELLS, cd = deep / CELLS, across = i1 - i0 + 1;
  const at = (i: number, j: number) => up[(j + 1) * SIDE + i + 1];
  const put = (i: number, j: number, down = 0) => {
    position.push(x0 + i * cw, at(i, j) - down, z0 + j * cd);
    normal.push(...n.set((at(i - 1, j) - at(i + 1, j)) / cw, 2, (at(i, j - 1) - at(i, j + 1)) / cd).normalize().toArray());
  };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    put(i, j);
    if (i < i1 && j < j1) { const a = (j - j0) * across + i - i0, d = a + across; index.push(a, d, a + 1, a + 1, d, d + 1); }
  }
  const edge = (list: [number, number][]) => list.forEach(([i, j], k) => {
    const a = position.length / 3;
    put(i, j); put(i, j, drop);
    if (k + 1 < list.length) index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  });
  const along = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k);
  edge(along(i0, i1).map((i) => [i, j0])); edge(along(i0, i1).map((i) => [i, j1])); edge(along(j0, j1).map((j) => [i0, j])); edge(along(j0, j1).map((j) => [i1, j]));
  const g = new THREE.BufferGeometry().setIndex(index);
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  return g;
}

export type WorldStatus = { full: number; simple: number; waiting: number; failed: number };
export type WorldView = { pose: () => CameraPose; status: () => WorldStatus; setTime: (time: Time) => void; remove: () => void };

/** Draws the shared map inside an element that has a height. */
export function mountWorld(el: HTMLElement, { base = "/world", camera: start, onStatus, onError }: { base?: string; camera: CameraPose; onStatus?: (status: WorldStatus) => void; onError?: (error: Error) => void }): WorldView {
  const view = document.createElement("canvas");
  view.style.cssText = "display:block;width:100%;height:100%;touch-action:none;cursor:grab";
  el.append(view);
  const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, stencil: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  THREE.ColorManagement.enabled = false;
  const small = matchMedia("(pointer: coarse)").matches || innerWidth < 700, life = new AbortController();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 4, 60_000), light = buildLight();

  // Positions count from where the view opened. A trip of hundreds of kilometers will need to move this along with the camera.
  const [lat0, lon0] = start.at, M = 111320, across0 = M * Math.cos((lat0 * Math.PI) / 180);
  const toScene = (lat: number, lon: number): [number, number] => [((((lon - lon0 + 180) % 360) + 360) % 360 - 180) * across0, (lat0 - lat) * M];
  const spanOf = (zoom: number, x: number, y: number) => { const [w, s, e, n] = boxOf(zoom, x, y), [x0, z0] = toScene(n, w); return [x0, z0, (e - w) * across0, (n - s) * M]; };

  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  blank.needsUpdate = true;
  const uFar = { value: 6000 }, grown = { value: 1 }, still = { value: 0 }, shaded = { value: 0 }, time = { value: 0 };
  const shared: Record<string, THREE.IUniform> = {
    ...light.uniforms, uFar, uSnow: still, uStorm: still, uHelp: still, uTime: time, uShaded: shaded,
    uTone: { value: Array.from({ length: 4 }, () => new THREE.Color()) }, uWaterColor: { value: new THREE.Color(LIGHT.water) },
    uSunMap: { value: blank }, uWideMap: { value: blank }, uSunView: { value: new THREE.Matrix4() }, uWideView: { value: new THREE.Matrix4() },
  };
  const defines = { PHOTO: 1, HILLS: 1, TILED: 1 }, colors = (list: string[]) => ({ value: list.map((c) => new THREE.Color(c)) }), lookOf = (style: string): Look => STYLES[style] ?? STYLES.city;

  const sky = new THREE.Mesh(new THREE.SphereGeometry(40_000, 32, 16), new THREE.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms: shared, side: THREE.BackSide, depthWrite: false }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  // The country between and beyond the cities, until a light map fills it in.
  const plain = new THREE.Mesh(new THREE.PlaneGeometry(120_000, 120_000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: flatVertex, fragmentShader: flatFragment, uniforms: { ...shared, uColor: { value: new THREE.Color("#a5a198") }, uWater: still, uLamp: still }, depthWrite: false, side: THREE.DoubleSide }));
  plain.frustumCulled = false;
  scene.add(sky, plain);

  type Here = { node: Node; group: THREE.Group; ground: Ground; shown: { value: number }; whole: boolean; cells: Map<number, THREE.Object3D>; solid: THREE.BufferGeometry[]; trees: { near: THREE.Mesh; far: THREE.Mesh; shadow: THREE.Mesh; middle: THREE.Vector3 } | null; dispose: () => void };
  const nodes = new Map<string, Node>(), here = new Map<string, Here>(), jobs: { owner: Here; run: () => void }[] = [];
  const learn = (zoom: number, x: number, y: number, entry: Entry) => {
    const [x0, z0, wide, deep] = spanOf(zoom, x, y);
    nodes.set(keyOf(zoom, x, y), { key: keyOf(zoom, x, y), zoom, x, y, entry, box: new THREE.Box3(new THREE.Vector3(x0, -20, z0), new THREE.Vector3(x0 + wide, 320, z0 + deep)) });
  };
  const crowns = [treeGeometry(true), treeGeometry(false)], leaves = new THREE.ShaderMaterial({ defines: { PHOTO: 1, HILLS: 1 }, vertexShader: treeVertex, fragmentShader: treeFragment, uniforms: { ...shared, uGrown: grown } });
  const under = new THREE.ShaderMaterial({ vertexShader: treeShadowVertex, fragmentShader: shadowFragment, uniforms: { ...shared, uGrown: grown }, transparent: true, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp });

  const mount = (key: string, { tile, photo }: { tile: Tile; photo: THREE.Texture }) => {
    const node = nodes.get(key)!, full = node.zoom === FULL, span = spanOf(node.zoom, node.x, node.y), [x0, z0, wide, deep] = span, look = lookOf(tile.look);
    let sum = 0;
    const up = Float32Array.from(tile.h, (s) => (sum += s) / 10), ground = groundIn(up, x0, z0, wide, deep);
    const east = (u: number) => 2 * (x0 + (u / UNITS) * wide), north = (v: number) => 2 * ((v / UNITS) * deep - z0 - deep);
    /** A row with its positions in the half meters that every builder takes. */
    const row = <T extends unknown[]>(r: T, from: number, step = 2): T => r.map((v, i) => (i < from || (i - from) % step > 1 ? v : (i - from) % step ? north(v as number) : east(v as number))) as T;
    for (const [cell, entry] of Object.entries(tile.kids ?? {})) learn([FULL, ...SIMPLE][SIMPLE.indexOf(node.zoom)], node.x * ACROSS + (Number(cell) % ACROSS), node.y * ACROSS + Math.floor(Number(cell) / ACROSS), entry);

    const layer = (rings: number[][], color: string) => ({ geometry: flatGeometry(rings.map((r) => pairs(row(r, 0)))), color });
    const edge = [x0 - wide * PAD, z0 - deep * PAD, x0 + wide * (1 + PAD), z0 + deep * (1 + PAD)] as [number, number, number, number];
    const paint = paintFlat(renderer, [layer(tile.land, look.ground), { ...layer(tile.green, look.green), over: true }, layer(tile.water, LIGHT.water), layer(tile.islands, look.green), layer(tile.piers, look.ground), { geometry: roadGeometry(tile.roads.map((r) => row(r, 1)) as SceneData["roads"]), color: look.road, over: true }, { ...layer(tile.stadiums, "#5f8746"), over: true }], edge, full && !small ? 768 : 512);
    photo.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const own = { ...shared, uPhotoTile: { value: photo }, uTile: { value: new THREE.Vector4(edge[0], edge[1], edge[2] - edge[0], edge[3] - edge[1]) }, uPhoto: { value: 1 }, uTown: { value: look.photo ?? 1 } };
    const land = new THREE.ShaderMaterial({ defines, vertexShader: terrainVertex, fragmentShader: terrainFragment, uniforms: { ...own, uPaint: { value: paint.texture }, uRoadColor: { value: new THREE.Color(look.road) }, uHalf: { value: 1 } }, side: THREE.DoubleSide });
    const group = new THREE.Group(), materials: THREE.Material[] = [land], tile3: Here = { node, group, ground, shown: { value: 1 }, whole: false, cells: new Map(), solid: [], trees: null, dispose() {} };
    const floor = (cells: number[], into: THREE.Object3D) => { const m = new THREE.Mesh(groundGeometry(up, span, cells, full ? 6 : 25), land); m.renderOrder = 5; into.add(m); };
    const skins = new Map<string, THREE.ShaderMaterial>();
    const skin = (style: string, painted: boolean) => {
      const name = `${style} ${painted}`, l = lookOf(style), m = skins.get(name) ?? new THREE.ShaderMaterial({ defines: { ...defines, ...(painted && { PAINT: 1 }) }, vertexShader: buildingVertex, fragmentShader: buildingFragment, uniforms: { ...own, uTown: { value: l.photo ?? 1 }, uShow: tile3.shown, uWalls: colors(l.walls), uRoofs: colors(l.roofs) }, side: THREE.DoubleSide });
      if (!skins.has(name)) { skins.set(name, m); materials.push(m); }
      return m;
    };
    const stand = (g: THREE.BufferGeometry, style: string, painted: boolean, into: THREE.Object3D) => {
      if (!g.index!.count) return void g.dispose();
      letGo(compact(g));
      const m = new THREE.Mesh(g, skin(style, painted));
      m.renderOrder = 10;
      into.add(m);
      if (full) tile3.solid.push(g);
    };
    const job = (run: () => void) => jobs.push({ owner: tile3, run });

    if (full) {
      floor([0, 0, CELLS, CELLS], group);
      for (const t of tile.towns ?? []) {
        const known = (id: string | 0) => t.k[id] ?? 0, l = lookOf(t.style);
        for (let i = 0; i < t.b.length || (!i && t.s.length); i += 250) { const some = t.b.slice(i, i + 250); job(() => stand(buildingGeometry({ buildings: some.map((r) => row(r, 3).slice(1) as SceneData["buildings"][number]), stadiums: (i ? [] : t.s.map((r) => row(r, 1))) as SceneData["stadiums"] }, ground, known, l.glass, some.map((r) => r[0]), true), t.style, false, group)); }
        const sections = [...t.p, ...t.t];
        if (sections.length) job(() => stand(partGeometry(sections.map((r) => row(r, 10)), known, ground, l.glass), t.style, true, group));
      }
      const decks = tile.decks ?? [], every = [...decks, ...(tile.around ?? [])], posts = tile.posts ?? [];
      if (decks.length || posts.length) job(() => stand(decksOf(every.map(([w, , , ...line]) => [w, ...row(line, 0, 3)] as Deck), look.road, every.map((d) => d[1]), { ground, banks: every.flatMap((d, i) => (d[2] ? [i] : [])), posts: posts.map(([u, v, ...r]) => [east(u), north(v), ...r]) })(decks.map((_, i) => i)), tile.look, true, group));
      const list = new Int16Array(Uint8Array.from(atob(tile.trees ?? ""), (c) => c.charCodeAt(0)).buffer);
      if (list.length) job(() => {
        const count = list.length / 3, spots = new Float32Array(count * 4), feet = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const x = east(list[i * 3]) / 2, z = -north(list[i * 3 + 1]) / 2;
          spots.set([x, z, list[i * 3 + 2] / 10, treeVariation(list[i * 3], list[i * 3 + 1])], i * 4);
          feet.set([ground(x, z), (ground(x + 8, z) - ground(x - 8, z)) / 16, (ground(x, z + 8) - ground(x, z - 8)) / 16], i * 3);
        }
        const tree = new THREE.InstancedBufferAttribute(spots, 4), foot = new THREE.InstancedBufferAttribute(feet, 3), middle = new THREE.Vector3(x0 + wide / 2, ground(x0 + wide / 2, z0 + deep / 2) + 10, z0 + deep / 2);
        const [near, far] = crowns.map((shape) => {
          const g = new THREE.InstancedBufferGeometry();
          for (const name of ["position", "normal", "aLeaf"]) g.setAttribute(name, shape.attributes[name].clone());
          g.setAttribute("aTree", tree); g.setAttribute("aGround", foot);
          g.instanceCount = count;
          g.boundingSphere = new THREE.Sphere(middle, Math.hypot(wide, deep) / 2 + 40);
          const m = new THREE.Mesh(g, leaves);
          m.renderOrder = 11;
          return m;
        }), shadow = new THREE.Mesh(far.geometry, under);
        shadow.renderOrder = 6;
        group.add(near, far, shadow);
        tile3.trees = { near, far, shadow, middle };
      });
    } else {
      const step = CELLS / ACROSS;
      for (let cell = 0; cell < ACROSS * ACROSS; cell++) {
        const part = new THREE.Group(), i = (cell % ACROSS) * step, j = Math.floor(cell / ACROSS) * step, blocks = tile.blocks?.[cell];
        floor([i, j, i + step, j + step], part);
        if (blocks) job(() => { for (const [style, rows] of Object.entries(blocks)) stand(buildingGeometry({ buildings: rows.map((r) => row(r, 3).slice(1) as SceneData["buildings"][number]), stadiums: [] }, ground, () => 0, lookOf(style).glass, rows.map((r) => r[0])), style, false, part); });
        group.add(part);
        tile3.cells.set(cell, part);
      }
    }
    group.visible = false;
    scene.add(group);
    here.set(key, tile3);
    job(() => { tile3.whole = true; settle(); if (full) shadeSoon(); });
    const dispose = () => {
      here.delete(key);
      group.removeFromParent();
      for (let i = jobs.length; i--; ) if (jobs[i].owner === tile3) jobs.splice(i, 1);
      group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      for (const m of materials) m.dispose();
      photo.dispose();
      paint.dispose();
      settle();
    };
    wake();
    return { bytes: node.entry[2], dispose };
  };

  /** Shows each finished tile, and hides the part of the simpler one under it. */
  const settle = () => {
    for (const { node, group, whole, cells } of here.values()) {
      group.visible = whole;
      const below = [FULL, ...SIMPLE][SIMPLE.indexOf(node.zoom)];
      for (const [cell, part] of cells) part.visible = !here.get(keyOf(below, node.x * ACROSS + (cell % ACROSS), node.y * ACROSS + Math.floor(cell / ACROSS)))?.whole;
    }
    onStatus?.(status());
    wake();
  };
  const tiles = stream<{ tile: Tile; photo: THREE.Texture }>({
    budget: (small ? 220 : 700) * 1024 * 1024, requests: small ? 4 : 6, timeout: 20_000,
    async load(key, signal) {
      const [name, own] = nodes.get(key)!.entry, get = async () => { const r = await fetch(`${base}/${name}.json`, { signal }); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json() as Promise<Tile>; };
      const [tile, photo] = await Promise.all([get(), picture(`${base}/${own}.webp`)]);
      if (signal.aborted) { photo.dispose(); signal.throwIfAborted(); }
      return { tile, photo };
    },
    mount, change: () => { asked = ""; onStatus?.(status()); wake(); },
  });
  const status = (): WorldStatus => {
    const { pending, failed } = tiles.status();
    let full = 0, simple = 0;
    for (const t of here.values()) if (t.whole) { if (t.node.zoom === FULL) full++; else simple++; }
    return { full, simple, waiting: pending.length + new Set(jobs.map((j) => j.owner)).size, failed: failed.length };
  };

  // Shadows that buildings cast on each other: a sharp picture around the middle of the view, and a wide one past it.
  const maps = [{ reach: 1100, map: "uSunMap", from: "uSunView" }, { reach: 6300, map: "uWideMap", from: "uWideView" }].map((m) => {
    const size = Math.min(small ? 2048 : 4096, renderer.capabilities.maxTextureSize);
    return { ...m, at: new THREE.Vector3(Infinity, 0, 0), target: new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) }) };
  });
  const dark = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const shade = (all: boolean) => {
    for (const m of maps) {
      if (!all && Math.hypot(m.at.x - cam.x, m.at.z - cam.z) < m.reach * 0.25) continue;
      m.at.set(cam.x, groundAt(cam.x, cam.z), cam.z);
      const eye = new THREE.OrthographicCamera(-m.reach, m.reach, m.reach, -m.reach, 10, m.reach * 4), only = new THREE.Scene();
      eye.position.copy(light.uniforms.uSun.value).multiplyScalar(m.reach * 2).add(m.at);
      eye.lookAt(m.at);
      eye.updateMatrixWorld();
      for (const t of here.values()) if (t.whole) for (const g of t.solid) only.add(new THREE.Mesh(g, dark));
      renderer.setRenderTarget(m.target);
      renderer.clear();
      renderer.render(only, eye);
      renderer.setRenderTarget(null);
      shared[m.map].value = m.target.depthTexture;
      shared[m.from].value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    }
    shaded.value = 1;
  };
  let shadeAt = 0;
  const shadeSoon = () => { shadeAt = performance.now() + 300; };

  const groundAt = (x: number, z: number) => {
    const at: [number, number] = [lat0 - z / M, lon0 + x / across0];
    for (const zoom of [FULL, ...SIMPLE]) { const t = here.get(keyOf(zoom, ...tileOf(at, zoom))); if (t) return t.ground(x, z); }
    return 0;
  };
  const goal = { x: 0, z: 0, angle: (-start.facing * Math.PI) / 180, rise: start.rise, distance: start.distance }, cam = { ...goal }, look = new THREE.Vector3();
  let width = 1, height = 1, frame = 0, before = 0, asked = "", closed = false, high = 0;
  const level = (x: number, z: number) => [[0, 0], [250, 0], [-250, 0], [0, 250], [0, -250], [180, 180], [-180, 180], [180, -180], [-180, -180]].reduce((sum, [a, b]) => sum + groundAt(x + a, z + b), 0) / 9;
  const resize = () => {
    width = Math.max(1, el.clientWidth); height = Math.max(1, el.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < 640 && camera.aspect < 0.8 ? 54 : 38;
    camera.setViewOffset(width, height, 0, -height * 0.1, width, height);
    wake();
  };
  const draw = (now: number) => {
    frame = 0;
    if (closed) return;
    const dt = Math.max(0, Math.min(0.05, (now - before) / 1000 || 0)), follow = Math.min(1, dt * 9);
    before = now;
    let moving = 0;
    for (const k of ["angle", "rise", "distance", "x", "z"] as const) { const step = (goal[k] - cam[k]) * follow; cam[k] += step; moving += Math.abs(step) / (k === "angle" || k === "rise" ? 0.001 : cam.distance * 0.001); }
    // Shapes are built a little at a time, so the picture never stops.
    const since = performance.now();
    while (jobs.length && performance.now() - since < 7) { const j = jobs.shift()!; try { j.run(); } catch (e) { onError?.(e as Error); } }
    const ahead = 40 + level(cam.x, cam.z);
    high += (ahead - high) * (high ? follow : 1);
    look.set(cam.x, high, cam.z);
    const across = Math.cos(cam.rise) * cam.distance;
    camera.position.set(cam.x + Math.sin(cam.angle) * across, high + Math.sin(cam.rise) * cam.distance, cam.z + Math.cos(cam.angle) * across);
    camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 25);
    camera.near = Math.max(4, cam.distance / 60);
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.updateMatrixWorld();
    uFar.value = 1500 + cam.distance * 4.5;
    sky.position.copy(camera.position);
    plain.position.set(cam.x, 0, cam.z);
    time.value += dt;
    light.settle(Math.min(1, dt * 2.6), 0, () => shade(true));
    const spot = [camera.position.x, camera.position.z, cam.distance].map((v) => Math.round(v / 60)).join() + [cam.angle, cam.rise].map((v) => Math.round(v * 30)).join();
    if (spot !== asked) {
      asked = spot;
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      tiles.update(wanted(nodes.values(), { eye: camera.position, focus: look, frustum, far: uFar.value * 1.25, reach: small ? REACH_SMALL : REACH }), [...here.keys()]);
    }
    for (const { trees } of here.values()) if (trees) {
      const away = camera.position.distanceTo(trees.middle), close = away < (small ? 700 : 1300);
      trees.near.visible = close; trees.far.visible = !close && away < (small ? 3000 : 5200); trees.shadow.visible = away < (small ? 1500 : 3000);
    }
    if (shadeAt && now >= shadeAt) { shadeAt = 0; shade(true); } else if (shaded.value) shade(false);
    renderer.render(scene, camera);
    // The water moves, but a map at rest needs only a few pictures a second.
    if (moving > 0.01 || jobs.length || shadeAt) wake(); else rest = setTimeout(wake, 120);
  };
  let rest: ReturnType<typeof setTimeout> | undefined;
  const wake = () => { clearTimeout(rest); if (!closed && !frame && !document.hidden) frame = requestAnimationFrame(draw); };

  const fingers = new Map<number, [number, number]>();
  const zoomBy = (much: number) => { goal.distance = Math.min(30_000, Math.max(90, goal.distance * much)); wake(); };
  const on: [EventTarget, string, (e: never) => void][] = [
    [view, "pointerdown", (e: PointerEvent) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); view.setPointerCapture(e.pointerId); }],
    [view, "pointermove", (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const dx = e.clientX - was[0], dy = e.clientY - was[1], other = [...fingers].find(([id]) => id !== e.pointerId)?.[1], gap = (p: [number, number]) => (other ? Math.hypot(p[0] - other[0], p[1] - other[1]) : 1);
      if (other) zoomBy(gap(was) / Math.max(1, gap([e.clientX, e.clientY])));
      else if (e.buttons & 2 || e.ctrlKey || e.shiftKey) { goal.angle -= dx * 0.006; goal.rise = Math.min(1.45, Math.max(0.07, goal.rise + dy * 0.005)); }
      else {
        const per = (2 * goal.distance * Math.tan((camera.fov * Math.PI) / 360)) / height, side = -dx * per, along = (-dy * per) / Math.max(0.35, Math.sin(goal.rise));
        goal.x += Math.cos(goal.angle) * side + Math.sin(goal.angle) * along;
        goal.z += -Math.sin(goal.angle) * side + Math.cos(goal.angle) * along;
      }
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      wake();
    }],
    [view, "pointerup", (e: PointerEvent) => void fingers.delete(e.pointerId)], [view, "pointercancel", (e: PointerEvent) => void fingers.delete(e.pointerId)],
    [view, "wheel", (e: WheelEvent) => { e.preventDefault(); zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }],
    [view, "contextmenu", (e: Event) => e.preventDefault()], [document, "visibilitychange", () => wake()],
  ];
  for (const [who, name, run] of on) who.addEventListener(name, run as EventListener, { passive: false });
  const watch = new ResizeObserver(resize);
  watch.observe(el);
  resize();
  fetch(`${base}/root.json`, { signal: life.signal, cache: "no-cache" }).then(async (r) => {
    if (!r.ok) throw new Error(`The shared map could not be loaded (${r.status})`);
    for (const [key, entry] of Object.entries(((await r.json()) as { tiles: Record<string, Entry> }).tiles)) { const [zoom, x, y] = key.split("_").map(Number); learn(zoom, x, y, entry); }
    asked = "";
    wake();
  }).catch((e: Error) => { if (!closed) onError?.(e); });

  return {
    pose: () => ({ at: [lat0 - goal.z / M, lon0 + goal.x / across0], facing: (-goal.angle * 180) / Math.PI, rise: goal.rise, distance: goal.distance }),
    status,
    setTime: (t) => { light.set(t); wake(); },
    remove() {
      closed = true;
      life.abort();
      clearTimeout(rest);
      cancelAnimationFrame(frame);
      watch.disconnect();
      for (const [who, name, run] of on) who.removeEventListener(name, run as EventListener);
      tiles.dispose();
      for (const m of maps) { m.target.depthTexture?.dispose(); m.target.dispose(); }
      for (const g of [...crowns, sky.geometry, plain.geometry]) g.dispose();
      for (const m of [leaves, under, dark, sky.material, plain.material]) m.dispose();
      blank.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      view.remove();
    },
  };
}
