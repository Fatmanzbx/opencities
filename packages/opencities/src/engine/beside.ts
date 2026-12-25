import * as THREE from "three";
import { buildCity, type SceneData } from "./build.ts";
import { type Edits, flatten, type Place } from "./data.ts";
import { type Area, inside, within } from "./area-window.ts";
import { bringIn, type Rows } from "./squares.ts";
import { STYLES } from "./styles.ts";
import { drivesLeft } from "./traffic.ts";

/** A map right next to this one. */
export type Neighbor = Area & { name: string };
type City = Awaited<ReturnType<typeof buildCity>>;
type Eye = { x: number; z: number; angle: number; half: number };

/** Which city a spot belongs to, and usually which map draws it: the real border first, and then the map that reaches furthest past it. The first one gets what nobody covers. */
export function ownerOf(areas: Area[], at: [lat: number, lon: number]) {
  let best = 0, score = -Infinity, home = false;
  areas.forEach((a, i) => {
    const deep = inside(a, at);
    if (deep < 0) return;
    const far = a.border && !a.link ? within(a.border, at) : -1, own = far >= 0;
    if ((own && !home) || (own === home && (own ? far : deep) > score)) { best = i; score = own ? far : deep; home = own; }
  });
  return best;
}

/** Which map draws a spot. A joining road draws its own preferred stretch, as it does for whoever crosses it, so nobody travels above or below the road they see. */
export function drawerOf(areas: Area[], at: [lat: number, lon: number]) {
  const link = areas.findIndex((a) => a.link && a.preferred && inside(a, at) >= 0 && within([a.preferred], at) >= 0);
  return link >= 0 ? link : ownerOf(areas, at);
}

const MOST = 3;
const UNCUT = /* glsl */ `
  uniform sampler2D uCutMap; uniform vec4 uCutBox, uCutMine; uniform mat4 uCutView; uniform vec3 uCutEye; uniform vec2 uCutSize; uniform float uCutOn;
  void cutOut() {
    if (uCutOn < 0.5) return;
    vec4 far = uCutView * vec4(gl_FragCoord.xy / uCutSize * 2.0 - 1.0, gl_FragCoord.z * 2.0 - 1.0, 1.0);
    vec2 at = (uCutEye.xz + far.xz / far.w - uCutBox.xy) / uCutBox.zw;
    vec3 who = at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0 ? vec3(0.0) : texture2D(uCutMap, at).rgb;
    // The first city goes on a few meters under the next one, so no gap shows between them.
    if (uCutMine.a > 0.5 ? max(who.r, max(who.g, who.b)) > 0.85 : dot(who, uCutMine.rgb) <= 0.5) discard;
  }
`;

/** Draws the cities next to this one in the same picture, so a map has no end where another one begins. Each spot is drawn by one city only. */
export function besides({ place, low, renderer, base, get, rest, gone, eye, wake, credit }: {
  place: Place & { beside: Neighbor[] };
  /** How high the lowest ground is above the sea. */
  low: number;
  renderer: THREE.WebGLRenderer;
  base: string;
  get: <T>(url: string, fallback?: T) => Promise<T>;
  rest: () => Promise<void>;
  gone: () => boolean;
  eye: () => Eye;
  wake: () => void;
  credit: (sources: Place["sources"]) => void;
}) {
  const near = place.beside.slice(0, MOST), areas: Area[] = [{ id: place.id, center: place.center, reach: place.reach, border: place.border, link: place.link, preferred: place.preferred }, ...near];
  const wide = 111320 * Math.cos((place.center[0] * Math.PI) / 180), flat = flatten(place.center);
  const latLon = (x: number, z: number): [number, number] => [place.center[0] - z / 111320, place.center[1] + x / wide];
  const boxes = near.map((a) => { const [x, y] = flat(a.center); return { x: x / 2, z: -y / 2, reach: a.reach }; });
  const x0 = Math.min(...boxes.map((b) => b.x - b.reach)), z0 = Math.min(...boxes.map((b) => b.z - b.reach)), x1 = Math.max(...boxes.map((b) => b.x + b.reach)), z1 = Math.max(...boxes.map((b) => b.z + b.reach));
  // A road needs a finer mask than a border, with a spot every 40 meters or so.
  const SIDE = areas.some((a) => a.preferred) ? Math.min(512, Math.max(224, Math.ceil(Math.max(x1 - x0, z1 - z0) / 40))) : 224;
  const owned = near.map(() => new THREE.Box3());
  const shared = {
    uCutMap: { value: null as THREE.Texture | null }, uCutBox: { value: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0) },
    uCutView: { value: new THREE.Matrix4() }, uCutEye: { value: new THREE.Vector3() }, uCutSize: { value: new THREE.Vector2(1, 1) }, uCutOn: { value: 0 },
  };
  type Open = { city: City; x: number; z: number; y: number; stop: () => void };
  const open: (Open | null)[] = near.map(() => null), asked = near.map(() => 0), tries = near.map(() => 0), mine = { value: new THREE.Vector4(0, 0, 0, 1) }, theirs = near.map((_, i) => ({ value: new THREE.Vector4(Number(i === 0), Number(i === 1), Number(i === 2), 0) }));
  const seen = new WeakSet<THREE.Material>();
  /** Every surface learns to leave out what another city draws. */
  const teach = (scene: THREE.Scene, own: typeof mine) => scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const material of [m].flat()) {
      if (seen.has(material)) continue;
      seen.add(material);
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared, { uCutMine: own });
        shader.fragmentShader = shader.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, `${UNCUT}\nvoid main() { cutOut();`);
      };
      material.customProgramCacheKey = () => "cut";
      material.needsUpdate = true;
    }
  });
  let closed = false, ready = false, help = false, time: Parameters<City["setTime"]>[0] | null = null, weather: Parameters<City["setWeather"]>[0] = null;
  const over = () => closed || gone();

  /** Works out who draws what, a few rows at a time. */
  const map = (async () => {
    const data = new Uint8Array(SIDE * SIDE * 4);
    let since = performance.now();
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const x = x0 + ((i + 0.5) / SIDE) * (x1 - x0), z = z0 + ((j + 0.5) / SIDE) * (z1 - z0), who = drawerOf(areas, latLon(x, z));
        if (who) { data[(j * SIDE + i) * 4 + who - 1] = 255; owned[who - 1].expandByPoint(new THREE.Vector3(x, 0, z)); }
      }
      if (performance.now() - since > 6) { await rest(); if (over()) return; since = performance.now(); }
    }
    const t = new THREE.DataTexture(data, SIDE, SIDE);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    shared.uCutMap.value = t;
    for (const b of owned) if (!b.isEmpty()) b.max.y = 150;
    ready = true;
    wake();
  });

  const load = async (i: number) => {
    const area = near[i], folder = `${base}/${area.id}`, { x, z } = boxes[i], quit = () => over() || open[i] !== null;
    const theirPlace = await get<Place>(`${folder}/place.json`), plan = theirPlace.squares;
    if (!plan) throw new Error(`${area.id} has no squares.`);
    const files = `${folder}/squares/${plan.made}`, data = await get<SceneData>(`${files}/base.json`);
    await rest();
    if (quit()) return;
    const from = (a: [number, number]): [number, number] => { const [e, n] = flatten(theirPlace.center)(a); return [e / 2, n / 2]; }, { near: close, mid } = theirPlace.photoSpots ?? {};
    const looked = [close, mid, theirPlace.view?.at, theirPlace.walk?.at].flatMap((a) => (a ? [from(a)] : [])).map(([e, n]): [number, number] => [e, -n]);
    const city = await buildCity(data, STYLES[theirPlace.style] ?? STYLES.city, { base: folder, photos: theirPlace.photos, spots: { ...(close && { near: from(close) }), ...(mid && { mid: from(mid) }) }, ...(theirPlace.photoSpots && looked.length && { focus: looked }), left: drivesLeft(theirPlace.id), first: true, stream: plan.stream === true }, rest);
    if (quit()) return city.dispose();
    let shown = false;
    const coming = bringIn({
      spots: plan.spots, first: city.first(), gone: over,
      load: async (key) => { for (let n = 0; ; n++) try { return await get<Rows>(`${files}/${key}.json`); } catch (e) { if (n > 1 || over()) throw e; await new Promise((r) => setTimeout(r, 1500)); } },
      steps: (spot, rows) => plan.stream ? [() => { city.mountSquare(spot, rows, shown); if (shown) wake(); }] : [...city.square(spot, rows, shown), () => { if (shown) wake(); }],
      eye: () => { const e = eye(); return { ...e, x: e.x - x, z: e.z - z }; },
    });
    await coming.opening;
    if (quit()) { coming.stop(); return city.dispose(); }
    city.setHelp(help); if (time) city.setTime(time); city.setWeather(weather);
    for (let n = 0; n < 3; n++) city.settle(1);
    await city.load(renderer, wake, rest);
    if (quit()) { coming.stop(); return city.dispose(); }
    shown = true;
    teach(city.scene, theirs[i]);
    // The programs are ready before the first picture that needs them.
    await renderer.compileAsync(city.scene, new THREE.PerspectiveCamera()).catch(() => {});
    if (quit()) { coming.stop(); return city.dispose(); }
    open[i] = { city, x, z, y: (data.hills?.low ?? 0) - low, stop: coming.stop };
    credit(theirPlace.sources);
    void coming.whole.then(() => { if (!over() && open[i]?.city === city) { city.shade(); wake(); } });
    wake();
  };
  /** Opens the map of a neighbor, once. After a failure it waits before it tries again. */
  const want = (i: number) => {
    if (over() || asked[i] || open[i] || performance.now() < tries[i]) return;
    asked[i] = 1;
    load(i).catch(() => { tries[i] = performance.now() + 10_000; }).finally(() => { asked[i] = 0; });
  };
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), shifted = new THREE.PerspectiveCamera(), turned = new THREE.Matrix4();
  const each = (f: (o: Open) => void) => { for (const o of open) if (o) f(o); };
  const drop = () => { open.forEach((o, i) => { if (!o) return; o.stop(); o.city.dispose(); open[i] = null; }); };

  return {
    start: map,
    near,
    /** The neighbor a spot belongs to, or null where it is this city's own. */
    owner(x: number, z: number) { const who = ownerOf(areas, latLon(x, z)); return who ? near[who - 1] : null; },
    /** How far a spot is inside what the neighbors cover, or null where this map ends. */
    covers: (x: number, z: number) => boxes.some((b) => Math.max(Math.abs(x - b.x), Math.abs(z - b.z)) <= b.reach),
    /** The nearest spot on a neighbor's map. */
    clamp(x: number, z: number): [number, number][] { return boxes.map((b) => [Math.max(b.x - b.reach, Math.min(b.x + b.reach, x)), Math.max(b.z - b.reach, Math.min(b.z + b.reach, z))]); },
    /** The ground of whichever city is there. */
    ground(x: number, z: number) {
      const who = drawerOf(areas, latLon(x, z)), o = who ? open[who - 1] : null;
      return o ? o.city.ground(x - o.x, z - o.z) + o.y : null;
    },
    /** Loads the neighbors that are in view and close enough to see. */
    look(camera: THREE.PerspectiveCamera, at: THREE.Vector3, far: number) {
      if (!ready) return;
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      owned.forEach((b, i) => { if (!open[i] && !b.isEmpty() && b.distanceToPoint(at) < far && frustum.intersectsBox(b)) want(i); });
    },
    /** Whether every neighbor in view is there. */
    settled: () => ready && !asked.some(Boolean),
    teach: (scene: THREE.Scene) => teach(scene, mine),
    step(settle: number, dt: number) { each(({ city }) => { city.settle(settle); city.update(dt); }); },
    /** Draws this city and the ones next to it. */
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, look: THREE.Vector3, distance: number, far: number, scale: number) {
      teach(scene, mine);
      if (!open.some(Boolean)) return renderer.render(scene, camera);
      turned.extractRotation(camera.matrixWorld);
      shared.uCutView.value.multiplyMatrices(turned, camera.projectionMatrixInverse);
      shared.uCutEye.value.copy(camera.position);
      renderer.getDrawingBufferSize(shared.uCutSize.value);
      // A neighbor that is still on its way leaves its part to this city.
      mine.value.set(0, 0, 0, 1);
      shared.uCutOn.value = 1;
      cutFor(open.map(Boolean));
      renderer.render(scene, camera);
      renderer.autoClear = false;
      open.forEach((o) => {
        if (!o) return;
        teach(o.city.scene, theirs[open.indexOf(o)]);
        o.city.far.value = far; o.city.scale.value = scale;
        shifted.copy(camera, false);
        shifted.position.set(camera.position.x - o.x, camera.position.y - o.y, camera.position.z - o.z);
        shifted.updateMatrixWorld();
        o.city.follow(shifted.position, new THREE.Vector3(look.x - o.x, look.y - o.y, look.z - o.z), distance);
        renderer.clearStencil();
        renderer.render(o.city.scene, shifted);
      });
      renderer.autoClear = true;
      shared.uCutOn.value = 0;
    },
    setHelp(on: boolean) { help = on; each(({ city }) => city.setHelp(on)); },
    setTime(t: Parameters<City["setTime"]>[0]) { time = t; each(({ city }) => city.setTime(t)); },
    setWeather(w: Parameters<City["setWeather"]>[0]) { weather = w; each(({ city }) => city.setWeather(w)); },
    restore() { each(({ city }) => city.restore(renderer, wake)); },
    /** Lets the neighbors go, such as while this map rests under another one. */
    drop,
    dispose() { closed = true; drop(); shared.uCutMap.value?.dispose(); },
  };

  /** Leaves out only the neighbors that are here. */
  function cutFor(here: boolean[]) {
    const t = shared.uCutMap.value as THREE.DataTexture, key = here.map(Number).join("");
    if (t.userData.key === key) return;
    t.userData.key = key;
    const d = t.image.data as Uint8Array, all = (t.userData.all ??= d.slice()) as Uint8Array;
    for (let i = 0; i < d.length; i++) d[i] = here[i % 4] ? all[i] : 0;
    t.needsUpdate = true;
  }
}
