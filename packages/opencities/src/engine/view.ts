import { meaning } from "./gesture.ts";
import { carVertex } from "./shaders.ts";
import { vehicleFrame, type VehiclePose } from "./vehicle.ts";
import * as THREE from "three";
import { buildCity, type SceneData } from "./build.ts";
import { sceneryPlan } from "./scenery-plan.ts";
import { demandFor, prepareDemand } from "./demand.ts";
import { stream, type Mounted } from "./tiles.ts";
import { zeroOf } from "./sea.mjs";
import { unpack } from "./pack.ts";
import { bringIn, cut, listed, turnOf, type Rows, type Spot, type Squares } from "./squares.ts";
import type { Part } from "./parts.ts";
import { applyEdits, type Business, type Edits, type Facts, flatten, howKnown, type Landmark, type Place, type Sight } from "./data.ts";
import type { Time } from "./light.ts";
import { apart, blocksOf, holds, pick, shell, type Solid, solidsOf } from "./pick.ts";
import { type Car, drivesLeft } from "./traffic.ts";
import { STYLES } from "./styles.ts";
import { streetDemand, streetKeys, streetReady, STREET_MARGIN } from "./explore/street-stream.ts";
import type { explorer, Passing, StreetLoading } from "./explore/index.ts";
import type { PaintName, Way } from "./explore/kit.ts";
import type { ShopFile } from "./explore/shops.ts";
import type { SmallMap } from "./explore/map.ts";
import type { wear } from "./explore/vr.ts";
import { highestOf } from "./hills.ts";
import { besides, type Neighbor } from "./beside.ts";

/** Someone who roams, as others see them: a spot on Earth in degrees, meters above the sea, and which way they face. */
export type Presence = { lat: number; lon: number; y: number; turn: number; /** Off the ground. */ air: boolean; /** Held up, instead of falling. */ hover: boolean; way: Way; coat: PaintName };
/** How near someone roaming must come for a stop of the tour to count, in meters: from a building's walls, or from the spot itself in a park. */
const THERE = { building: 150, peak: 900, fall: 400, camp: 400, icefall: 700 };

export type Picked = { type: "building"; id: string; known: number; facts: Facts; edit?: Edits["buildings"][string]; at: [lat: number, lon: number] } | { type: "business"; business: Business } | { type: "sight"; id: string; sight: Sight };
export type CameraPose = {
  at: [lat: number, lon: number];
  /** Degrees clockwise from north. */
  facing: number;
  /** Angle above the ground, in radians. */
  rise: number;
  distance: number;
  /** Elevation to look at in meters. If omitted the view follows the ground. */
  height?: number;
};
export type Options = {
  /** Such as "us/chicago". */
  place: string;
  /** Where the place folders are served. */
  base?: string;
  /** Open the original scene in one piece. When omitted, use squares where available. */
  streamBuildings?: boolean;
  /** Require streamed squares and never download the complete scene as a fallback. */
  requireSquares?: boolean;
  /** Open at a particular geographic camera pose. */
  camera?: CameraPose;
  /** What screen readers call the map. */
  label?: string;
  /** `tapped` is true when someone clicked it on the map, and false when a search, a link or the page chose it. */
  onPick?: (picked: Picked | null, how: { tapped: boolean }) => void;
  /** Someone clicked a stop of the tour, on the map or while roaming. Giving true keeps its page closed. */
  onStop?: (stop: Landmark) => boolean;
  onReady?: (city: CityView) => void;
  onError?: (error: Error) => void;
  /** The middle of the view moved into the city next door, or back, which is null. */
  onEdge?: (to: Neighbor | null) => void;
  /** Whether the requested building detail needs a retry. */
  onTileError?: (failed: boolean) => void;
};
export type CityView = Awaited<ReturnType<typeof start>>;
type Pose = { angle: number; rise: number; distance: number; at: [lat: number, lon: number] };
export type Gaze = { cam: Pose; goal: Pose; lift: number };
const NEAREST = 90;
/** How far people see at least in a park, where the mountains are the point. */
const CLEAR = 11_000;
/** How far the haze sits, so the city stays clear however far out the view is. */
const hazeAt = (distance: number) => 1500 + distance * 4.5;

/** Puts a 3D place inside an element that has a height. Returns a function that removes it. */
export function mountCity(target: string | HTMLElement, options: Options) {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) throw new Error(`No element matches ${target}`);
  let stop = () => {};
  const life = new AbortController();
  start(el, options, life).then((view) => {
    if (life.signal.aborted) return view.remove();
    stop = view.remove;
    options.onReady?.(view);
  }, (e: Error) => { if (!life.signal.aborted) options.onError?.(e); });
  return () => { life.abort(); stop(); };
}

/** Where the camera starts: the place's own opening view. */
const homeOf = (place: Place) => {
  const [x, y] = place.view?.at ? flatten(place.center)(place.view.at) : [0, 0];
  return { angle: (-(place.view?.facing ?? 0) * Math.PI) / 180, rise: place.view?.rise ?? 0.34, distance: place.view?.distance ?? Math.min(2400, place.reach * 0.55), x: x / 2, z: -y / 2 };
};
const viewOf = (place: Place, pose: CameraPose) => {
  const [lat, lon] = pose.at, center = place.center[1];
  const turn = ((lon - center + 180) % 360 + 360) % 360 - 180;
  const [x, y] = flatten(place.center)([lat, center + turn]);
  return { angle: -pose.facing * Math.PI / 180, rise: pose.rise, distance: pose.distance, x: x / 2, z: -y / 2 };
};
/** How wide the camera sees up and down, in degrees. Tall screens get more. */
const fovFor = (width: number, height: number) => (width < 640 && width / height < 0.8 ? 54 : 38);
/** Where the camera is over the ground, for choosing which squares come first. */
const eyeOf = (at: ReturnType<typeof homeOf>, width: number, height: number) => ({ x: at.x + Math.sin(at.angle) * Math.cos(at.rise) * at.distance, z: at.z + Math.cos(at.angle) * Math.cos(at.rise) * at.distance, angle: at.angle, half: Math.atan((Math.tan((fovFor(width, height) * Math.PI) / 360) * width) / height) });

const integrityOf = /^sha256-[A-Za-z0-9+/]{43}=$/;
const validPlan = (plan: Squares) => /^[a-zA-Z0-9_-]+$/.test(plan.made) && Array.isArray(plan.spots)
  && [plan.sceneIntegrity, plan.baseIntegrity].every((hash) => hash === undefined || integrityOf.test(hash))
  && plan.spots.every((s) => s && /^\d+_-?\d+_-?\d+$/.test(s.key) && Array.isArray(s.box) && s.box.length === 4
    && s.box.every(Number.isFinite) && s.box[0] <= s.box[2] && s.box[1] <= s.box[3] && Number.isFinite(s.high) && s.high >= 0
    && (s.integrity === undefined || integrityOf.test(s.integrity))
    && (s.bytes === undefined || Number.isSafeInteger(s.bytes) && s.bytes > 0))
  && new Set(plan.spots.map((s) => s.key)).size === plan.spots.length;

const rings = (row: unknown, from: number): row is unknown[] => Array.isArray(row) && row.length >= from + 6 && (row.length - from) % 2 === 0 && row.slice(from).every(Number.isFinite);
const id = (value: unknown) => value === 0 || typeof value === "string";
const part = (row: unknown) => rings(row, 10) && row.slice(0, 6).every(Number.isFinite)
  && typeof row[6] === "string" && typeof row[7] === "string" && Number.isFinite(row[8]) && id(row[9]);

function readSquare(rows: Rows) {
  if (!rows || !Array.isArray(rows.b) || !Array.isArray(rows.p) || !Array.isArray(rows.t)
    || !rows.b.every((r) => rings(r, 3) && Number.isSafeInteger(r[0]) && id(r[1]) && Number.isFinite(r[2]))
    || !rows.p.every(part) || !rows.t.every(part)
    || (rows.x !== undefined && (!Array.isArray(rows.x) || !rows.x.every((x) => Array.isArray(x) && Number.isFinite(x[0]) && /^[wr]\d+$/.test(x[1]) && Number.isFinite(x[2]))))
    || (rows.m !== undefined && (!Array.isArray(rows.m) || !rows.m.every((entry) => {
      if (!Array.isArray(entry) || !Number.isSafeInteger(entry[0])) return false;
      const m = entry[1];
      return m && Number.isFinite(m.foot) && Array.isArray(m.corners) && m.corners.length % 3 === 0
        && Array.isArray(m.faces) && (m.near === undefined || (Array.isArray(m.near) && m.near.length === 2 && m.near.every(Number.isFinite)));
    })))) throw new Error("This map square is invalid.");
  return rows;
}

/** A landing must see the squares committed or rolled back, rather than an intermediate state. */
export function landingChecks(resolve: () => void) {
  let assembling = false;
  const check = () => { if (!assembling) resolve(); };
  return {
    get assembling() { return assembling; },
    check,
    async during<T>(assemble: () => Promise<T>, resume: () => void) {
      assembling = true;
      try {
        return await assemble();
      } finally {
        assembling = false;
        try { resume(); } finally { check(); }
      }
    },
  };
}

async function start(el: HTMLElement, { place: id, base = "https://opencities.dev/places", label, onPick, onStop, onTileError, streamBuildings, requireSquares, camera: initialPose, onEdge }: Options, life: AbortController) {
  const gone = () => life.signal.aborted;
  const folder = `${base}/${id}`;
  const get = async <T>(name: string, fallback?: T, request?: RequestInit): Promise<T> => {
    const r = await fetch(`${folder}/${name}`, { signal: life.signal, ...request });
    if (!r.ok) { if (fallback !== undefined) return fallback; throw new Error(`${id} could not be loaded (${r.status}).`); }
    return r.json() as Promise<T>;
  };
  /** What contributors wrote, with every shape. Only cutting the whole map needs the shapes, and the squares already hold them. */
  const allEdits = () => get<Edits>("edits.json", { buildings: {}, businesses: [] });
  const editsHere = get<Edits | null>("edits-light.json", null).then((e) => e ?? allEdits());
  const canonical = (integrity?: string) => requireSquares
    ? Promise.reject(new Error("This viewer requires streamed squares."))
    : get<SceneData>("scene.json", undefined, { integrity });
  const prefetched = streamBuildings === false && !requireSquares ? canonical() : null;
  // Whoever closes the map early never waits for these.
  void editsHere.catch(() => {});
  void prefetched?.catch(() => {});
  const place = await get<Place>("place.json", undefined, { cache: "no-cache" }), tiles = STYLES[place.style]?.tiles;
  const sightsHere = place.kind === "park" ? get<{ sights: Record<string, Sight> }>("sights.json", { sights: {} }).catch(() => ({ sights: {} })) : { sights: {} };
  const available = streamBuildings === false ? undefined : place.squares;
  const plan = available?.stream && !validPlan(available) ? undefined : available, within = `squares/${plan?.made}`;
  if (requireSquares && !plan?.stream) throw new Error(`${id} does not have a streamed map.`);
  const facts: Record<string, Facts> = {};
  let factsAsked: Promise<void> | null = null, factsHere = false;
  /** What the map says about each building. Nothing on the screen needs it, so it comes after the first view. */
  const factsLoaded = () => (factsAsked ??= get<Record<string, Facts>>("facts.json", {}).then((f) => { Object.assign(facts, f); }, () => {}).then(() => { factsHere = true; }));
  // The files of the first view are asked for along with the streets and the ground, not after them.
  const early = new Map<string, Promise<Rows>>();
  if (plan && !plan.stream) for (const { key } of plan.spots.filter((s) => turnOf(s, eyeOf(initialPose ? viewOf(place, initialPose) : homeOf(place), Math.max(1, el.clientWidth), Math.max(1, el.clientHeight))) < 0)) { const file = get<Rows>(`${within}/${key}.json`); file.catch(() => {}); early.set(key, file); }
  let local: Promise<ReturnType<typeof cut>> | null = null;
  /** The whole map in one file, cut here when squares are unavailable. */
  const fromWhole = async (streaming = false) => {
    const [scene, edits] = await Promise.all([prefetched ?? canonical(streaming ? plan?.sceneIntegrity : undefined), allEdits(), factsLoaded()]);
    life.signal.throwIfAborted();
    return cut(applyEdits(scene, edits, place.center), place.center, tiles, (b) => howKnown(b, facts, edits), streaming);
  };
  const localSquares = () => (local ??= fromWhole());
  let spare: ReturnType<typeof fromWhole> | null = null;
  /** The same squares as the streamed ones, cut from the whole map. A failed download can be tried again. */
  const spareSquares = () => (spare ??= fromWhole(true).catch((error) => { spare = null; throw error; }));
  let spots = plan?.spots, streaming = plan?.stream === true;
  const useLocal = async () => {
    life.signal.throwIfAborted();
    const all = await localSquares();
    spots = all.spots;
    streaming = false;
    early.clear();
    return all.base;
  };
  const data = plan ? await get<SceneData>(`${within}/${plan.packed ? "base-packed" : "base"}.json`, undefined, plan.stream ? { integrity: plan.baseIntegrity } : undefined).then(unpack).then((data) => {
    if (plan.stream && (!data || data.reach !== place.reach || !["buildings", "stadiums", "roads", "green", "water", "land", "piers", "islands"].every((k) => Array.isArray(data[k as keyof SceneData])))) throw new Error("This map's base is invalid.");
    return data;
  }).catch((error) => {
    if (requireSquares) throw error;
    return useLocal();
  }) : await useLocal(), edits = await editsHere;
  life.signal.throwIfAborted();
  const parkSights: Record<string, Sight> = (await sightsHere).sights;
  /** Lets the page answer before the next piece of work. */
  const breath = () => new Promise<void>((r) => setTimeout(r, 0));
  await breath();
  life.signal.throwIfAborted();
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
  if (requireSquares) credit.style.pointerEvents = "auto";
  const cited = new Set<string>();
  const cite = (text: string, url: string) => {
    if (cited.has(text)) return;
    const a = document.createElement("a");
    a.textContent = text;
    // The link comes from a contributor's file, so only a web address can be opened.
    if (/^https?:\/\//i.test(url)) Object.assign(a, { href: url, target: "_blank", rel: "noopener" });
    a.style.cssText = "color:inherit;text-decoration:none";
    if (cited.size) credit.append(" | ");
    cited.add(text);
    credit.append(a);
  };
  const credits = (sources: Place["sources"]) => { for (const s of sources) if (!/public domain/i.test(s.license)) cite(`© ${s.name}`, s.url); };
  cite("OpenCities", "https://opencities.dev");
  credits(place.sources);
  box.append(view, credit);
  el.append(box);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, stencil: true, powerPreference: "high-performance" });
  } catch {
    box.remove();
    throw new Error("This browser can't show 3D. Try turning on hardware acceleration.");
  }
  let creatingVehicle = false, rendererClosing = false;
  const disposeRenderer = () => {
    box.remove();
    // The car builds a reflection map with this renderer. Let an in-flight local decode finish first.
    if (creatingVehicle) { rendererClosing = true; return; }
    renderer.dispose();
    if (requireSquares && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
  };
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  THREE.ColorManagement.enabled = false;
  await breath();
  if (gone()) { disposeRenderer(); life.signal.throwIfAborted(); }
  const from = (a: [number, number]): [number, number] => { const [x, y] = flatten(place.center)(a); return [x / 2, y / 2]; }, { near, mid } = place.photoSpots ?? {};
  const taken = { ...(near && { near: from(near) }), ...(mid && { mid: from(mid) }) }, looked = [near, mid, place.view?.at, place.walk?.at].flatMap((a) => (a ? [from(a)] : [])).map(([x, y]): [number, number] => [x, -y]);
  const extras = { base: folder, photos: place.photos, spots: taken, ...(place.photoSpots && looked.length && { focus: looked }), left: drivesLeft(place.id), first: Boolean(plan), stream: streaming, scenery: streaming ? sceneryPlan(plan?.scenery, Boolean(place.photos)) : undefined };
  const city = await buildCity(data, STYLES[place.style] ?? STYLES.city, extras, breath).catch((error) => {
    disposeRenderer(); throw error;
  });
  if (gone()) { city.dispose(); disposeRenderer(); life.signal.throwIfAborted(); }
  type Held = { rows: Rows; mounted: Mounted; solids?: Solid[]; walls?: Solid[] };
  const held = new Map<string, Held>();
  let heldVersion = 0, mapVersion = -1, mapSolids: Solid[] = [];
  const residentWalls = (square: Held) => (square.walls ??= solidIn(square.rows, true));
  const mapWalls = () => {
    if (heldVersion !== mapVersion) { mapVersion = heldVersion; mapSolids = Array.from(held.values()).flatMap(residentWalls); }
    return mapSolids;
  };
  const flat = flatten(place.center), here: Rows[] = [], solidIn = (rows: Rows, all = false) => solidsOf({ ...data, ...listed(rows) }, city.ground, all);
  const blocks = blocksOf(place.landmarks, flat), known: Solid[] = [...blocks];
  let counted = 0, every: Solid[] | null = null;
  /** What can be tapped so far. Worked out when someone taps. */
  const solids = () => {
    while (counted < here.length) known.push(...solidIn(here[counted++]));
    return streaming ? [...blocks, ...Array.from(held.values()).flatMap((square) => (square.solids ??= solidIn(square.rows)))] : known;
  };
  /** Street taps need unnamed walls too. Only a whole map can keep the same walls forever. */
  const walls = streaming ? mapWalls : () => (every ??= here.flatMap((rows) => solidIn(rows, true)));
  type VehicleFrame = ReturnType<typeof vehicleFrame>;
  let vehicle: { frame: VehicleFrame | null; remove: () => void } | null = null, loadingVehicle = false;
  const camera = new THREE.PerspectiveCamera(38, 1, 4, 60_000), look = new THREE.Vector3();
  const up = place.view?.lookUp ?? 40, park = place.kind === "park", /** Also for a city in the mountains, when its style says how clear the air is. */ air = city.clear ?? (park ? CLEAR : 0);
  const home = homeOf(place);
  const next = place.beside?.length ? besides({
    place: { ...place, beside: place.beside }, low: zeroOf(data.hills, place), renderer, base, rest: breath, gone, wake: () => wake(), eye: () => eyeOf(goal, width, height),
    get: async <T>(url: string) => { const r = await fetch(url, { signal: life.signal, ...(url.endsWith("place.json") && { cache: "no-cache" }) }); if (!r.ok) throw new Error(`${url} could not be loaded (${r.status}).`); return r.json() as Promise<T>; },
    credit: (sources) => credits(sources),
  }) : null;
  next?.teach(city.scene);
  /** The ground of this city, or of the one next to it. */
  const groundAt = (x: number, z: number) => next?.ground(x, z) ?? city.ground(x, z);
  const startAt = initialPose ? viewOf(place, initialPose) : home;
  const goal = { ...startAt }, cam = { ...startAt };
  let focusHeight = initialPose?.height;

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
  type Tag = { node: HTMLElement; at: THREE.Vector3; /** A stop on the tour, by its number. */ pin?: string; /** The moving ring around the stop someone is on the way to. */ ring?: Animation; /** A peak or a waterfall, named from this many meters away unless a hill is in front. */ from?: number; fame?: number; /** The page behind it. */ sight?: string; /** Down in a valley or on a slope, not up on a summit. */ low?: boolean };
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
  // Other spots chosen by hand, such as a famous camp, the most important first.
  Object.values(parkSights).filter((s) => s.kind === "camp" || s.kind === "icefall").forEach((s, i) => { const [x, y] = flatten(place.center)(s.at); sight(s.kind, s.name, x / 2, -y / 2, 9000, 6 - i / 10); });
  function sight(kind: Sight["kind"], name: string, x: number, z: number, from: number, fame: number) {
    const page = pages.get(`${kind} ${name}`), tag: Tag = tagAt(name, new THREE.Vector3(x, city.ground(x, z) + 12, z), wild, page ? () => select(page, true, true) : undefined);
    Object.assign(tag.node.style, { color: "#fff", fontWeight: "500", fontSize: "13px", padding: "3px 8px", pointerEvents: "none" });
    // Taps reach it through the map, so dragging or zooming over a name still moves the map. It stays a button for keyboards and screen readers.
    tag.sight = page;
    tag.from = from;
    tag.fame = fame;
    tag.low = kind === "camp" || kind === "icefall";
  }
  /** Whether the ground leaves a spot in view. A `low` one, such as a camp in a valley, is easily hidden by the brow of the hill someone stands on, so the ground is read more closely. */
  const inView = (at: THREE.Vector3, low = false) => {
    const eye = camera.position, long = eye.distanceTo(at), n = Math.min(60, Math.ceil(long / 80));
    const hidden = (t: number, slack: number) => city.ground(eye.x + (at.x - eye.x) * t, eye.z + (at.z - eye.z) * t) > eye.y + (at.y - eye.y) * t + slack;
    // The rock right around a peak or a fall doesn't count.
    if (low) for (let d = 3; long - d > 160; d += Math.min(40, 2 + d * 0.1)) { if (hidden(d / long, Math.min(1, d * 0.02))) return false; }
    else for (let i = 1; i < n && long * (1 - i / n) > 160; i++) if (hidden(i / n, 8)) return false;
    return true;
  };
  /** The named sight under a tap or the mouse, with some room around it for fingers. */
  const nameUnder = (e: { clientX: number; clientY: number }, room: number) => tags.find((t) => { if (!(t.sight ?? t.pin) || t.node.style.visibility === "hidden") return false; const r = t.node.getBoundingClientRect(); return e.clientX > r.left - room && e.clientX < r.right + room && e.clientY > r.top - room && e.clientY < r.bottom + room; });
  const idUnder = (e: { clientX: number; clientY: number }, room: number) => { const t = nameUnder(e, room); return t?.sight ?? t?.pin; };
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
  /** The nearest direction that shows a landmark, turning and climbing only as far as the buildings around it ask for. */
  const clearView = (id: string, mine: Solid[], c: THREE.Vector3, distance: number, /** Looks from about level with it, starting from this direction. */ from?: number) => {
    // Only what stands between the landmark and the farthest place to look from can hide it.
    const nearby = new THREE.Box3().setFromCenterAndSize(c, new THREE.Vector3(distance * 2, 4000, distance * 2)), all = [...solids(), ...(streaming ? mapWalls() : walls())].filter((o) => o.box.intersectsBox(nearby)), spots = [...mine].sort((a, b) => b.high - a.high).slice(0, 5).flatMap((o) => { const m = o.box.getCenter(new THREE.Vector3()); return [0.3, 0.6, 0.95].map((k) => new THREE.Vector3(m.x, o.low + (o.high - o.low) * k, m.z)); });
    const start = from ?? goal.angle, first = from === undefined ? Math.min(1, Math.max(0.25, goal.rise)) : 0.25, ray = new THREE.Ray();
    let best = { angle: start, rise: first }, score = -Infinity;
    for (const rise of [first, 0.6, 0.95].filter((r, i) => !i || (r > first && from === undefined))) for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const angle = start + (turn * Math.PI) / 6, across = Math.cos(rise) * distance, eye = new THREE.Vector3(c.x + Math.sin(angle) * across, c.y + Math.sin(rise) * distance, c.z + Math.cos(angle) * across);
      eye.y = Math.max(eye.y, city.ground(eye.x, eye.z) + 25);
      const seen = spots.filter((to) => { ray.origin.copy(eye); ray.direction.copy(to).sub(eye).normalize(); return pick(ray, all, city.ground)?.id === id; }).length / spots.length, s = seen - Math.abs(turn) * 0.04 - (rise - first) * 0.3;
      if (s > score) [best, score] = [{ angle, rise }, s];
      // Good enough from here, so nobody is turned around for nothing.
      if (!turn && seen >= 0.8) return best;
    }
    return best;
  };
  /** The buildings of a stop. They are looked for again until the map has them. */
  const parts = new Map<string, Solid[]>(), partsOf = (stop: Landmark) => { let mine = parts.get(stop.id); if (!mine?.length) parts.set(stop.id, (mine = parkSights[stop.id] ? [] : solids().filter((o) => o.id === stop.id || stop.also?.includes(o.id)))); return mine; };
  /** The height that clears every building along a line, with some room. */
  const clearOf = (x0: number, z0: number, x1: number, z1: number, least: number, skip: Solid[] = []) => {
    const way = new THREE.Box3(new THREE.Vector3(Math.min(x0, x1) - 15, -1e4, Math.min(z0, z1) - 15), new THREE.Vector3(Math.max(x0, x1) + 15, 1e4, Math.max(z0, z1) + 15)), long = Math.hypot(x1 - x0, z1 - z0) || 1;
    let clear = least;
    for (const o of [...solids(), ...(streaming ? mapWalls() : walls())]) {
      if (o.high + 15 <= clear || !o.box.intersectsBox(way) || skip.some((m) => m.id === o.id)) continue;
      for (let k = 0; k < 1; k += 15 / long) if (apart(o.ring, x0 + (x1 - x0) * k, -(z0 + (z1 - z0) * k)) < 12) { clear = o.high + 15; break; }
    }
    return clear;
  };
  /** Where a flight to a stop turns in: in the air, a little away, with a clear view of it. */
  const approach = (stop: Landmark) => {
    const s = parkSights[stop.id], spot = s?.at ?? stop.at;
    if (!spot) return null;
    const [x, y] = flat(spot), mine = partsOf(stop), box = mine.reduce((o, m) => o.union(m.box), new THREE.Box3()), c = mine.length ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(x / 2, city.ground(x / 2, -y / 2), -y / 2);
    const size = mine.length ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(), far = s ? THERE[s.kind] * 2.2 : THERE.building + Math.hypot(size.x, size.z) / 2 + Math.max(230, size.y * 0.9);
    const came = person && Math.hypot(person.at.x - c.x, person.at.z - c.z) > 1 ? Math.atan2(person.at.x - c.x, person.at.z - c.z) : goal.angle;
    let angle = s ? facing(c.x, c.z, far) : clearView(stop.id, mine, c, far, came).angle;
    const past = (a: number) => Math.max(Math.abs(c.x + Math.sin(a) * far), Math.abs(c.z + Math.cos(a) * far)) - place.reach;
    if (past(angle) > 0) angle = [1, -1, 2, -2, 3].map((k) => angle + (k * Math.PI) / 3).reduce((a, b) => (past(b) < past(a) ? b : a), angle);
    const px = c.x + Math.sin(angle) * far, pz = c.z + Math.cos(angle) * far, top = mine.length ? box.max.y - size.y * 0.35 : c.y + (s?.kind === "peak" ? 60 : 40);
    // High enough to fly straight there, over whatever stands in between.
    return { x: px, z: pz, facing: angle, high: clearOf(px, pz, c.x, c.z, Math.max(top, city.ground(px, pz) + 60), mine), cx: c.x, cz: c.z, cy: c.y };
  };
  /** How many meters someone roaming still has to go until a stop counts, below 0 once it does. */
  const shortOf = (stop: Landmark, p: THREE.Vector3) => {
    const s = parkSights[stop.id], spot = s?.at ?? stop.at, mine = partsOf(stop);
    if (mine.length) return p.y < Math.max(...mine.map((o) => o.high)) + 300 ? Math.min(...mine.map((o) => apart(o.ring, p.x, -p.z))) - THERE.building : Infinity;
    if (!spot) return Infinity;
    const [x, y] = flat(spot);
    return Math.hypot(x / 2 - p.x, -y / 2 - p.z, city.ground(x / 2, -y / 2) - p.y) - (s ? THERE[s.kind] : THERE.building * 2);
  };
  /** The stop that someone is being flown to. Others on the way don't count. */
  let bound: Landmark | null = null;
  /** Where someone was last looked for, and where they were before they set off. */
  let steps: { who: unknown; at: THREE.Vector3; from: THREE.Vector3; off: boolean } | null = null;
  let lit: Tag | null = null;
  /** Shows a sight's name as chosen, or none. */
  const light = (t: Tag | null) => {
    if (lit) Object.assign(lit.node.style, { background: wild, color: "#fff" });
    lit = t;
    if (lit) Object.assign(lit.node.style, { background: "#ffffff", color: "#102638" });
  };
  let chosen: Tag | null = null, wanted: string | null = null, wantedTapped = false;
  /** `tapped` says that someone clicked it on the map. It stays true when a slow part of the map delays the answer. */
  const select = (b: string | null, fly = false, tapped = false) => {
    if (gone()) return;
    wanted = b;
    wantedTapped = tapped;
    const named = b ? tags.find((t) => t.sight === b) ?? null : null;
    light(named);
    if (selectionFailed) { selectionFailed = null; reportError(); }
    if (b && !named && !factsHere) {
      const request = ++selectRequest;
      void factsLoaded().then(() => { if (!gone() && wanted === b && selectRequest === request) select(b, fly, tapped); });
      return;
    }
    if (b && !named && buildingStream && !solids().some((s) => s.id === b)) {
      if (person || enteringStreet || vehicle) {
        // Someone who roams keeps only the squares around them. A pin farther off still opens its page.
        const at = person && tapped ? marks.find((m) => m.id === b)?.at : undefined;
        if (at) onPick?.({ type: "building", id: b, known: howKnown(b, facts, edits), facts: facts[b] ?? {}, edit: edits.buildings[b], at }, { tapped });
        return;
      }
      const request = ++selectRequest;
      void complete().then(() => {
        if (selectRequest === request && wanted === b) select(b, fly, tapped);
      }, () => {
        if (!gone() && selectRequest === request && wanted === b) { selectionFailed = b; reportError(); }
      });
      return;
    }
    selectRequest++;
    // Its square is still on the way.
    if (b && !named && coming?.busy() && !solids().some((s) => s.id === b)) return void coming.whole.then(() => { if (wanted === b && !gone()) select(b, fly, tapped); });
    if (chosen) { chosen.node.remove(); tags.splice(tags.indexOf(chosen), 1); chosen = null; }
    const mine = b ? solids().filter((s) => s.id === b) : [];
    // The blocks of a bridge are only for clicking. Lit up, they would hide the bridge itself, so its name shows alone.
    const lit = mine.filter((s) => !s.open);
    glow.visible = lit.length > 0;
    edge.visible = glow.visible;
    glow.geometry.dispose();
    edge.geometry.dispose();
    if (b && mine.length) {
      glow.geometry = shell(lit);
      edge.geometry = new THREE.EdgesGeometry(glow.geometry, 30);
      chosenAt = performance.now();
      const all = mine.reduce((o, s) => o.union(s.box), new THREE.Box3()), c = all.getCenter(new THREE.Vector3()), name = edits.buildings[b]?.name ?? facts[b]?.name;
      if (name) chosen = tagAt(name, new THREE.Vector3(c.x, all.max.y + 6, c.z), "#ffffff");
      if (fly) Object.assign(goal, { x: c.x, z: c.z, distance: Math.min(goal.distance, Math.max(150, all.getSize(new THREE.Vector3()).length() * 2)) });
      const lat = place.center[0] - c.z / 111320, lon = place.center[1] + c.x / (111320 * Math.cos((place.center[0] * Math.PI) / 180));
      onPick?.({ type: "building", id: b, known: howKnown(b, facts, edits), facts: facts[b] ?? {}, edit: edits.buildings[b], at: [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6] }, { tapped });
    } else if (b && named) {
      const s = parkSights[b], spot = s.kind === "camp" || s.kind === "icefall", distance = s.kind === "peak" ? 2500 : spot ? 3200 : Math.min(2600, Math.max(900, (s.height ?? 0) * 3.2));
      const { x, y, z } = named.at, angle = facing(x, z, distance), drop = s.height ? s.height * 0.35 : 220;
      // Some summits stand far back from the edge, so the view settles on the face below.
      let back = 0;
      if (!spot) for (let d = 40; d <= 900 && !back; d += 40) if (city.ground(x + Math.sin(angle) * d, z + Math.cos(angle) * d) < y - drop) back = d;
      if (fly) Object.assign(goal, { x: x + Math.sin(angle) * back, z: z + Math.cos(angle) * back, distance, angle, rise: s.kind === "peak" ? 0.08 : spot ? 0.4 : 0.16 });
      onPick?.({ type: "sight", id: b, sight: s }, { tapped });
    } else onPick?.(null, { tapped });
    wake();
  };
  /** What a click on something does: a stop of the tour can start a flight there, and anything else opens its page. */
  const choose = (id: string | null) => { const stop = id && marks.find((m) => m.id === id || m.also?.includes(id)); if (!stop || !onStop?.(stop)) select(id, !person, true); };
  let marks: Landmark[] = [], seenMarks = new Set<string>(), aimed: string | null = null;
  const pins = new Map<string, Tag>();
  /** Puts a pin over each stop of the tour. A peak or a waterfall already has its name on the map, so its number joins that. */
  const pinTour = () => {
    marks.forEach((m, i) => {
      let tag = pins.get(m.id);
      const s = parkSights[m.id], said = `${i + 1}. ${m.name}`;
      if (!tag) {
        const where = s?.at ?? m.at;
        if (!where) return;
        const [x, y] = flat(where);
        tag = tagAt("", new THREE.Vector3(x / 2, city.ground(x / 2, -y / 2) + (s ? 12 : 40), -y / 2), "", () => choose(m.id));
        tag.pin = m.id;
        // The map itself hears the tap, so a drag that starts on a pin still moves the map.
        Object.assign(tag.node.style, { pointerEvents: "none", borderRadius: "999px", padding: "0", minWidth: "30px", height: "30px", font: "700 15px/30px system-ui,sans-serif", textAlign: "center", border: "2px solid #fff", boxSizing: "content-box" });
        pins.set(m.id, tag);
      }
      const mine = s ? [] : solids().filter((o) => o.id === m.id);
      // A bridge's towers stand far from its middle, so only the part under the pin counts.
      const here = mine.filter((o) => holds(o.ring, tag!.at.x, -tag!.at.z)), under = m.shape && here.length ? here : mine;
      if (mine.length) {
        const top = mine.reduce((a, o) => (o.high > a.high ? o : a)), low = Math.min(...mine.map((o) => o.low));
        // A tower at one side of its block, such as Sydney Tower, carries the pin itself.
        if (!m.shape && top.high - low > 1.25 * (Math.max(low, ...here.map((o) => o.high)) - low)) top.box.getCenter(tag.at);
        tag.at.y = Math.max(...under.map((o) => o.high)) + 10;
      }
      const seen = seenMarks.has(m.id), near = Boolean(s) || aimed === m.id;
      tag.node.textContent = near ? `${seen ? "✓" : i + 1} ${m.name}` : seen ? "✓" : String(i + 1);
      tag.node.setAttribute("aria-label", seen ? `${said} ✓` : said);
      Object.assign(tag.node.style, { background: seen ? "#1d6b4c" : "#f3c56b", color: seen ? "#fff" : "#102638", padding: near ? "0 10px" : "0" });
      // The stop someone is on the way to asks to be clicked: its ring grows and fades, or stays still for people who prefer less motion.
      const calls = aimed === m.id;
      if (calls === Boolean(tag.ring)) return;
      tag.ring?.cancel();
      tag.ring = calls ? tag.node.animate(still ? [{ boxShadow: "0 0 0 5px rgba(243,197,107,.75)" }, { boxShadow: "0 0 0 5px rgba(243,197,107,.75)" }] : [{ boxShadow: "0 0 0 0 rgba(243,197,107,.95)" }, { boxShadow: "0 0 0 20px rgba(243,197,107,0)" }], { duration: 1300, iterations: Infinity, easing: "ease-out" }) : undefined;
    });
  };
  const businessTags = new Map<Business, Tag>();
  const nameBusinesses = () => {
    const all = edits.businesses.some((b) => b.building) ? solids() : [];
    for (const b of edits.businesses) {
      const [x, y] = flat(b.at), host = b.building ? all.filter((s) => s.id === b.building) : [], ground = city.ground(x / 2, -y / 2);
      const high = host.length ? Math.min(ground + 14, Math.max(...host.map((s) => s.high)) + 3) : ground + 6;
      const tag = businessTags.get(b);
      if (tag) tag.at.y = high;
      else businessTags.set(b, tagAt(b.name, new THREE.Vector3(x / 2, high, -y / 2), "#ffffff", () => {
        wanted = selectionFailed = null;
        reportError();
        onPick?.({ type: "business", business: b }, { tapped: true });
      }));
    }
  };

  const limit = () => {
    goal.rise = Math.min(1.45, Math.max(0.07, goal.rise));
    goal.distance = Math.min(place.reach * 1.9, Math.max(NEAREST, goal.distance));
    // The map is a square, so its corners can be visited too.
    const x = Math.min(place.reach, Math.max(-place.reach, goal.x)), z = Math.min(place.reach, Math.max(-place.reach, goal.z));
    // Where another city goes on, so does the view.
    if (next?.covers(goal.x, goal.z)) return;
    const [to] = [[x, z] as [number, number], ...(next?.clamp(goal.x, goal.z) ?? [])].sort((a, b) => Math.hypot(a[0] - goal.x, a[1] - goal.z) - Math.hypot(b[0] - goal.x, b[1] - goal.z));
    [goal.x, goal.z] = to;
  };
  /** Tells the page when the middle of the view is in another city, a little past the border so it doesn't change back and forth. */
  let over: Neighbor | null = null;
  const PAST = 100;
  const edgeOf = () => {
    if (!next || !onEdge || person || vehicle || enteringStreet) return;
    const here = next.owner(goal.x, goal.z);
    if ((here?.id ?? null) === (over?.id ?? null)) return;
    if (here && [[PAST, 0], [-PAST, 0], [0, PAST], [0, -PAST]].some(([a, b]) => next.owner(goal.x + a, goal.z + b)?.id !== here.id)) return;
    over = here;
    onEdge(here);
  };
  let width = 1, height = 1, frame = 0, before = 0, visible = true;
  /** Someone wears a headset. It has its own pictures and its own clock, so the page's wait until `worn` ends. */
  let headset: Awaited<ReturnType<typeof wear>> | null = null, worn: XRSession | null = null;
  const resize = () => {
    if (worn) return;
    width = Math.max(1, box.clientWidth);
    height = Math.max(1, box.clientHeight);
    const ratio = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = person || vehicle?.frame ? (camera.aspect < 0.8 ? 68 : 55) : fovFor(width, height);
    if (person || vehicle?.frame) camera.clearViewOffset(); else camera.setViewOffset(width, height, 0, -height * 0.1, width, height);
    city.scale.value = (height * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  /** The ground's height around a spot, averaged so the view glides over hills instead of bouncing. */
  const level = (x: number, z: number, wide = 1) => [[0, 0], [250, 0], [-250, 0], [0, 250], [0, -250], [180, 180], [-180, 180], [180, -180], [-180, -180]].reduce((sum, [a, b]) => sum + groundAt(x + a * wide, z + b * wide), 0) / 9;
  /** How far above the ground the view looks. It changes gently after someone comes in from another city. */
  let aloft = up;
  /** Someone was shown a landmark, so the view looks at that instead, until they move farther out. */
  let framed: { aloft: number; distance: number } | null = null;
  const aim = () => {
    // Between mountains, someone who comes close looks at the spot itself, not at the peaks above it or the slope behind.
    const near = park ? Math.min(1, cam.distance / home.distance) : 1;
    look.set(cam.x, focusHeight ?? aloft * near + level(cam.x, cam.z, near), cam.z);
    const across = Math.cos(cam.rise) * cam.distance;
    camera.position.set(cam.x + Math.sin(cam.angle) * across, look.y + Math.sin(cam.rise) * cam.distance, cam.z + Math.cos(cam.angle) * across);
    // Never inside a hill.
    camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 25);
    camera.near = Math.max(4, cam.distance / 60);
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.updateMatrixWorld();
  };
  const chase = (ride: VehicleFrame) => {
    camera.position.set(...ride.eye);
    camera.near = 0.3;
    camera.updateProjectionMatrix();
    camera.lookAt(look.set(...ride.look));
    camera.updateMatrixWorld();
    city.far.value = air || 3200;
    city.follow(camera.position, look, 60);
  };
  // Other traffic still moves. Only move instances out of the shot if they overlap the coupe.
  let traffic: THREE.InstancedMesh | undefined;
  const trafficMatrix = new THREE.Matrix4();
  const clearVehicle = (ride: VehicleFrame) => {
    if (!traffic) return;
    let changed = false;
    for (let i = 0; i < traffic.count; i++) {
      traffic.getMatrixAt(i, trafficMatrix);
      const elements = trafficMatrix.elements;
      if (Math.abs(elements[13] - ride.y) >= 4 || Math.hypot(elements[12] - ride.x, elements[14] - ride.z) >= 9) continue;
      elements[13] = -10_000;
      traffic.setMatrixAt(i, trafficMatrix);
      changed = true;
    }
    if (changed) traffic.instanceMatrix.needsUpdate = true;
  };
  const placeTags = () => {
    let named = 0;
    // A chosen building shows its name where its pin was.
    const hidden = chosen || lit ? wanted : null;
    const v = new THREE.Vector3(), used: [number, number, number][] = [];
    for (const t of [...tags].sort((a, b) => Number(b === chosen || b === lit) - Number(a === chosen || a === lit) || Number(b.pin === aimed && Boolean(aimed)) - Number(a.pin === aimed && Boolean(aimed)) || Number(Boolean(b.pin)) - Number(Boolean(a.pin)) || (b.fame ?? 99) - (a.fame ?? 99))) {
      v.copy(t.at).project(camera);
      const across = (v.x * 0.5 + 0.5) * width, above = (-v.y * 0.5 + 0.5) * height, w = t.node.offsetWidth;
      // From the street, or beside a tower, the top is out of view, so a pin waits at the edge, below the buttons and the small map.
      const x = t.pin && across > 0 && across < width ? Math.min(width - w / 2 - 8, Math.max(w / 2 + 8, across)) : across, y = t.pin ? Math.max(above, !person ? 80 : width < 1024 ? 240 : 150) : above;
      const show = !(t.pin && t.pin === hidden) && !(t.sight && pins.has(t.sight) && t !== lit) && v.z < 1 && x > 0 && x < width && y > 30 && y < height && (t === chosen || t === lit || t.pin !== undefined || (t.from ? camera.position.distanceTo(t.at) < t.from : cam.distance < 1400)) && !used.some(([a, b, c]) => Math.abs(a - x) < (c + w) / 2 + 6 && Math.abs(b - y) < 34) && (!t.from || t === lit || (named < (width < 640 ? 4 : 8) && inView(t.at, t.low)));
      t.node.style.visibility = show ? "visible" : "hidden";
      if (!show) continue;
      if (t.from) named++;
      used.push([x, y, w]);
      t.node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
  };
  let coming: ReturnType<typeof bringIn> | null = null, person: Awaited<ReturnType<typeof explorer>> | null = null, shops: Promise<ShopFile | null> | null = null;
  // Landmarks with a detailed version show it when the view comes close.
  let close: ReturnType<typeof import("./near.ts").nearby> | null = null;
  const sights: import("./near.ts").Spot[] = [];
  let looking = false, closeEpoch = 0;
  const rewall = (rows: Rows) => {
    every = null;
    collisionSquares = [];
    for (const square of held.values()) if (square.rows === rows) { square.walls = undefined; heldVersion++; }
    if (!streaming) person?.resurface(walls());
    wake();
  };
  const closeUp = (rows?: Rows) => {
    for (const [index, m] of rows?.m ?? []) {
      if (!m.near || !m.name) continue;
      const box = new THREE.Box3(), sum = [0, 0, 0];
      for (let i = 0; i < m.corners.length; i += 3) { for (const j of [0, 1, 2]) sum[j] += m.corners[i + j]; box.expandByPoint(new THREE.Vector3(sum[0] / 10, sum[1] / 10, -sum[2] / 10)); }
      sights.push({ index, name: m.name, at: new THREE.Vector3(m.near[0] / 10, m.foot / 10, -m.near[1] / 10), box });
    }
    for (const [group, name, triangles] of rows?.x ?? []) {
      const plain = rows!.p.filter((p) => p[8] === group), box = new THREE.Box3();
      for (const p of plain) for (let i = 10; i < p.length; i += 2) { const x = (p[i] as number) / 2, z = -(p[i + 1] as number) / 2, y = city.ground(x, z); box.expandByPoint(new THREE.Vector3(x, y, z)); box.expandByPoint(new THREE.Vector3(x, y + p[0] / 2, z)); }
      const get = async (signal: AbortSignal) => {
        const parts = local ? (await local).details.get(name) : await fetch(`${folder}/${within}/${name}.json`, { signal }).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json() as Promise<Part[]>; });
        if (!Array.isArray(parts) || !parts.length || !parts.every(part)) throw new Error(`${name} is invalid.`);
        // From now on people bump into the real walls, and stand on the real roofs. They change after the shape does.
        if (rows!.p.includes(plain[0])) { rows!.p = [...rows!.p.filter((p) => p[8] !== group), ...parts]; setTimeout(() => { if (!gone()) rewall(rows!); }, 0); }
        return parts;
      };
      sights.push({ index: group, name, at: box.getCenter(new THREE.Vector3()), box, sections: { get, triangles, known: rows!.k?.[name] ?? 0 } });
    }
    if (!sights.length || !opened || looking || gone()) return;
    looking = true;
    const epoch = closeEpoch;
    import("./near.ts").then(({ nearby }) => { if (!gone() && epoch === closeEpoch) { close = nearby(sights, `${folder}/near`, city.closeUp, wake); wake(); } }, () => {});
  };
  const dropCloseUp = (rows: Rows) => {
    const before = sights.length;
    for (const index of [...(rows.m ?? []).filter(([, model]) => model.near).map(([i]) => i), ...(rows.x ?? []).map(([group]) => group)]) {
      const at = sights.findIndex((s) => s.index === index);
      if (at >= 0) sights.splice(at, 1);
    }
    if (sights.length === before) return;
    // The detailed landmark loader follows resident squares.
    closeEpoch++;
    close?.dispose();
    close = null;
    looking = false;
    closeUp();
  };
  const draw = (now: number) => {
    frame = 0;
    const elapsed = now - before, dt = Math.max(0, Math.min(0.05, elapsed / 1000 || 0)), follow = still ? 1 : Math.min(1, dt * 9);
    before = now;
    for (const k of ["angle", "rise", "distance", "x", "z"] as const) cam[k] += (goal[k] - cam[k]) * follow;
    if (framed && goal.distance > framed.distance * 1.4) framed = null;
    aloft += ((framed?.aloft ?? up) - aloft) * follow * 0.3;
    edgeOf();
    if (person) {
      headset?.sense(dt, elapsed);
      look.copy(person.step(dt, camera));
      if (headset) { headset.place(); city.scale.value = headset.scale(); }
      city.far.value = air || headset?.far || 3200;
      city.follow(camera.position, look, 60, headset?.far);
      // Move the scenery focus before releasing the landing's pinned trees.
      if (releaseLanding) cancelLanding();
    }
    else if (vehicle?.frame) chase(vehicle.frame);
    else { aim(); city.far.value = Math.max(hazeAt(cam.distance), air); city.follow(camera.position, look, cam.distance); }
    updateDemand();
    checkLanding();
    if (changedSquares) {
      changedSquares = false;
      if (edits.businesses.length) nameBusinesses();
      pinTour();
    }
    if (shadeAfter && performance.now() >= shadeAfter) shade();
    // A parked view may have missed a change in daylight or weather.
    const settle = still || (person && dt === 0) ? 1 : Math.min(1, dt * 2.6);
    city.settle(settle);
    city.update(still ? 0 : dt);
    if (vehicle?.frame) clearVehicle(vehicle.frame);
    // The highlight fades to an outline, so the building's own colors show.
    glow.material.opacity = still ? 0 : 0.42 * Math.max(0, Math.min(1, 2.2 - (now - chosenAt) / 900));
    edge.material.opacity = still ? 0.6 : Math.max(0.3, Math.min(1, 3 - (now - chosenAt) / 1200));
    close?.step(renderer, camera);
    // Both eyes share one picture, which the cut between two maps can't follow yet, so a headset shows this map alone.
    if (headset) { for (const t of tags) t.node.style.visibility = "hidden"; city.clip(camera.position, city.far.value); return renderer.render(city.scene, headset.eyes); }
    if (next) {
      const riding = Boolean(person || vehicle?.frame);
      next.look(camera, look, riding ? 2200 : 900 + cam.distance * 2);
      next.step(settle, still ? 0 : dt, !!person);
      next.render(city.scene, camera, look, riding ? 60 : cam.distance, city.far.value, city.scale.value);
    } else renderer.render(city.scene, camera);
    placeTags();
    if ((!still || person) && visible && !resting && !worn && !frame && !gone()) frame = requestAnimationFrame(draw);
  };
  /** Takes the headset off. The page goes on once the session has really ended. */
  const takeOff = () => {
    renderer.xr.setAnimationLoop(null);
    renderer.xr.enabled = false;
    if (headset) { headset.remove(); city.clip(null); }
    headset = null;
    void worn?.end().catch(() => {});
  };
  /** Nothing is drawn until the first view is whole. */
  let opened = false, resting = false;
  const wake = () => { if (!opened || resting || !visible || worn || gone() || frame) return; before = performance.now(); frame = requestAnimationFrame(draw); };
  const nudge = () => { limit(); if (still) wake(); };

  const squareByKey = new Map(streaming ? spots!.map((spot) => [spot.key, spot]) : []), demand = prepareDemand(streaming ? spots! : [], data.hills && streaming ? data.hills : undefined);
  const nextFocus = new THREE.Vector3();
  type Controller = ReturnType<typeof stream<Rows>>;
  let buildingStream: Controller | null = null, finishingStream: Controller | null = null;
  let whole = false, completing: Promise<void> | null = null, settled = () => {};
  const assembly = landingChecks(() => resolveLanding());
  const checkLanding = assembly.check;
  let selectionFailed: string | null = null, selectRequest = 0, tileError = false, reportQueued = false, changedSquares = false;
  let shadeAfter = 0, shadeBy = 0, shadeTimer: ReturnType<typeof setTimeout> | undefined;
  const shade = () => {
    clearTimeout(shadeTimer);
    shadeAfter = shadeBy = 0;
    city.shade();
  };
  const wakeShade = () => {
    if (!shadeAfter || gone()) return;
    const remaining = shadeAfter - performance.now();
    if (remaining > 0) shadeTimer = setTimeout(wakeShade, Math.ceil(remaining));
    else wake();
  };
  const squaresChanged = () => {
    changedSquares = true;
    if (!opened || gone() || assembly.assembling) return;
    const now = performance.now();
    shadeBy ||= now + 350;
    shadeAfter = Math.min(now + 125, shadeBy);
    clearTimeout(shadeTimer);
    shadeTimer = setTimeout(wakeShade, Math.ceil(Math.max(0, shadeAfter - now)));
    wake();
  };
  const reportError = () => {
    if (!opened || !onTileError || reportQueued || gone()) return;
    reportQueued = true;
    queueMicrotask(() => {
      reportQueued = false;
      const failed = Boolean(selectionFailed || streetFailed || buildingStream?.status().failed.length || city.sceneryStatus().failed.length);
      if (!gone() && failed !== tileError) { tileError = failed; onTileError(failed); }
    });
  };
  type Landing = { x: number; z: number; finish: ((ready: boolean) => void) | null };
  let landing: Landing | null = null, streetFailed = false, enteringStreet = false, entering = 0;
  let retryStreet: (() => void) | null = null, checking = false, releaseLanding = false;
  let collisionSquares: Held[] = [], collisionSolids: Solid[] = [];
  const streetSolids = (x: number, z: number) => {
    if (whole) return mapWalls();
    const squares = streetKeys(demand, { x, z }, STREET_MARGIN).flatMap(({ key }) => { const live = held.get(key); return live ? [live] : []; });
    if (squares.length !== collisionSquares.length || squares.some((s, i) => s !== collisionSquares[i])) {
      collisionSquares = squares;
      collisionSolids = squares.flatMap(residentWalls);
    }
    return collisionSolids;
  };
  const hasSquare = (key: string) => held.has(key);
  const safety = (x: number, z: number) => {
    const trees = city.treesReady(x, z);
    return streetReady(demand, { x, z }, hasSquare) && trees;
  };
  const cancelLanding = () => {
    const pending = landing;
    landing = null;
    releaseLanding = false;
    pending?.finish?.(false);
    city.cancelTreesPrep();
  };
  const resolveLanding = () => {
    if (!landing?.finish || checking || gone()) return;
    checking = true;
    try {
      const target = landing, { x, z } = target;
      if (safety(x, z)) {
        const finish = target.finish;
        target.finish = null;
        finish?.(true);
      } else {
        const keys = streetKeys(demand, target).map((s) => s.key), status = buildingStream?.status();
        const blocked = status?.failed.some((key) => keys.includes(key))
          || (status && !status.pending.length && keys.some((key) => !held.has(key)));
        const treesFailed = city.treesFailed(x, z);
        if (blocked || treesFailed) { streetFailed = true; cancelLanding(); reportError(); }
      }
    } finally { checking = false; }
  };
  const streetLoading: StreetLoading = {
    prepare(x, z) {
      cancelLanding();
      streetFailed = false;
      reportError();
      return new Promise<boolean>((finish) => {
        landing = { x, z, finish };
        updateDemand();
        checkLanding();
        wake();
      });
    },
    ready: (x, z) => !landing && safety(x, z),
    solids: streetSolids,
    placed() { releaseLanding = true; },
  };
  const updateDemand = () => {
    if (!buildingStream || assembly.assembling) return;
    const ride = vehicle?.frame;
    if (ride) nextFocus.copy(look);
    else nextFocus.set(goal.x, look.y, goal.z);
    const { ranked, warm } = demandFor(demand, camera, look, nextFocus, city.far.value * 1.25);
    if (!person && !landing && !ride) { buildingStream.update(ranked, warm); return; }
    const who = ride ?? (person && { x: person.at.x, z: person.at.z, facing: person.facing(), speed: person.speed() });
    const near = streetDemand(demand, who, landing);
    const always = new Set(near.map((s) => s.key));
    buildingStream.update([...near, ...ranked.filter((s) => !always.has(s.key))], warm);
  };
  const loadSquare = async (key: string, signal: AbortSignal, last: boolean) => {
    if (last && !requireSquares) {
      const rows = (await spareSquares()).rows.get(key);
      if (!rows) throw new Error(`${key} is missing.`);
      return rows;
    }
    const spot = squareByKey.get(key)!;
    return readSquare(await get<Rows>(`${within}/${key}.json`, undefined, { signal, integrity: spot.integrity }));
  };
  const mountSquare = (key: string, rows: Rows) => {
    const mounted = city.mountSquare(squareByKey.get(key)!, rows, opened && !still);
    held.set(key, { rows, mounted });
    heldVersion++;
    closeUp(rows);
    squaresChanged();
    return { bytes: mounted.bytes, dispose() {
      // Completed squares now belong to the whole map, instead of either loader.
      if (whole) return;
      held.delete(key);
      heldVersion++;
      dropCloseUp(rows);
      mounted.dispose();
      squaresChanged();
    } };
  };
  const whenSettled = (controller: Controller, showBaseAfter?: number) => new Promise<void>((resolve) => {
    const finish = () => { clearTimeout(timer); settled = () => {}; life.signal.removeEventListener("abort", finish); resolve(); };
    const timer = showBaseAfter ? setTimeout(finish, showBaseAfter) : undefined;
    settled = () => { if (!controller.status().pending.length) finish(); };
    if (gone()) finish();
    else { life.signal.addEventListener("abort", finish, { once: true }); settled(); }
  });
  const change = () => { settled(); checkLanding(); reportError(); wake(); };

  /** Keep the loaded squares and fetch only what is missing. This is for explicit completion and distant building links. */
  const complete = (): Promise<void> => {
    if (gone()) return Promise.reject(life.signal.reason);
    if (!buildingStream) return coming?.whole.then(() => {}) ?? Promise.resolve();
    return (completing ??= assembly.during(async () => {
      const current = buildingStream!;
      current.update(current.status().active.map((key) => ({ key, bytes: held.get(key)!.mounted.bytes })), []);
      const missing = spots!.filter((spot) => !held.has(spot.key)).map(({ key, bytes }) => ({ key, bytes: bytes ?? 6_000_000 }));
      const loader = stream({ budget: Infinity, requests: 6, load: loadSquare, mount: mountSquare, change });
      finishingStream = loader;
      const rebuilt: Mounted[] = [];
      try {
        loader.update(missing, []);
        await whenSettled(loader);
        life.signal.throwIfAborted();
        const failed = loader.status().failed;
        if (failed.length) {
          if (requireSquares) throw new Error("Some map squares could not be loaded.");
          const { rows } = await spareSquares();
          for (const key of failed) {
            life.signal.throwIfAborted();
            const piece = rows.get(key);
            if (!piece) throw new Error(`${key} is missing.`);
            rebuilt.push(mountSquare(key, piece));
            await breath();
          }
        }
        life.signal.throwIfAborted();
        if (held.size !== spots!.length) throw new Error("The complete map could not be loaded.");
        whole = true;
        buildingStream = null;
        current.dispose();
        shade();
      } catch (error) {
        for (const square of rebuilt) square.dispose();
        throw error;
      } finally {
        finishingStream = null;
        loader.dispose();
      }
    }, () => {
      if (!whole) {
        squaresChanged();
        updateDemand();
      }
      reportError();
      wake();
    }).finally(() => { completing = null; }));
  };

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
    pointerdown: (e: PointerEvent) => { if (vehicle?.frame) return; if (!fingers.size) walked = 0; else walked = 99; fingers.set(e.pointerId, [e.clientX, e.clientY]); began = [...fingers.values()]; doing = null; view.setPointerCapture(e.pointerId); view.style.cursor = "grabbing"; },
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
      // Pressed on another map, such as the last city, so it isn't a tap on this one.
      if (!fingers.has(e.pointerId)) return;
      lift(e);
      if (vehicle?.frame) return;
      view.style.cursor = "grab";
      // A drag never counts as a tap.
      if (walked > 8 || fingers.size || e.button) return;
      const name = idUnder(e, e.pointerType === "mouse" ? 2 : 9);
      if (name) return choose(name);
      const r = view.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      const hit = pick(ray.ray, solids())?.id ?? null;
      if (!hit && next) {
        // A tap on the city next door goes there first.
        const { origin: o, direction: d } = ray.ray, k = d.y < 0 ? (look.y - aloft - o.y) / d.y : 0, x = o.x + d.x * k, z = o.z + d.z * k;
        if (k > 0 && k < 6000 && next.owner(x, z)) { Object.assign(goal, { x, z }); return nudge(); }
      }
      choose(hit);
    },
    pointercancel: (e: PointerEvent) => lift(e),
    contextmenu: (e: Event) => e.preventDefault(),
    keydown: (e: KeyboardEvent) => {
      if (vehicle?.frame) return;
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
  view.addEventListener("wheel", (e) => { e.preventDefault(); if (vehicle?.frame) return; goal.distance *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035)); nudge(); }, { passive: false });
  const sizes = new ResizeObserver(() => { resize(); wake(); });
  sizes.observe(box);
  const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); else { cancelAnimationFrame(frame); frame = 0; } });
  watch.observe(box);
  resize();
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    entering++;
    cancelLanding();
    buildingStream?.dispose();
    finishingStream?.dispose();
    clearTimeout(shadeTimer);
    for (const { mounted } of held.values()) mounted.dispose();
    held.clear();
    coming?.stop();
    takeOff();
    person?.leave();
    vehicle?.remove();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    watch.disconnect();
    glow.removeFromParent();
    edge.removeFromParent();
    glow.geometry.dispose();
    glow.material.dispose();
    edge.geometry.dispose();
    edge.material.dispose();
    close?.dispose();
    next?.dispose();
    city.dispose();
    disposeRenderer();
  };
  try {
    if (streaming) {
      for (const step of city.first()) { step(); await breath(); life.signal.throwIfAborted(); }
      buildingStream = stream({ budget: city.closeUp.small ? 90_000_000 : 150_000_000, requests: 6, load: loadSquare, mount: mountSquare, change });
      aim();
      city.far.value = Math.max(hazeAt(cam.distance), air);
      updateDemand();
      // A stalled connection must not hold the usable ground map behind every retry.
      await whenSettled(buildingStream, 2500);
      life.signal.throwIfAborted();
      nameBusinesses();
      pinTour();
    } else {
      let shown = false, shadedAt = 0;
      const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const load = async (key: string) => {
        const first = early.get(key);
        early.delete(key);
        if (!local) for (const wait of [0, 1000, 3000]) {
          await pause(wait);
          try { return await (wait || !first ? get<Rows>(`${within}/${key}.json`) : first); } catch { life.signal.throwIfAborted(); }
        }
        const rows = (await localSquares()).rows.get(key);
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
      coming = bringIn({ spots: spots!, load, steps, small: (rows, small) => [...city.small(rows, small, !still), wake], first: city.first(), eye: () => eyeOf(goal, width, height), gone });
      await coming.opening;
      shown = true;
      shadedAt = performance.now();
      void coming.whole.then(() => { if (gone()) return; city.shade(); nameBusinesses(); pinTour(); wake(); });
    }
    life.signal.throwIfAborted();
    view.addEventListener("webglcontextrestored", () => { city.restore(renderer, wake); next?.restore(); wake(); });
    await city.load(renderer, () => { reportError(); wake(); }, breath);
    await breath();
    life.signal.throwIfAborted();
  } catch (error) {
    dispose();
    throw error;
  }
  opened = true;
  reportError();
  closeUp();
  void factsLoaded();
  wake();
  view.style.opacity = "1";
  if (next) setTimeout(() => void next.start(), initialPose ? 0 : 600);
  if (streaming) window.addEventListener("online", () => {
    // A failed key can be outside current demand but still blocked on the next visit.
    const buildingsRetried = buildingStream?.retry();
    const sceneryRetried = city.retryScenery();
    if (!buildingsRetried && !sceneryRetried) return;
    reportError();
    wake();
  }, { signal: life.signal });

  return {
    place, facts, edits, sights: parkSights,
    /** Load all building squares. Scenery still follows the camera. */
    complete,
    /** Which streamed squares are mounted, waiting, or need a retry. */
    tileStatus: () => buildingStream?.status() ?? null,
    /** Trees and aerial tiles currently held by the camera. */
    sceneryStatus: () => extras.scenery ? city.sceneryStatus() : null,
    terrainStatus: city.terrainStatus,
    retryTiles() {
      streetFailed = false;
      buildingStream?.retry();
      city.retryScenery();
      if (selectionFailed) select(selectionFailed, true, wantedTapped);
      retryStreet?.();
      reportError();
      wake();
    },
    zoom(by: number) { goal.distance *= by; nudge(); },
    turn() { goal.angle += Math.PI / 4; nudge(); },
    tilt() { goal.rise = goal.rise > 0.9 ? home.rise : goal.rise > 0.5 ? 1.3 : 0.7; nudge(); },
    reset() { focusHeight = undefined; framed = null; Object.assign(goal, home, { angle: home.angle + Math.round((goal.angle - home.angle) / (2 * Math.PI)) * 2 * Math.PI }); nudge(); },
    /** Positions the map camera immediately, so other views can follow the same pose. */
    setCamera(pose: CameraPose) {
      if (person || vehicle?.frame || gone()) return;
      const next = viewOf(place, pose);
      focusHeight = pose.height;
      Object.assign(goal, next);
      Object.assign(cam, next);
      aim();
      wake();
    },
    /** Where the view is and where it is going, so the map of the next city can go on from there. */
    gaze: () => { const to = ({ angle, rise, distance, x, z }: typeof goal) => ({ angle, rise, distance, at: [place.center[0] - z / 111320, place.center[1] + x / (111320 * Math.cos((place.center[0] * Math.PI) / 180))] as [number, number] }); return { cam: to(cam), goal: to(goal), lift: aloft }; },
    /** Goes on from the view of another map, without a jump. */
    adopt(from: Gaze) {
      for (const [mine, theirs] of [[cam, from.cam], [goal, from.goal]] as const) { const [x, y] = flat(theirs.at); Object.assign(mine, { angle: theirs.angle, rise: theirs.rise, distance: theirs.distance, x: x / 2, z: -y / 2 }); }
      aloft = from.lift;
      aim();
      wake();
    },
    /** Whether someone is dragging the map right now. */
    dragging: () => fingers.size > 0,
    /** Whether the cities next door that are in view have been drawn. */
    joined: () => next?.settled() ?? true,
    /** Moves the view to a latitude and longitude, from this many meters away. */
    goTo(at: [lat: number, lon: number], distance = 800) { const [x, y] = flat(at); Object.assign(goal, { x: x / 2, z: -y / 2, distance }); nudge(); },
    /** Highlights a building, or a peak or waterfall with a page, by its map id and moves to it. */
    select: (building: string | null) => select(building, true),
    /** Chooses whatever is at a spot on the screen, from -1 to 1 each way, while someone walks. It leaves them where they are. */
    tap(x: number, y: number) {
      const px = ((x + 1) / 2) * width, py = ((1 - y) / 2) * height, r = box.getBoundingClientRect();
      const name = idUnder({ clientX: r.left + px, clientY: r.top + py }, 6);
      if (name) return choose(name);
      const caster = new THREE.Raycaster();
      caster.setFromCamera(new THREE.Vector2(x, y), camera);
      // Buildings without a map id have nothing to tell, but they still stand in front of others.
      const hit = pick(caster.ray, [...solids(), ...(streaming ? mapWalls() : walls())], city.ground);
      choose(hit?.id || null);
    },
    /** Shows the stops of a tour as numbered pins. `seen` holds the ids already visited, and `aim` the one someone is on the way to, which shows its name. */
    tour(stops: Landmark[], seen: string[] = [], aim: string | null = null) {
      if (gone()) return;
      for (const [id, tag] of pins) if (!stops.some((m) => m.id === id)) { tag.node.remove(); tags.splice(tags.indexOf(tag), 1); pins.delete(id); }
      marks = stops; seenMarks = new Set(seen); aimed = aim;
      pinTour();
      wake();
    },
    /** Moves the view to a stop of the tour and leaves it for people to click. */
    show(stop: Landmark) {
      const s = parkSights[stop.id], at = s?.at ?? stop.at;
      if (!at || person || gone()) return;
      select(null);
      const [x, y] = flat(at), distance = s ? (s.kind === "peak" ? 2500 : s.kind === "fall" ? Math.min(2600, Math.max(900, (s.height ?? 0) * 3.2)) : 3200) : 0, mine = solids().filter((o) => o.id === stop.id);
      if (!mine.length) { Object.assign(goal, { x: x / 2, z: -y / 2, distance: distance || 480, ...(s && { angle: facing(x / 2, -y / 2, distance), rise: s.kind === "peak" ? 0.08 : s.kind === "fall" ? 0.16 : 0.4 }) }); return nudge(); }
      const box = mine.reduce((o, m) => o.union(m.box), new THREE.Box3()), size = box.getSize(new THREE.Vector3()).length(), c = box.getCenter(new THREE.Vector3()), far = Math.min(stop.shape ? 2400 : 1300, Math.max(260, size * (stop.shape ? 1.5 : 2.4)));
      Object.assign(goal, { x: c.x, z: c.z, distance: far, ...clearView(stop.id, mine, c, far) });
      focusHeight = undefined;
      const near = park ? Math.min(1, far / home.distance) : 1;
      framed = { aloft: (c.y - level(c.x, c.z, near)) / near, distance: far };
      nudge();
    },
    /** Flies the person roaming to a stop of the tour, close enough to count. It gives false if they take over or leave. */
    async fly(stop: Landmark) {
      const who = person;
      let way = who && !gone() ? approach(stop) : null;
      if (!who || !way) return false;
      // People who prefer less motion skip the long part of the flight.
      if (still && Math.hypot(who.at.x - way.cx, who.at.z - way.cz) > 1500 && (!await who.soar(way) || person !== who || gone())) return false;
      const over = () => clearOf(who.at.x, who.at.z, way!.x, way!.z, way!.high);
      // The highest ground on the way, so the whole flight is one arc.
      const peakOf = () => { let most = -Infinity; for (let k = 0; k <= 60; k++) most = Math.max(most, city.ground(who.at.x + (way!.x - who.at.x) * k / 60, who.at.z + (way!.z - who.at.z) * k / 60)); return most + 80; }, peak = peakOf();
      let known = partsOf(stop).length, top = over(), next = performance.now() + 400;
      const mine = bound = stop, trip = who.fly(() => {
        if (gone() || person !== who) return null;
        // The buildings near the stop arrive on the way.
        if (performance.now() > next) { next = performance.now() + 400; const now = partsOf(stop).length; if (now !== known) { known = now; way = approach(stop) ?? way; top = over(); } }
        const room = known ? THERE.building : parkSights[stop.id] ? THERE[parkSights[stop.id].kind] : THERE.building * 2;
        return { ...way!, over: top, peak, left: shortOf(stop, who.at) + room * 0.1 };
      });
      wake();
      const there = await trip;
      if (bound === mine) bound = null;
      if (there && person === who) steps = { who, at: who.at.clone(), from: who.at.clone(), off: true };
      return there && person === who && !gone();
    },
    /** Starts the tour over from where someone is, so what they are already next to doesn't count at once. */
    restart() { steps = null; },
    /** Opens the page of a stop while someone roams. */
    open(stop: Landmark) { select(stop.id, false, true); },
    /** The stops that the person roaming has reached, which can be two next to each other. Only moving there counts, not appearing beside them. */
    reached(stops: Landmark[]) {
      if (!person || gone()) { steps = null; return []; }
      const p = person.at;
      // Nobody steers this far between two looks, so the map took them there.
      if (steps?.who !== person || (!bound && steps.at.distanceTo(p) > 120)) steps = { who: person, at: p.clone(), from: p.clone(), off: false };
      steps.at.copy(p);
      steps.off ||= steps.from.distanceTo(p) > 40;
      return steps.off ? stops.filter((stop) => (!bound || bound.id === stop.id) && shortOf(stop, p) < 0) : [];
    },
    /** How far a spot is from the person roaming, in meters, and how far to turn for it, in degrees clockwise. */
    toward(at: [lat: number, lon: number]) {
      if (!person || gone()) return null;
      const [x, y] = flat(at), dx = x / 2 - person.at.x, dz = -y / 2 - person.at.z, turn = Math.atan2(dx, -dz) + person.facing();
      return { meters: Math.hypot(dx, dz), turn: (Math.atan2(Math.sin(turn), Math.cos(turn)) * 180) / Math.PI };
    },
    /** Tints every building by how much is known about it. */
    needsHelp(show: boolean) { city.setHelp(show); next?.setHelp(show); wake(); },
    /** Moves the sun, or brings out the moon and the city's lights. Places open in the afternoon. */
    time(t: Time) { city.setTime(t); next?.setTime(t); wake(); },
    weather(w: "rain" | "snow" | null) { city.setWeather(w); next?.setWeather(w); wake(); },
    /** Draw an externally simulated vehicle. The caller supplies every position and decides when to move. */
    async attachVehicle(url: string, mountRoad: (scene: THREE.Scene, center: [number, number]) => () => void) {
      if (gone() || vehicle || loadingVehicle || person || enteringStreet) throw new Error("A street view is already in use.");
      loadingVehicle = true;
      let assetURL: string | undefined, car: import("./explore/car.ts").Car | undefined, unmountRoad: (() => void) | undefined;
      try {
        const signal = AbortSignal.any([life.signal, AbortSignal.timeout(20_000)]);
        const [{ loadCar }, asset] = await Promise.all([import("./explore/car.ts"), fetch(url, { signal }).then(async (response) => {
          if (!response.ok) throw new Error(`${url} could not be loaded (${response.status})`);
          return response.blob();
        })]);
        life.signal.throwIfAborted();
        assetURL = URL.createObjectURL(asset);
        creatingVehicle = true;
        car = await loadCar(assetURL, renderer, city.light, "#dc381f");
        life.signal.throwIfAborted();
        const coupe = car;
        unmountRoad = mountRoad(city.scene, [...place.center]);
        life.signal.throwIfAborted();
        const state = {
          frame: null as VehicleFrame | null,
          remove() {
            if (vehicle !== state) return;
            vehicle = null;
            try { unmountRoad?.(); } finally {
              coupe.dispose();
              if (!gone()) {
                city.cancelTreesPrep();
                city.close(false);
                if (state.frame) {
                  Object.assign(goal, { x: state.frame.x, z: state.frame.z });
                  limit();
                  Object.assign(cam, goal);
                }
                resize();
                wake();
              }
            }
          },
        };
        traffic = city.scene.children.find((child): child is THREE.InstancedMesh =>
          child instanceof THREE.InstancedMesh && child.material instanceof THREE.ShaderMaterial && child.material.vertexShader === carVertex);
        coupe.group.visible = coupe.jets.visible = false;
        city.scene.add(coupe.group, coupe.jets);
        vehicle = state;
        return {
          pose(pose: VehiclePose) {
            if (vehicle !== state || gone()) return;
            const first = !state.frame, ride = vehicleFrame(place.center, pose);
            state.frame = ride;
            if (first) {
              city.close(true);
              coupe.group.visible = coupe.jets.visible = true;
              resize();
            }
            coupe.pose(pose.dt, { x: ride.x, y: ride.y, z: ride.z, heading: ride.heading, slope: ride.slope, speed: pose.speed, wheel: pose.wheel, high: 0, air: false, hovering: false, boost: false, rising: 0 });
            chase(ride);
            updateDemand();
            wake();
          },
          ready() {
            const ride = state.frame;
            return Boolean(ride && vehicle === state && !gone() && !assembly.assembling && !coming?.busy()
              && Math.max(Math.abs(ride.x), Math.abs(ride.z)) <= place.reach && safety(ride.x, ride.z));
          },
          remove: state.remove,
        };
      } catch (error) {
        try { unmountRoad?.(); } finally { car?.dispose(); }
        throw error;
      } finally {
        if (assetURL !== undefined) URL.revokeObjectURL(assetURL);
        creatingVehicle = loadingVehicle = false;
        if (rendererClosing) disposeRenderer();
      }
    },
    /** Puts a person in the city, on the street nearest to a spot, to the place's own starting spot, or to the middle of the view if someone has moved it. Facing is a compass direction in degrees. With a stop of the tour, they start in the air a short flight from it. */
    async explore(folder: string, avatar: string, at?: [lat: number, lon: number], facing = 0, stop?: Landmark) {
      if (person || enteringStreet || vehicle || loadingVehicle || gone()) return null;
      const request = ++entering, cancelled = () => gone() || entering !== request;
      enteringStreet = true;
      try {
        const [{ explorer }] = await Promise.all([import("./explore/index.ts"), streaming ? undefined : complete()]);
        if (cancelled()) return null;
        const own = !at && place.walk && Math.hypot(goal.x - home.x, goal.z - home.z) < 1 ? place.walk : null, start = at ?? own?.at, spot = start && flat(start), way = own?.facing ?? facing;
        select(null);
        const high = stop && approach(stop);
        const next = await explorer({ tunnels: data.hills?.tunnels, pits: data.hills?.pits, city, renderer, solids: streaming ? [] : walls(), street: streaming ? streetLoading : undefined, cancelled, decks: data.decks ?? [], green: data.green, roads: data.roads, reach: place.reach, highest: highestOf(data.hills), left: drivesLeft(place.id), shops: (shops ??= get<ShopFile | null>("street.json", null).catch(() => null)), spot: (a) => { const [x, y] = flat(a); return [x / 2, -y / 2]; } }, folder, avatar, high ? { ...high, exact: true } : spot ? { x: spot[0] / 2, z: -spot[1] / 2, facing: (-way * Math.PI) / 180, exact: Boolean(own), rise: own?.rise } : { x: goal.x, z: goal.z, facing: goal.angle });
        if (cancelled()) { next?.leave(); return null; }
        if (!next) return null;
        person = next;
        city.close(true);
        resize(); wake();
        return person;
      } finally {
        if (entering === request) enteringStreet = false;
      }
    },
    /** Shows the city in a headset, for whoever is roaming. Call it right from a click, because browsers ask for one. `help` names the controls, and `ended` is told when they take it off. It gives false when it didn't start. */
    async wear(help: string, ended: () => void) {
      if (!person || worn || gone() || !navigator.xr) return false;
      const session = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "layers"] }), who = person;
      if (!who || worn || gone()) { await session.end().catch(() => {}); return false; }
      worn = session;
      cancelAnimationFrame(frame); frame = 0;
      session.addEventListener("end", () => {
        // After three.js has given the page its own size back.
        setTimeout(() => {
          if (worn !== session) return;
          if (headset) takeOff();
          worn = null;
          if (!gone()) { resize(); wake(); }
          ended();
        }, 0);
      });
      try {
        const { wear: put } = await import("./explore/vr.ts"), made = await put({ session, renderer, scene: city.scene, camera, person: who, help });
        // They left the street, or took it off, while it was getting ready.
        if (person !== who || worn !== session || gone()) { made.remove(); await session.end().catch(() => {}); return false; }
        headset = made;
        before = performance.now();
        renderer.xr.setAnimationLoop(() => { if (person && headset) draw(performance.now()); });
        return true;
      } catch (error) {
        renderer.xr.enabled = false;
        await session.end().catch(() => {});
        throw error;
      }
    },
    /** Takes the headset off from the page. */
    unwear() { if (headset) takeOff(); },
    /** Draws a small map of the same city on a canvas while someone walks. A click on it takes them there. */
    async map(canvas: HTMLCanvasElement, onGo?: () => void, /** Cities someone can go on to, named at the edge of the large map. */ next: { id: string; name: string; center: [number, number] }[] = [], /** Goes to another map: a city, or a spot past the edge of this one. */ onLeave?: (at: [lat: number, lon: number], city?: string) => void): Promise<SmallMap | null> {
      const { smallMap } = await import("./explore/map.ts"), who = person;
      if (!who || gone()) return null;
      return smallMap(canvas, data, streaming ? walls : walls(), (b) => ({ name: edits.buildings[b]?.name ?? facts[b]?.name, known: Boolean(facts[b]?.wikidata) }), place.reach, {
        at: who.at, facing: who.facing,
        leave(x, z, city) { if (person === who && !gone()) onLeave?.([place.center[0] - z / 111320, place.center[1] + x / (111320 * Math.cos((place.center[0] * Math.PI) / 180))], city); },
        go(x, z) {
          const go = () => {
            if (person !== who || gone()) return;
            retryStreet = null;
            void who.go(x, z).then((arrived) => {
              if (person !== who || gone()) return;
              if (!arrived) { if (streetFailed) retryStreet = go; return; }
              // A short fade, so the new street doesn't jump into view.
              if (!still) view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
              onGo?.();
            });
          };
          go();
        },
      }, next.map(({ id, name, center }) => { const [x, y] = flat(center); return { id, name, x: x / 2, y: -y / 2 }; }));
    },
    /** Pause hidden maps. Keep the other side of this crossing for a return trip. */
    rest(on: boolean, keep?: string) {
      if (resting === on) return;
      resting = on;
      if (on) {
        next?.park(keep);
        cancelAnimationFrame(frame); frame = 0;
      } else if (person && !gone()) {
        // Paint the transferred camera before the layer is revealed. No time
        // elapsed in this map while it was parked at its starting position.
        view.style.transition = "none";
        before = performance.now();
        draw(before);
      } else wake();
    },
    /** The person as another map needs them: where they are on Earth, and everything they are doing. */
    pass(): (Omit<Passing, "x" | "z"> & { at: [lat: number, lon: number] }) | null {
      // With a headset on, people stay in this map.
      if (!person || worn || gone()) return null;
      const { x, z, ...rest } = person.pass(), low = zeroOf(data.hills, place);
      return { ...rest, y: rest.y + low, from: rest.from + low, at: [place.center[0] - z / 111320, place.center[1] + x / (111320 * Math.cos((place.center[0] * Math.PI) / 180))] };
    },
    /** The person roaming here, if there is one. */
    walker: () => person,
    /** What other people at this map see of the person: where they are on Earth, and how they get around. */
    presence(): Presence | null {
      const p = this.pass();
      return p && { lat: p.at[0], lon: p.at[1], y: p.y, turn: p.turn, air: p.air, hover: p.air && p.pack, way: p.way, coat: p.coat };
    },
    /** Shows another person who roams this map, or moves them. `car` is the file of the car. */
    meet(id: string, avatar: string, { lat, lon, y, ...how }: Presence, car: string, name = "") {
      const [e, n] = flat([lat, lon]);
      person?.meet(id, avatar, { ...how, x: e / 2, y: y - zeroOf(data.hills, place), z: -n / 2 }, car, name);
    },
    /** Puts the person on the street nearest to a spot. */
    async visit(at: [lat: number, lon: number]) {
      const [x, y] = flat(at), done = await person?.go(x / 2, -y / 2);
      wake();
      return Boolean(done);
    },
    /** The same traffic appears in the neighbor's picture and in its own map. */
    traffic(id: string) { return id === place.id ? city.trafficState : next?.traffic(id); },
    /** Puts the person already waiting in this map exactly where they were in another one. */
    take({ at, ...rest }: Omit<Passing, "x" | "z"> & { at: [lat: number, lon: number] }, from?: { place: Place; traffic(id: string): Car[] | undefined }) {
      if (from) {
        const ahead = from.traffic(place.id), behind = from.traffic(from.place.id);
        if (ahead) city.resumeTraffic(ahead);
        if (behind) next?.resumeTraffic(from.place.id, behind);
      }
      const [x, y] = flat(at), low = zeroOf(data.hills, place);
      person?.take({ ...rest, x: x / 2, z: -y / 2, y: rest.y - low, from: rest.from - low });
      wake();
    },
    /** Goes back to the map, above where the person was. */
    leave() {
      entering++;
      enteringStreet = false;
      retryStreet = null;
      streetFailed = false;
      cancelLanding();
      reportError();
      if (!person) { wake(); return; }
      collisionSquares = [];
      collisionSolids = [];
      Object.assign(goal, { x: person.at.x, z: person.at.z });
      takeOff();
      person.leave(); person = null;
      city.close(false);
      resize(); wake();
    },
    remove() { life.abort(); dispose(); },
  };
}
