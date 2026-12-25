import * as THREE from "three";
import type { SceneData } from "./build.ts";
import type { Scenery } from "./scenery.ts";
import type { Model } from "./models.ts";
import type { Part } from "./parts.ts";
import { pitched } from "./parts.ts";
import { tileOf } from "./grid.ts";
import { type Heavy, lighten } from "./heavy.ts";

/** What one square of the map holds. A building's number decides its colors and windows, so it stays the same whichever square it is in. */
export type Rows = { b: [number: number, id: string | 0, height: number, ...ring: number[]][]; p: Part[]; /** Buildings that were given a pitched roof. */ t: Part[]; /** Light landmarks, each with its place in the whole list. */ m?: [number: number, model: Model][]; /** Contributed buildings that are here in their simple version. All of their detail is in a file of its own. */ x?: Heavy[]; /** Its smallest pieces are in a file of their own, `<key>-small`, which loads after the first view. */ s?: true; /** How much is known about each building, where that is more than nothing. */ k?: Record<string, number> };
/** Where a square is: its name, which is its tile on the web map grid as `zoom_x_y`, then west, south, east and north in half meters, then how high it reaches in meters. `d` and `o` list its raised roads and their posts. */
export type Spot = { key: string; box: [number, number, number, number]; high: number; d?: number[]; o?: number[]; integrity?: string; bytes?: number };
export type Squares = { /** Changes whenever the map does, so an old and a new file are never mixed. */ made: string; spots: Spot[]; /** `base-packed.json` holds the same map in a smaller file. See pack.ts. */ packed?: boolean; stream?: boolean; scenery?: Scenery; baseIntegrity?: string; sceneIntegrity?: string };

/** The zoom of the widest and the narrowest square, and how many numbers one may hold before it is divided. At 40 degrees north these are about 3.7 km and 470 m wide. */
const WIDEST = 13, NARROWEST = 16, MOST = 60_000;
const STREAM_NARROWEST = 17, STREAM_MOST = 30_000;

/** The number of every building in the list. `gone` holds the ones that were taken out. */
export function numbersOf(count: number, gone: number[] = []) {
  const out: number[] = [];
  for (let nth = 0, before = 0; nth < count; nth++) {
    while (before < gone.length && gone[before] <= nth + before) before++;
    out.push(nth + before);
  }
  return out;
}

/** Divides a map into squares, so the ones in view can load first. They are tiles of the standard web map grid, so a spot has the same square on every map it is on. Busy areas get smaller squares. What is left over, such as streets and water, stays in `base`. */
export function cut(data: SceneData, center: [lat: number, lon: number], tiles?: string[], known: (id: string | 0) => number = () => 0, stream = false): { base: SceneData; spots: Spot[]; rows: Map<string, Rows>; /** The detailed buildings, by map id. */ details: Map<string, Part[]> } {
  const light = lighten(data.parts ?? []);
  const { flat, tiled } = tiles ? pitched(data.buildings, tiles) : { flat: data.buildings, tiled: [] as Part[] }, numbers = numbersOf(flat.length, data.gone);
  type Thing = { /** Its tile at the narrowest zoom. */ x: number; y: number; size: number; box: [number, number, number, number]; high: number; put: (rows: Rows, spot: Spot) => void };
  const things: Thing[] = [], finest = stream ? STREAM_NARROWEST : NARROWEST, wide = 111320 * 2 * Math.cos((center[0] * Math.PI) / 180);
  const add = (list: number[], step: number, high: number, size: number, put: Thing["put"]) => {
    const box: Thing["box"] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 1 < list.length; i += step) { box[0] = Math.min(box[0], list[i]); box[1] = Math.min(box[1], list[i + 1]); box[2] = Math.max(box[2], list[i]); box[3] = Math.max(box[3], list[i + 1]); }
    const [x, y] = tileOf([center[0] + (box[1] + box[3]) / 2 / (111320 * 2), center[1] + (box[0] + box[2]) / 2 / wide], finest);
    things.push({ x, y, size, box, high, put });
  };
  flat.forEach(([id, height, ...ring], i) => add(ring, 2, height / 2, ring.length + 8, (r) => r.b.push([numbers[i], id, height, ...ring])));
  // Sections of one building stay together, because they share its footing.
  for (const [list, into] of [[light.parts, "p"], [tiled, "t"]] as const) {
    const groups = new Map<number, Part[]>();
    for (const p of list) { const g = groups.get(p[8]); if (g) g.push(p); else groups.set(p[8], [p]); }
    for (const g of groups.values()) add(g.flatMap((p) => p.slice(10) as number[]), 2, Math.max(...g.map((p) => p[0])) / 2, g.reduce((n, p) => n + p.length * (stream && p[2] === 2 ? 8 : 2), 0), (r) => { r[into].push(...g); const own = into === "p" && light.details.get(g[0][8]); if (own) (r.x ??= []).push([g[0][8], own.id, own.triangles]); });
  }
  (data.decks ?? []).forEach(([width, ...line], i) => {
    let size = line.length * 2;
    // Raised road edges may add low walls every 12 meters, regardless of how few points the road has.
    if (stream && width >= 2) for (let j = 3; j < line.length; j += 3) {
      size += 8 * Math.max(1, Math.ceil(Math.hypot(line[j] - line[j - 3], line[j + 1] - line[j - 2], line[j + 2] - line[j - 1]) / 24));
    }
    add(line, 3, Math.max(0, ...line.filter((_, k) => k % 3 === 2)) / 2, size, (_, s) => (s.d ??= []).push(i));
  });
  (data.posts ?? []).forEach((post, i) => add(post.slice(0, 2), 2, post[2] / 2, 12, (_, s) => (s.o ??= []).push(i)));

  (data.models ?? []).forEach((m, i) => {
    // Its corners are changes from the one before, in decimeters.
    const line: number[] = [], sum = [0, 0, 0];
    for (let k = 0; k < m.corners.length; k += 3) { for (const j of [0, 1, 2]) sum[j] += m.corners[k + j]; line.push(sum[0] / 5, sum[2] / 5, sum[1] / 5); }
    add(line, 3, Math.max(0, ...line.filter((_, k) => k % 3 === 2)) / 2, m.corners.length + m.faces.reduce((n, f) => n + f.length, 0), (r) => (r.m ??= []).push([i, m]));
  });

  const spots: Spot[] = [], rows = new Map<string, Rows>();
  const divide = (list: Thing[], zoom: number, x: number, y: number) => {
    if (!list.length) return;
    const total = list.reduce((n, t) => n + t.size, 0);
    if (zoom < finest && total > (stream ? STREAM_MOST : MOST)) {
      const down = 2 ** (finest - zoom - 1);
      for (const i of [0, 1]) for (const j of [0, 1]) divide(list.filter((t) => Math.floor(t.x / down) === x * 2 + i && Math.floor(t.y / down) === y * 2 + j), zoom + 1, x * 2 + i, y * 2 + j);
      return;
    }
    const spot: Spot = { key: `${zoom}_${x}_${y}`, box: [Infinity, Infinity, -Infinity, -Infinity], high: 0 }, own: Rows = { b: [], p: [], t: [] };
    // Budget from shape sizes with padding for generated corners. Measure compact buffers if this estimate gets too loose.
    if (stream) spot.bytes = total * 176;
    for (const t of list) {
      t.put(own, spot);
      spot.box = [Math.min(spot.box[0], t.box[0]), Math.min(spot.box[1], t.box[1]), Math.max(spot.box[2], t.box[2]), Math.max(spot.box[3], t.box[3])];
      spot.high = Math.ceil(Math.max(spot.high, t.high));
    }
    for (const id of [...own.b.map((r) => r[1]), ...own.p.map((r) => r[9]), ...own.t.map((r) => r[9]), ...(own.m ?? []).map(([, m]) => m.id ?? 0)]) { const k = known(id); if (k) (own.k ??= {})[id] = k; }
    spots.push(spot);
    rows.set(spot.key, own);
  };
  const widest = new Map<string, Thing[]>(), down = 2 ** (finest - WIDEST);
  for (const t of things) { const k = `${Math.floor(t.x / down)},${Math.floor(t.y / down)}`, l = widest.get(k); if (l) l.push(t); else widest.set(k, [t]); }
  for (const [k, list] of widest) { const [x, y] = k.split(",").map(Number); divide(list, WIDEST, x, y); }
  const { gone: _, ...rest } = data;
  return { base: { ...rest, buildings: [], parts: [], models: [] }, spots, rows, details: new Map([...light.details.values()].map((d) => [d.id, d.parts])) };
}

/** The buildings of a square as the whole map lists them, for finding what someone tapped. */
export const listed = ({ b, p, t, m }: Rows): Pick<SceneData, "buildings" | "parts" | "models"> => ({
  buildings: [...b.map(([, ...rest]) => rest as SceneData["buildings"][number]), ...t.map((r) => [r[9], r[0] - r[3], ...(r.slice(10) as number[])] as SceneData["buildings"][number])],
  parts: p,
  models: m?.map(([, own]) => own),
});

type Eye = { /** Where the camera is and which way it looks, in the scene's meters and radians. */ x: number; z: number; angle: number; /** Half of how wide it sees, in radians. */ half: number };
/** How soon a square is needed: under 0 when it is in view or close by, nearest first. */
export function turnOf({ box }: Spot, { x, z, angle, half }: Eye) {
  const cx = (box[0] + box[2]) / 4, cz = -(box[1] + box[3]) / 4, round = Math.hypot(box[2] - box[0], box[3] - box[1]) / 4, dx = cx - x, dz = cz - z, away = Math.hypot(dx, dz);
  // The camera looks from its place toward the middle of the view, so straight ahead is against `angle`.
  const off = Math.abs(THREE.MathUtils.euclideanModulo(Math.atan2(-dx, -dz) - angle + Math.PI, Math.PI * 2) - Math.PI);
  const seen = away < round + 400 || off < half + Math.asin(Math.min(1, round / away));
  return seen ? away - 1e6 : away;
}

type Loading = { spots: Spot[]; load: (key: string) => Promise<Rows>; /** What to do with a square, in short steps. */ steps: (spot: Spot, rows: Rows) => (() => void)[]; /** What to do with its small pieces. */ small?: (rows: Rows, small: Rows) => (() => void)[]; /** What to build before any square. */ first?: (() => void)[]; eye: () => Eye; /** Whether the map was closed. */ gone?: () => boolean };
/** Brings in the squares, those in view first. `opening` settles when the first view is whole, and `whole` when the map is. */
export function bringIn({ spots, load, steps, small, first = [], eye, gone: closed = () => false }: Loading) {
  const waiting = new Set(spots), coming = new Map<Spot, Promise<Rows | null>>();
  let stopped = false, running = true, opened = false;
  const over = () => stopped || closed();
  const next = () => { const from = eye(); return [...waiting].map((s) => [turnOf(s, from), s] as const).sort((a, b) => a[0] - b[0]); };
  const fetchAhead = (list: (readonly [number, Spot])[], most: number) => { for (const [, s] of list.slice(0, most)) if (!coming.has(s)) coming.set(s, load(s.key).catch(() => null)); };
  // Short steps run together. A message comes back sooner than a timer, which browsers hold for at least 4 ms.
  const bell = new MessageChannel();
  let since = performance.now(), ring = () => {};
  bell.port1.onmessage = () => ring();
  const breathe = async (most: number) => {
    if (performance.now() - since < most) return;
    await new Promise<void>((r) => { ring = r; bell.port2.postMessage(0); });
    since = performance.now();
  };
  const missed: Spot[] = [], late: [Spot, Rows][] = [];
  const one = async ([, spot]: readonly [number, Spot]) => {
    waiting.delete(spot);
    const rows = await coming.get(spot)!;
    coming.delete(spot);
    if (over()) return;
    if (!rows) return void missed.push(spot);
    for (const step of steps(spot, rows)) { if (over()) return; step(); await breathe(running && opened ? 6 : 30); }
    if (rows.s && small) late.push([spot, rows]);
  };
  const finish = async ([spot, rows]: [Spot, Rows]) => {
    // Without this file the houses only miss their panes.
    const own = await load(`${spot.key}-small`).catch(() => null);
    if (own) for (const step of small!(rows, own)) { if (over()) return; step(); await breathe(6); }
  };
  const open = async () => {
    const seen = next().filter(([turn]) => turn < 0);
    fetchAhead(seen, seen.length);
    for (const step of first) { if (over()) return; step(); await breathe(30); }
    for (const s of seen) if (!over()) await one(s);
  };
  const opening = open();
  const whole = opening.then(async () => {
    opened = true;
    while ((late.length || waiting.size) && !over()) {
      if (late.length) { await finish(late.shift()!); continue; }
      const list = next(); fetchAhead(list, 6); await one(list[0]);
    }
    running = false;
    bell.port1.close();
    return missed;
  });
  return { opening, whole, busy: () => running, stop() { stopped = true; } };
}
