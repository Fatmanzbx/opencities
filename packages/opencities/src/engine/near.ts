import * as THREE from "three";
import { aside } from "./aside.ts";
import type { Part } from "./parts.ts";
import { nearFragment, nearVertex } from "./near-shaders.ts";

/** What the city offers a detailed landmark: its light, and a way to put the plain shape away while the detailed one shows. */
export type Host = { scene: THREE.Scene; small: boolean; skin: { defines: Record<string, number>; uniforms: Record<string, THREE.IUniform> }; swap: (index: number, detailed: boolean) => void; /** Shows a building's sections in place of its simple version, and returns how to put that back. */ sections: (index: number, parts: Part[], known: number) => () => void };
export type Spot = { index: number; name: string; /** Its own spot in the scene. */ at: THREE.Vector3; box: THREE.Box3; /** A building made of sections, which are drawn like the rest of the city. */ sections?: { get: (signal: AbortSignal) => Promise<Part[]>; triangles: number; known: number } };
/** What detail takes on the graphics chip. */
export type Cost = { triangles: number; bytes: number };
type Head = { corners: number; faces: number; low: number[]; step: number; palette: string; drawn: number; picture: number; /** Where each picture is on the sheet. */ spots?: number[][] };
type Shown = { spot: Spot; cost: Cost; away: () => void; own?: Own };
type Own = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; shadow: THREE.WebGLRenderTarget; sun: THREE.Vector3 };

/** Meters from a landmark where its detail starts to load, and where it is let go. */
const NEAR = 560, GONE = 1000;

/** How much detail may be open at once, on a phone and on a computer. The nearest buildings get it first. */
export const ROOM = { small: { triangles: 140_000, bytes: 45e6 }, large: { triangles: 650_000, bytes: 250e6 } };
/** What a landmark takes before its file has said so. */
const GUESS = { small: { triangles: 45_000, bytes: 15e6 }, large: { triangles: 120_000, bytes: 50e6 } };
/** Which of the open ones make room for the next, farthest first. Null when it has to wait, because closer ones fill the room. */
export function makeRoom<T extends { cost: Cost; far: number }>(open: T[], next: { cost: Cost; far: number }, most: Cost): T[] | null {
  const left = [...open].sort((a, b) => a.far - b.far), out: T[] = [], sum = (k: keyof Cost) => left.reduce((n, o) => n + o.cost[k], next.cost[k]);
  while (left.length && (sum("triangles") > most.triangles || sum("bytes") > most.bytes)) {
    // One that is about as close stays, so two never keep taking each other's place.
    if (left[left.length - 1].far <= next.far + 60) return null;
    out.push(left.pop()!);
  }
  return out;
}

/** The files are stored compressed, so they are as small on any host. */
const unpack = (r: Response) => new Response(r.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();

/** Reads a landmark's file: numbers are stored as changes from the one before, one byte plane at a time, which compresses well. */
export function readNear(file: ArrayBuffer) {
  const size = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as Head, all = new Uint8Array(file);
  const n = head.corners, m = head.faces * 3;
  if (4 + size + m * 3 + n * 15 + head.drawn * 4 + head.picture !== all.length) throw new Error("This landmark's file is cut short.");
  let at = 4 + size;
  const plane = (length: number) => all.subarray(at, (at += length));
  const triple = (length: number) => { const [a, b, c] = [plane(length), plane(length), plane(length)]; return (i: number) => a[i] | (b[i] << 8) | (c[i] << 16); };
  const index = new Uint32Array(m), back = triple(m);
  for (let i = 0, top = 0; i < m; i++) { const v = top - back(i); index[i] = v; if (v === top) top++; }
  // East, up and south from its lowest corner, then the kind of surface.
  const place = new Uint16Array(n * 4), normal = new Int8Array(n * 4), color = new Uint8Array(n * 4), picture = new Uint16Array(n * 2);
  for (const j of [0, 1, 2]) { const change = triple(n); for (let i = 0, v = 0; i < n; i++) { const z = change(i); v += (z >>> 1) ^ -(z & 1); place[i * 4 + j] = v; } }
  for (const j of [0, 1, 2]) { const p = plane(n); for (let i = 0; i < n; i++) normal[i * 4 + j] = ((p[i] << 24) >> 24) * 4; }
  const kind = plane(n), paint = plane(n), open = plane(n), colors = Array.from({ length: head.palette.length / 6 }, (_, i) => parseInt(head.palette.slice(i * 6, i * 6 + 6), 16)), spots = plane(head.drawn * 4);
  for (let i = 0, d = 0; i < n; i++) {
    const c = colors[paint[i]];
    color.set([c >> 16, (c >> 8) & 255, c & 255, open[i] * 8], i * 4);
    place[i * 4 + 3] = kind[i];
    if ((kind[i] & 15) >= 10) { picture[i * 2] = spots[d] | (spots[d + 1] << 8); picture[i * 2 + 1] = spots[d + 2] | (spots[d + 3] << 8); d += 4; }
  }
  return { head, index, place, normal, color, picture, image: head.picture ? all.slice(at) : null };
}

/** Swaps a landmark's plain shape for its detailed one while the view is close, one download at a time. `spots` may grow as more of the map arrives. */
export function nearby(spots: Spot[], folder: string, host: Host, wake: () => void) {
  const shown = new Map<number, Shown>(), failed = new Set<number>(), eye = new THREE.Vector3(), device = host.small ? "small" : "large", costs = new Map<number, Cost>(), view = new THREE.Frustum();
  let loading: { spot: Spot; stop: AbortController } | null = null, gone = false;
  const away = (s: Spot) => s.box.distanceToPoint(eye);
  // A long building fills more of the screen, so its detail shows from farther away.
  const reach = (s: Spot) => NEAR + Math.max(...s.box.getSize(new THREE.Vector3()).toArray()) * 0.25;
  /** What is on the screen comes first, then what is closest. */
  const order = (s: Spot) => away(s) + (view.intersectsBox(s.box) ? 0 : 2000);

  const drop = (s: Shown) => {
    s.away();
    shown.delete(s.spot.index);
  };

  const costOf = (s: Spot): Cost => costs.get(s.index) ?? (s.sections ? { triangles: s.sections.triangles, bytes: s.sections.triangles * 130 } : GUESS[device]);
  /** Closes farther ones until this one fits. */
  const fits = (spot: Spot) => {
    const out = makeRoom([...shown.values()].map((s) => ({ s, cost: s.cost, far: away(s.spot) })), { cost: costOf(spot), far: away(spot) }, ROOM[device]);
    out?.forEach(({ s }) => drop(s));
    return Boolean(out);
  };

  const load = async (spot: Spot) => {
    const stop = new AbortController();
    loading = { spot, stop };
    try {
      if (spot.sections) {
        const parts = await spot.sections.get(stop.signal);
        if (gone || stop.signal.aborted || !fits(spot)) return;
        shown.set(spot.index, { spot, cost: costOf(spot), away: host.sections(spot.index, parts, spot.sections.known) });
        wake();
        return;
      }
      const r = await fetch(`${folder}/${spot.name}${host.small ? "-small" : ""}.bin`, { signal: stop.signal });
      if (!r.ok) throw new Error(`${spot.name}: ${r.status}`);
      const { head, index, place, normal, color, picture, image } = readNear(await unpack(r)), g = new THREE.BufferGeometry(), blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
      let sheet: THREE.Texture = blank;
      blank.needsUpdate = true;
      if (image) {
        sheet = new THREE.Texture(await createImageBitmap(new Blob([image], { type: "image/webp" })));
        Object.assign(sheet, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, needsUpdate: true });
      }
      const side = host.small ? 1024 : 2048, drawn = sheet.image as { width: number; height: number };
      // Corners, pictures with their smaller copies, and the landmark's own shadow.
      costs.set(spot.index, { triangles: head.faces, bytes: index.byteLength + place.byteLength + normal.byteLength + color.byteLength + picture.byteLength + drawn.width * drawn.height * 5.4 + side * side * 5 });
      if (gone || stop.signal.aborted || !fits(spot)) { sheet.dispose(); blank.dispose(); return; }
      g.setIndex(new THREE.BufferAttribute(index, 1));
      const packed = new THREE.InterleavedBuffer(place, 4);
      g.setAttribute("position", new THREE.InterleavedBufferAttribute(packed, 3, 0));
      g.setAttribute("aKind", new THREE.InterleavedBufferAttribute(packed, 1, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
      g.setAttribute("aColor", new THREE.BufferAttribute(color, 4, true));
      g.setAttribute("aPicture", new THREE.BufferAttribute(picture, 2, true));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(32768, 32768, 32768), 57000);
      const shadow = new THREE.WebGLRenderTarget(side, side, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(side, side, THREE.UnsignedIntType) });
      const material = new THREE.ShaderMaterial({ defines: host.skin.defines, vertexShader: nearVertex, fragmentShader: nearFragment, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...host.skin.uniforms, uSheet: { value: sheet }, uSpots: { value: Array.from({ length: 16 }, (_, i) => new THREE.Vector4(...(head.spots?.[i] ?? [0, 0, 1, 1]))) }, uOwnMap: { value: shadow.depthTexture }, uOwnView: { value: new THREE.Matrix4() }, uOwnCell: { value: 1 }, uFoot: { value: spot.at.y } } });
      const mesh = new THREE.Mesh(g, material);
      mesh.position.set(spot.at.x + head.low[0], spot.at.y + head.low[1], spot.at.z + head.low[2]);
      mesh.scale.setScalar(head.step);
      mesh.renderOrder = 10;
      mesh.updateMatrixWorld();
      host.scene.add(mesh);
      shown.set(spot.index, { spot, cost: costOf(spot), own: { mesh, shadow, sun: new THREE.Vector3() }, away() { host.swap(spot.index, false); host.scene.remove(mesh); for (const o of [g, material, sheet, blank, shadow]) o.dispose(); } });
      host.swap(spot.index, true);
      wake();
    } catch {
      // The plain shape stays.
      if (!stop.signal.aborted) failed.add(spot.index);
    } finally { if (loading?.stop === stop) loading = null; }
  };

  /** A sharp shadow of the landmark on itself. It is drawn again only when the sun moves. */
  const cast = (renderer: THREE.WebGLRenderer, spot: Spot, s: Own, sun: THREE.Vector3) => {
    const ball = spot.box.getBoundingSphere(new THREE.Sphere()), r = ball.radius * 1.03, camera = new THREE.OrthographicCamera(-r, r, r, -r, 1, r * 2 + 2), only = new THREE.Scene(), plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    camera.position.copy(ball.center).addScaledVector(sun, r + 1);
    camera.lookAt(ball.center);
    camera.updateMatrixWorld();
    const m = new THREE.Mesh(s.mesh.geometry, plain);
    m.position.copy(s.mesh.position); m.scale.copy(s.mesh.scale); m.frustumCulled = false;
    only.add(m);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(s.shadow);
    renderer.clear();
    aside(renderer, () => renderer.render(only, camera));
    renderer.setRenderTarget(before);
    plain.dispose();
    s.mesh.material.uniforms.uOwnView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    s.mesh.material.uniforms.uOwnCell.value = (2 * r) / s.shadow.width;
    s.sun.copy(sun);
  };

  return {
    /** Looks at what is close, before each picture is drawn. */
    step(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
      eye.copy(camera.position);
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const s of [...shown.values()]) if (away(s.spot) > GONE) drop(s);
      if (loading && away(loading.spot) > GONE) { loading.stop.abort(); loading = null; }
      if (!loading) {
        // The first one that fits. A light one may fit where a heavy one has to wait.
        for (const next of spots.filter((s) => !shown.has(s.index) && !failed.has(s.index) && away(s) < reach(s)).sort((a, b) => order(a) - order(b))) if (fits(next)) { void load(next); break; }
      }
      const sun = host.skin.uniforms.uSun.value as THREE.Vector3;
      for (const { spot, own } of shown.values()) if (own && !own.sun.equals(sun)) cast(renderer, spot, own, sun);
    },
    dispose() { gone = true; loading?.stop.abort(); for (const s of [...shown.values()]) drop(s); },
  };
}
