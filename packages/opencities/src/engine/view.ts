import { meaning } from "./gesture.ts";
import * as THREE from "three";
import { buildCity, type SceneData } from "./build.ts";
import { bringIn, cut, listed, turnOf, type Rows, type Spot } from "./squares.ts";
import { applyEdits, type Business, type Edits, type Facts, flatten, howKnown, type Place, type Sight } from "./data.ts";
import type { Time } from "./light.ts";
import { pick, shell, type Solid, solidsOf } from "./pick.ts";
import { drivesLeft } from "./traffic.ts";
import { STYLES } from "./styles.ts";
import type { explorer } from "./explore/index.ts";
import type { Kit } from "./explore/kit.ts";
import type { ShopFile } from "./explore/shops.ts";
import type { SmallMap } from "./explore/map.ts";

export type Picked = { type: "building"; id: string; known: number; facts: Facts; edit?: Edits["buildings"][string]; at: [lat: number, lon: number] } | { type: "business"; business: Business } | { type: "sight"; id: string; sight: Sight };
export type Options = {
  /** Such as "us/chicago". */
  place: string;
  /** Where the place folders are served. */
  base?: string;
  /** What screen readers call the map. */
  label?: string;
  onPick?: (picked: Picked | null) => void;
  onReady?: (city: CityView) => void;
  onError?: (error: Error) => void;
};
export type CityView = Awaited<ReturnType<typeof start>>;
const NEAREST = 90;
/** How far people see at least in a park, where the mountains are the point. */
const CLEAR = 11_000;
/** How far the haze sits, so the city stays clear however far out the view is. */
const hazeAt = (distance: number) => 1500 + distance * 4.5;

/** Puts a 3D place inside an element that has a height. Returns a function that removes it. */
export function mountCity(target: string | HTMLElement, options: Options) {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) throw new Error(`No element matches ${target}`);
  let stop = () => {}, gone = false;
  start(el, options, () => gone).then((view) => {
    if (gone) return view.remove();
    stop = view.remove;
    options.onReady?.(view);
  }, (e: Error) => { if (!gone) options.onError?.(e); });
  return () => { gone = true; stop(); };
}

/** Where the camera starts: the place's own opening view. */
const homeOf = (place: Place) => {
  const [x, y] = place.view?.at ? flatten(place.center)(place.view.at) : [0, 0];
  return { angle: (-(place.view?.facing ?? 0) * Math.PI) / 180, rise: place.view?.rise ?? 0.34, distance: place.view?.distance ?? Math.min(2400, place.reach * 0.55), x: x / 2, z: -y / 2 };
};
/** How wide the camera sees up and down, in degrees. Tall screens get more. */
const fovFor = (width: number, height: number) => (width < 640 && width / height < 0.8 ? 54 : 38);
/** Where the camera is over the ground, for choosing which squares come first. */
const eyeOf = (at: ReturnType<typeof homeOf>, width: number, height: number) => ({ x: at.x + Math.sin(at.angle) * Math.cos(at.rise) * at.distance, z: at.z + Math.cos(at.angle) * Math.cos(at.rise) * at.distance, angle: at.angle, half: Math.atan((Math.tan((fovFor(width, height) * Math.PI) / 360) * width) / height) });

async function start(el: HTMLElement, { place: id, base = "https://opencities.dev/places", label, onPick }: Options, gone: () => boolean) {
  const folder = `${base}/${id}`;
  const get = async <T>(name: string, fallback?: T): Promise<T> => {
    const r = await fetch(`${folder}/${name}`);
    if (!r.ok) { if (fallback !== undefined) return fallback; throw new Error(`${id} could not be loaded (${r.status}).`); }
    return r.json() as Promise<T>;
  };
  const editsHere = get<Edits>("edits.json", { buildings: {}, businesses: [] });
  // Whoever closes the map early never waits for this.
  editsHere.catch(() => {});
  const place = await get<Place>("place.json"), sightsHere = place.kind === "park" ? get<{ sights: Record<string, Sight> }>("sights.json", { sights: {} }).catch(() => ({ sights: {} })) : { sights: {} }, within = `squares/${place.squares?.made}`, tiles = STYLES[place.style]?.tiles;
  const facts: Record<string, Facts> = {};
  let factsAsked: Promise<unknown> | null = null, factsHere = false;
  /** What the map says about each building. Nothing on the screen needs it, so it comes after the first view. */
  const factsLoaded = () => (factsAsked ??= get<Record<string, Facts>>("facts.json", {}).then((f) => { Object.assign(facts, f); }, () => {}).then(() => { factsHere = true; }));
  // The files of the first view are asked for along with the streets and the ground, not after them.
  const early = new Map<string, Promise<Rows>>();
  if (place.squares) for (const { key } of place.squares.spots.filter((s) => turnOf(s, eyeOf(homeOf(place), Math.max(1, el.clientWidth), Math.max(1, el.clientHeight))) < 0)) { const file = get<Rows>(`${within}/${key}.json`); file.catch(() => {}); early.set(key, file); }
  let whole: Promise<ReturnType<typeof cut>> | null = null;
  /** The whole map in one file, which every place has, cut up here. It is for sites that serve a place without squares, and for a square that can't be loaded. */
  const fromWhole = () => (whole ??= Promise.all([get<SceneData>("scene.json"), editsHere, factsLoaded()]).then(([scene, edits]) => cut(applyEdits(scene, edits, place.center), tiles, (b) => howKnown(b, facts, edits))));
  let spots = place.squares?.spots;
  const data = await (spots ? get<SceneData>(`${within}/base.json`) : Promise.reject()).catch(async () => { const all = await fromWhole(); spots = all.spots; early.clear(); return all.base; }), edits = await editsHere;
  if (gone()) throw new Error("Closed before it opened.");
  const parkSights: Record<string, Sight> = (await sightsHere).sights;
  /** Lets the page answer before the next piece of work. */
  const breath = () => new Promise<void>((r) => setTimeout(r, 0));
  await breath();
  if (gone()) throw new Error("Closed before it opened.");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const box = document.createElement("div");
  box.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none";
  const view = document.createElement("canvas");
  view.tabIndex = 0;
  view.setAttribute("role", "application");
  view.setAttribute("aria-label", label ?? `3D map of ${place.name}. Arrow keys move, Shift with arrows turns and tilts, plus and minus zoom.`);
  view.style.cssText = "display:block;width:100%;height:100%;cursor:grab;touch-action:none;opacity:0;transition:opacity .7s;outline-offset:-3px";
  const credit = document.createElement("div");
  // The map licenses require this credit wherever the city is shown.
  credit.style.cssText = "position:absolute;right:0;bottom:0;padding:3px 8px;background:rgba(10,10,10,.6);color:#fff;font:500 11px/1.5 system-ui,sans-serif;border-top-left-radius:6px";
  for (const [i, [text, url]] of [["OpenCities", "https://opencities.dev"], ...place.sources.filter((s) => !/public domain/i.test(s.license)).map((s) => [`© ${s.name}`, s.url])].entries()) {
    const a = document.createElement("a");
    Object.assign(a, { textContent: text, href: url, target: "_blank", rel: "noopener" });
    a.style.cssText = "color:inherit;text-decoration:none";
    if (i) credit.append(" | ");
    credit.append(a);
  }
  box.append(view, credit);
  el.append(box);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, stencil: true, powerPreference: "high-performance" });
  } catch {
    box.remove();
    throw new Error("This browser can't show 3D. Try turning on hardware acceleration.");
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  THREE.ColorManagement.enabled = false;
  await breath();
  const city = await buildCity(data, STYLES[place.style] ?? STYLES.city, { base: folder, photos: place.photos, left: drivesLeft(place.id), first: Boolean(place.squares) }, breath);
  const flat = flatten(place.center), here: Rows[] = [], solidIn = (rows: Rows, all = false) => solidsOf({ ...data, ...listed(rows) }, city.ground, all);
  const known: Solid[] = [];
  let counted = 0, every: Solid[] | null = null;
  /** What can be tapped so far. Worked out when someone taps. */
  const solids = () => { while (counted < here.length) known.push(...solidIn(here[counted++])); return known; };
  /** Everything people can bump into, once the whole map is here. */
  const walls = () => (every ??= here.flatMap((r) => solidIn(r, true)));
  const camera = new THREE.PerspectiveCamera(38, 1, 4, 60_000), look = new THREE.Vector3();
  const up = place.view?.lookUp ?? 40, park = place.kind === "park";
  const home = homeOf(place);
  const goal = { ...home }, cam = { ...home };

  // The chosen building, and tags for businesses.
  const glow = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: "#f5c044", transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }));
  const edge = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#f5c044", transparent: true, depthWrite: false }));
  let chosenAt = 0;
  edge.renderOrder = 23;
  edge.visible = false;
  city.scene.add(edge);
  glow.renderOrder = 22;
  glow.visible = false;
  city.scene.add(glow);
  type Tag = { node: HTMLElement; at: THREE.Vector3; /** A peak or a waterfall, named from this many meters away unless a hill is in front. */ from?: number; fame?: number; /** The page behind it. */ sight?: string };
  const tags: Tag[] = [], tagAt = (text: string, at: THREE.Vector3, color: string, tap?: () => void) => {
    const node = document.createElement(tap ? "button" : "span");
    node.textContent = text;
    node.style.cssText = `position:absolute;left:0;top:0;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:0;border-radius:8px;padding:5px 10px;background:${color};color:#102638;font:600 14px/1.3 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.3);${tap ? "cursor:pointer" : "pointer-events:none"}`;
    if (tap) node.addEventListener("click", tap);
    box.append(node);
    const tag = { node, at };
    tags.push(tag);
    return tag;
  };
  // Peaks and waterfalls people know, with the falls first because they are smaller.
  const wild = "rgba(10,10,10,.55)", pages = new Map(Object.entries(parkSights).map(([key, s]) => [`${s.kind} ${s.name}`, key]));
  for (const [name, , fame, ...path] of data.falls ?? []) if (fame > 1) sight("fall", name, path[0] / 2, -path[1] / 2, 6500, fame + 3);
  for (const [name, x, y, , known] of data.peaks ?? []) if (known) sight("peak", name, x / 2, -y / 2, 3000 + known * 1500, known);
  function sight(kind: Sight["kind"], name: string, x: number, z: number, from: number, fame: number) {
    const page = pages.get(`${kind} ${name}`), tag: Tag = tagAt(name, new THREE.Vector3(x, city.ground(x, z) + 12, z), wild, page ? () => select(page, true) : undefined);
    Object.assign(tag.node.style, { color: "#fff", fontWeight: "500", fontSize: "13px", padding: "3px 8px", pointerEvents: "none" });
    // Taps reach it through the map, so dragging or zooming over a name still moves the map. It stays a button for keyboards and screen readers.
    tag.sight = page;
    tag.from = from;
    tag.fame = fame;
  }
  /** Whether the ground leaves a spot in view. */
  const inView = (at: THREE.Vector3) => {
    const eye = camera.position, long = eye.distanceTo(at), n = Math.min(60, Math.ceil(long / 80));
    // The rock right around a peak or a fall doesn't count.
    for (let i = 1; i < n && long * (1 - i / n) > 160; i++) { const t = i / n, x = eye.x + (at.x - eye.x) * t, z = eye.z + (at.z - eye.z) * t; if (city.ground(x, z) > eye.y + (at.y - eye.y) * t + 8) return false; }
    return true;
  };
  /** The named sight under a tap or the mouse, with some room around it for fingers. */
  const nameUnder = (e: PointerEvent, room: number) => tags.find((t) => { if (!t.sight || t.node.style.visibility === "hidden") return false; const r = t.node.getBoundingClientRect(); return e.clientX > r.left - room && e.clientX < r.right + room && e.clientY > r.top - room && e.clientY < r.bottom + room; })?.sight;
  /** The side to look from: open country far below, and not much of a turn. A cliff shows its face there, and a fall its whole drop. */
  const facing = (x: number, z: number, distance: number) => {
    const at = new THREE.Vector3(x, city.ground(x, z) + 12, z), eye = new THREE.Vector3();
    let best = goal.angle, score = Infinity;
    for (let i = -8; i < 8; i++) {
      const angle = goal.angle + (i * Math.PI) / 8;
      let low = 0, hidden = 0;
      for (let k = 1; k <= 8; k++) { const d = (distance * k) / 8, up = city.ground(x + Math.sin(angle) * d, z + Math.cos(angle) * d); low += up / 8; eye.set(0, at.y + d * 0.2, 0); if (up > eye.y) hidden++; }
      const s = low + hidden * 400 + Math.abs(i) * 5;
      if (s < score) [best, score] = [angle, s];
    }
    return best;
  };
  let lit: Tag | null = null;
  /** Shows a sight's name as chosen, or none. */
  const light = (t: Tag | null) => {
    if (lit) Object.assign(lit.node.style, { background: wild, color: "#fff" });
    lit = t;
    if (lit) Object.assign(lit.node.style, { background: "#ffffff", color: "#102638" });
  };
  let chosen: Tag | null = null, wanted: string | null = null;
  const select = (b: string | null, fly = false) => {
    wanted = b;
    const named = b ? tags.find((t) => t.sight === b) ?? null : null;
    light(named);
    // Its facts, or its square, are still on the way.
    if (b && !named && !factsHere) return void factsLoaded().then(() => { if (wanted === b && !gone()) select(b, fly); });
    if (b && !named && coming.busy() && !solids().some((s) => s.id === b)) return void coming.whole.then(() => { if (wanted === b && !gone()) select(b, fly); });
    if (chosen) { chosen.node.remove(); tags.splice(tags.indexOf(chosen), 1); chosen = null; }
    const mine = b ? solids().filter((s) => s.id === b) : [];
    glow.visible = mine.length > 0;
    edge.visible = glow.visible;
    glow.geometry.dispose();
    edge.geometry.dispose();
    if (b && mine.length) {
      glow.geometry = shell(mine);
      edge.geometry = new THREE.EdgesGeometry(glow.geometry, 30);
      chosenAt = performance.now();
      const all = mine.reduce((o, s) => o.union(s.box), new THREE.Box3()), c = all.getCenter(new THREE.Vector3()), name = edits.buildings[b]?.name ?? facts[b]?.name;
      if (name) chosen = tagAt(name, new THREE.Vector3(c.x, all.max.y + 6, c.z), "#ffffff");
      if (fly) Object.assign(goal, { x: c.x, z: c.z, distance: Math.min(goal.distance, Math.max(150, all.getSize(new THREE.Vector3()).length() * 2)) });
      const lat = place.center[0] - c.z / 111320, lon = place.center[1] + c.x / (111320 * Math.cos((place.center[0] * Math.PI) / 180));
      onPick?.({ type: "building", id: b, known: howKnown(b, facts, edits), facts: facts[b] ?? {}, edit: edits.buildings[b], at: [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6] });
    } else if (b && named) {
      const s = parkSights[b], distance = s.kind === "peak" ? 2500 : Math.min(2600, Math.max(900, (s.height ?? 0) * 3.2));
      const { x, y, z } = named.at, angle = facing(x, z, distance), drop = s.height ? s.height * 0.35 : 220;
      // Some summits stand far back from the edge, so the view settles on the face below.
      let back = 0;
      for (let d = 40; d <= 900 && !back; d += 40) if (city.ground(x + Math.sin(angle) * d, z + Math.cos(angle) * d) < y - drop) back = d;
      if (fly) Object.assign(goal, { x: x + Math.sin(angle) * back, z: z + Math.cos(angle) * back, distance, angle, rise: s.kind === "peak" ? 0.08 : 0.16 });
      onPick?.({ type: "sight", id: b, sight: s });
    } else onPick?.(null);
    wake();
  };
  const nameBusinesses = () => { for (const b of edits.businesses) {
    const [x, y] = flat(b.at), host = b.building ? solids().filter((s) => s.id === b.building) : [], ground = city.ground(x / 2, -y / 2);
    tagAt(b.name, new THREE.Vector3(x / 2, host.length ? Math.min(ground + 14, Math.max(...host.map((s) => s.high)) + 3) : ground + 6, -y / 2), "#ffffff", () => onPick?.({ type: "business", business: b }));
  } };

  const limit = () => {
    goal.rise = Math.min(1.45, Math.max(0.07, goal.rise));
    goal.distance = Math.min(place.reach * 1.9, Math.max(NEAREST, goal.distance));
    // The map is a square, so its corners can be visited too.
    goal.x = Math.min(place.reach, Math.max(-place.reach, goal.x));
    goal.z = Math.min(place.reach, Math.max(-place.reach, goal.z));
  };
  let width = 1, height = 1, frame = 0, before = 0, visible = true;
  const resize = () => {
    width = Math.max(1, box.clientWidth);
    height = Math.max(1, box.clientHeight);
    const ratio = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = person ? (camera.aspect < 0.8 ? 68 : 55) : fovFor(width, height);
    if (person) camera.clearViewOffset(); else camera.setViewOffset(width, height, 0, -height * 0.1, width, height);
    city.scale.value = (height * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  /** The ground's height around a spot, averaged so the view glides over hills instead of bouncing. */
  const level = (x: number, z: number, wide = 1) => [[0, 0], [250, 0], [-250, 0], [0, 250], [0, -250], [180, 180], [-180, 180], [180, -180], [-180, -180]].reduce((sum, [a, b]) => sum + city.ground(x + a * wide, z + b * wide), 0) / 9;
  const aim = () => {
    // Between mountains, someone who comes close looks at the spot itself, not at the peaks above it or the slope behind.
    const near = park ? Math.min(1, cam.distance / home.distance) : 1;
    look.set(cam.x, up * near + level(cam.x, cam.z, near), cam.z);
    const across = Math.cos(cam.rise) * cam.distance;
    camera.position.set(cam.x + Math.sin(cam.angle) * across, look.y + Math.sin(cam.rise) * cam.distance, cam.z + Math.cos(cam.angle) * across);
    // Never inside a hill.
    camera.position.y = Math.max(camera.position.y, city.ground(camera.position.x, camera.position.z) + 25);
    camera.near = Math.max(4, cam.distance / 60);
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.updateMatrixWorld();
  };
  const placeTags = () => {
    let named = 0;
    const v = new THREE.Vector3(), used: [number, number, number][] = [];
    for (const t of [...tags].sort((a, b) => Number(b === chosen || b === lit) - Number(a === chosen || a === lit) || (b.fame ?? 99) - (a.fame ?? 99))) {
      v.copy(t.at).project(camera);
      const x = (v.x * 0.5 + 0.5) * width, y = (-v.y * 0.5 + 0.5) * height, w = t.node.offsetWidth;
      const show = v.z < 1 && x > 0 && x < width && y > 30 && y < height && (t === chosen || t === lit || (t.from ? camera.position.distanceTo(t.at) < t.from : cam.distance < 1400)) && !used.some(([a, b, c]) => Math.abs(a - x) < (c + w) / 2 + 6 && Math.abs(b - y) < 34) && (!t.from || t === lit || (named < (width < 640 ? 4 : 8) && inView(t.at)));
      t.node.style.visibility = show ? "visible" : "hidden";
      if (!show) continue;
      if (t.from) named++;
      used.push([x, y, w]);
      t.node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
  };
  let person: Awaited<ReturnType<typeof explorer>> | null = null, shops: Promise<ShopFile | null> | null = null;
  // Landmarks with a detailed version show it when the view comes close. Places without any never load this.
  let close: ReturnType<typeof import("./near.ts").nearby> | null = null;
  const sights: import("./near.ts").Spot[] = [];
  let looking = false;
  const closeUp = (rows: Rows) => {
    for (const [index, m] of rows.m ?? []) {
      if (!m.near || !m.name) continue;
      const box = new THREE.Box3(), sum = [0, 0, 0];
      for (let i = 0; i < m.corners.length; i += 3) { for (const j of [0, 1, 2]) sum[j] += m.corners[i + j]; box.expandByPoint(new THREE.Vector3(sum[0] / 10, sum[1] / 10, -sum[2] / 10)); }
      sights.push({ index, name: m.name, at: new THREE.Vector3(m.near[0] / 10, m.foot / 10, -m.near[1] / 10), box });
    }
    if (!sights.length || !opened || looking) return;
    looking = true;
    // The city comes first.
    import("./near.ts").then(({ nearby }) => { if (!gone()) { close = nearby(sights, `${folder}/near`, city.closeUp, wake); wake(); } }, () => {});
  };
  const draw = (now: number) => {
    const dt = Math.max(0, Math.min(0.05, (now - before) / 1000 || 0)), follow = still ? 1 : Math.min(1, dt * 9);
    before = now;
    for (const k of ["angle", "rise", "distance", "x", "z"] as const) cam[k] += (goal[k] - cam[k]) * follow;
    if (person) { look.copy(person.step(dt, camera)); city.far.value = park ? CLEAR : 3200; city.follow(camera.position, look, 60); }
    else { aim(); city.far.value = Math.max(hazeAt(cam.distance), park ? CLEAR : 0); city.follow(camera.position, look, cam.distance); }
    city.settle(still ? 1 : Math.min(1, dt * 2.6));
    city.update(still ? 0 : dt);
    // The highlight fades to an outline, so the building's own colors show.
    glow.material.opacity = still ? 0 : 0.42 * Math.max(0, Math.min(1, 2.2 - (now - chosenAt) / 900));
    edge.material.opacity = still ? 0.6 : Math.max(0.3, Math.min(1, 3 - (now - chosenAt) / 1200));
    close?.step(renderer, camera);
    renderer.render(city.scene, camera);
    placeTags();
    if ((!still || person) && visible) frame = requestAnimationFrame(draw);
  };
  /** Nothing is drawn until the first view is whole. */
  let opened = false;
  const wake = () => { if (!opened) return; cancelAnimationFrame(frame); before = performance.now(); frame = requestAnimationFrame(draw); };
  const nudge = () => { limit(); if (still) wake(); };

  const fingers = new Map<number, [number, number]>();
  let walked = 0, doing: "tilt" | "pinch" | null = null, began: [number, number][] = [];
  const two = () => { const [a, b] = [...fingers.values()]; return { gap: Math.hypot(a[0] - b[0], a[1] - b[1]), lean: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  /** Slides the map with the pointer, so the ground stays under it. */
  const slide = (dx: number, dy: number) => {
    const per = (2 * goal.distance * Math.tan((camera.fov * Math.PI) / 360)) / height, across = -dx * per, along = (-dy * per) / Math.max(0.35, Math.sin(goal.rise));
    goal.x += Math.cos(goal.angle) * across + Math.sin(goal.angle) * along;
    goal.z += -Math.sin(goal.angle) * across + Math.cos(goal.angle) * along;
  };
  const turnBy = (dx: number, dy: number) => { goal.angle -= dx * 0.006; goal.rise += dy * 0.005; };
  /** A finger that stays down after a tilt doesn't drag the map. */
  const lift = (e: PointerEvent) => { fingers.delete(e.pointerId); began = [...fingers.values()]; if (!fingers.size || doing !== "tilt") doing = null; };
  const on = {
    pointerdown: (e: PointerEvent) => { if (!fingers.size) walked = 0; else walked = 99; fingers.set(e.pointerId, [e.clientX, e.clientY]); began = [...fingers.values()]; doing = null; view.setPointerCapture(e.pointerId); view.style.cursor = "grabbing"; },
    pointermove: (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was) { if (e.pointerType === "mouse") view.style.cursor = nameUnder(e, 2) ? "pointer" : "grab"; return; }
      const dx = e.clientX - was[0], dy = e.clientY - was[1];
      walked += Math.abs(dx) + Math.abs(dy);
      if (fingers.size === 2) {
        const a = two();
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        // Once it is clear what the fingers are doing, they keep doing it until they lift.
        const now = [...fingers.values()];
        doing ??= meaning(began, now);
        // Up looks toward the horizon, and down looks from above.
        if (doing === "tilt") goal.rise += (dy / 2) * 0.007;
        if (doing === "pinch") {
          const b = two(), twist = b.lean - a.lean, r = view.getBoundingClientRect(), was = goal.distance;
          goal.angle += Math.atan2(Math.sin(twist), Math.cos(twist));
          slide(dx / 2, dy / 2);
          // Zooms toward the fingers. The view is centered a little below the middle of the map.
          const to = Math.min(place.reach * 1.9, Math.max(NEAREST, was * (a.gap / Math.max(1, b.gap)))), k = 1 - to / was;
          slide((r.left + r.width / 2 - (now[0][0] + now[1][0]) / 2) * k, (r.top + r.height * 0.6 - (now[0][1] + now[1][1]) / 2) * k);
          goal.distance = to;
        }
      } else if (fingers.size === 1 && doing !== "tilt") {
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (e.buttons & 2 || e.metaKey || e.shiftKey || e.ctrlKey) turnBy(dx, dy);
        else slide(dx, dy);
      }
      nudge();
    },
    pointerup: (e: PointerEvent) => {
      lift(e);
      view.style.cursor = "grab";
      // A drag never counts as a tap.
      if (walked > 8 || fingers.size || e.button) return;
      const name = nameUnder(e, e.pointerType === "mouse" ? 2 : 9);
      if (name) return select(name, true);
      const r = view.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      select(pick(ray.ray, solids())?.id ?? null, true);
    },
    pointercancel: (e: PointerEvent) => lift(e),
    contextmenu: (e: Event) => e.preventDefault(),
    keydown: (e: KeyboardEvent) => {
      const does: Record<string, () => void> = {
        ArrowLeft: () => (e.shiftKey ? turnBy(-25, 0) : slide(60, 0)), ArrowRight: () => (e.shiftKey ? turnBy(25, 0) : slide(-60, 0)),
        ArrowUp: () => (e.shiftKey ? turnBy(0, 16) : slide(0, 60)), ArrowDown: () => (e.shiftKey ? turnBy(0, -16) : slide(0, -60)),
        "+": () => (goal.distance /= 1.2), "=": () => (goal.distance /= 1.2), "-": () => (goal.distance *= 1.2),
      };
      if (!does[e.key] || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      does[e.key]();
      nudge();
    },
  };
  for (const [name, f] of Object.entries(on)) view.addEventListener(name, f as EventListener);
  view.addEventListener("wheel", (e) => { e.preventDefault(); goal.distance *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035)); nudge(); }, { passive: false });
  const sizes = new ResizeObserver(() => { resize(); wake(); });
  sizes.observe(box);
  const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); else cancelAnimationFrame(frame); });
  watch.observe(box);
  resize();
  let shown = false, shadedAt = 0;
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const load = async (key: string) => {
    const first = early.get(key);
    early.delete(key);
    if (!whole) for (const wait of [0, 1000, 3000]) {
      await pause(wait);
      try { return await (wait || !first ? get<Rows>(`${within}/${key}.json`) : first); } catch { /* Tried again, and then taken from the whole map. */ }
    }
    const rows = (await fromWhole()).rows.get(key);
    if (!rows) throw new Error(`${key} is missing.`);
    return rows;
  };
  const steps = (spot: Spot, rows: Rows) => [...city.square(spot, rows, shown && !still), () => {
    here.push(rows);
    closeUp(rows);
    if (!shown) return;
    if (performance.now() - shadedAt > 2500) { city.shade(); shadedAt = performance.now(); }
    wake();
  }];
  await breath();
  const coming = bringIn({ spots: spots!, load, steps, first: city.first(), eye: () => eyeOf(goal, width, height), gone });
  await coming.opening;
  shown = true;
  shadedAt = performance.now();
  void coming.whole.then(() => { if (gone()) return; city.shade(); nameBusinesses(); wake(); });
  if (gone()) { coming.stop(); sizes.disconnect(); watch.disconnect(); city.dispose(); renderer.dispose(); box.remove(); throw new Error("Closed before it opened."); }
  view.addEventListener("webglcontextrestored", () => { city.restore(renderer, wake); wake(); });
  await city.load(renderer, wake, breath);
  await breath();
  opened = true;
  closeUp({ b: [], p: [], t: [] });
  void factsLoaded();
  wake();
  view.style.opacity = "1";

  return {
    place, facts, edits, sights: parkSights,
    /** Settles when every part of the map is here, not only what is in view. */
    async complete() { await coming.whole; },
    zoom(by: number) { goal.distance *= by; nudge(); },
    turn() { goal.angle += Math.PI / 4; nudge(); },
    tilt() { goal.rise = goal.rise > 0.9 ? home.rise : goal.rise > 0.5 ? 1.3 : 0.7; nudge(); },
    reset() { Object.assign(goal, home, { angle: home.angle + Math.round((goal.angle - home.angle) / (2 * Math.PI)) * 2 * Math.PI }); nudge(); },
    /** Moves the view to a latitude and longitude, from this many meters away. */
    goTo(at: [lat: number, lon: number], distance = 800) { const [x, y] = flat(at); Object.assign(goal, { x: x / 2, z: -y / 2, distance }); nudge(); },
    /** Highlights a building, or a peak or waterfall with a page, by its map id and moves to it. */
    select: (building: string | null) => select(building, true),
    /** Tints every building by how much is known about it. */
    needsHelp(show: boolean) { city.setHelp(show); wake(); },
    /** Moves the sun, or brings out the moon and the city's lights. Places open in the afternoon. */
    time(t: Time) { city.setTime(t); wake(); },
    weather(w: "rain" | "snow" | null) { city.setWeather(w); wake(); },
    /** Puts a person in the city, on the street nearest to a spot, to the place's own starting spot, or to the middle of the view if someone has moved it. Facing is a compass direction in degrees. */
    async explore(folder: string, avatar: string, at?: [lat: number, lon: number], facing = 0, kit: Kit = {}) {
      const [{ explorer }] = await Promise.all([import("./explore/index.ts"), coming.whole]), own = !at && place.walk && Math.hypot(goal.x - home.x, goal.z - home.z) < 1 ? place.walk : null, start = at ?? own?.at, spot = start && flat(start), way = own?.facing ?? facing;
      select(null);
      const next = await explorer({ city, renderer, solids: walls(), decks: data.decks ?? [], green: data.green, roads: data.roads, reach: place.reach, left: drivesLeft(place.id), shops: (shops ??= get<ShopFile | null>("street.json", null).catch(() => null)), spot: (a) => { const [x, y] = flat(a); return [x / 2, -y / 2]; } }, folder, avatar, spot ? { x: spot[0] / 2, z: -spot[1] / 2, facing: (-way * Math.PI) / 180, exact: Boolean(own), rise: own?.rise } : { x: goal.x, z: goal.z, facing: goal.angle }, kit);
      // The map was closed while the person loaded.
      if (gone()) { next.leave(); return null; }
      person?.leave();
      person = next;
      city.close(true);
      resize(); wake();
      return person;
    },
    /** Draws a small map of the same city on a canvas while someone walks. A click on it takes them there. */
    async map(canvas: HTMLCanvasElement, onGo?: () => void): Promise<SmallMap | null> {
      const { smallMap } = await import("./explore/map.ts"), who = person;
      if (!who || gone()) return null;
      return smallMap(canvas, data, walls(), (b) => ({ name: edits.buildings[b]?.name ?? facts[b]?.name, known: Boolean(facts[b]?.wikidata) }), place.reach, {
        at: who.at, facing: who.facing,
        go(x, z) {
          who.go(x, z);
          // A short fade, so the new street doesn't jump into view.
          if (!still) view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
          onGo?.();
        },
      });
    },
    /** Goes back to the map, above where the person was. */
    leave() {
      if (!person) return;
      Object.assign(goal, { x: person.at.x, z: person.at.z });
      person.leave(); person = null;
      city.close(false);
      resize(); wake();
    },
    remove() {
      coming.stop();
      person?.leave();
      cancelAnimationFrame(frame);
      sizes.disconnect();
      watch.disconnect();
      glow.geometry.dispose();
      edge.geometry.dispose();
      close?.dispose();
      city.dispose();
      renderer.dispose();
      box.remove();
    },
  };
}
