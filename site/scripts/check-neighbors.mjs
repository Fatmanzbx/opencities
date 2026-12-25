// Compares every two maps that overlap: the ground, the bridges and the wide roads should line up, so roaming from one to the other is smooth.
// npm run neighbors                 every pair
// npm run neighbors -- us/camden    only the pairs with this place
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { zeroOf } from "../../packages/opencities/src/engine/sea.mjs";

const METERS = 111320, SPOTS = 40, CLEAR = 3;
/** How far apart two maps may be, in meters, and how much of the wide roads must be on both. */
export const LIMITS = { ground: 3, bridges: 2, roads: 0.8 };
/** Pairs whose bridges are off for a known reason, and how far at most. They are shown, and fail only if they get worse. */
const KNOWN = {
  "connector/bay-bridge + us/san-francisco": { bridges: 3, why: "San Francisco draws the Bay Bridge up to 8 m from its surveyed height" },
  "connector/bay-bridge + us/oakland": { bridges: 4, why: "Oakland's raised roads come from a laser scan, and the bridge map estimates them" },
};

const middle = (list) => (list.length ? list.sort((a, b) => a - b)[list.length >> 1] : null);
const wide = (lat) => METERS * Math.cos((lat * Math.PI) / 180);

/** A map's ground, bridges and roads at any latitude and longitude. */
export function surveyOf(place, scene) {
  const { center: [lat, lon], reach } = place, low = zeroOf(scene.hills, place);
  const w = wide(lat), to = ([a, b]) => [(b - lon) * w, (a - lat) * METERS], from = ([x, y]) => [lat + y / METERS, lon + x / w];
  let ground = () => low;
  if (scene.hills) {
    const { half, across, steps } = scene.hills, cell = (2 * half) / (across - 1), heights = new Float64Array(across * across);
    let h = 0;
    for (let i = 0; i < heights.length; i++) heights[i] = (h += steps[i]) / 10;
    ground = ([x, y]) => {
      const i = Math.max(0, Math.min(across - 2, Math.floor((x + half) / cell))), j = Math.max(0, Math.min(across - 2, Math.floor((half - y) / cell))), u = Math.min(1, Math.max(0, (x + half) / cell - i)), v = Math.min(1, Math.max(0, (half - y) / cell - j)), at = (a, b) => heights[b * across + a];
      return low + (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  }
  const cells = { roads: new Map(), decks: new Map() }, SIZE = 64;
  const lines = { roads: scene.roads.map(([width, ...l]) => ({ width, points: Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2] / 2, l[i * 2 + 1] / 2, 0]) })), decks: (scene.decks ?? []).filter(([width]) => width >= 6).map(([width, ...l]) => ({ width, points: Array.from({ length: l.length / 3 }, (_, i) => [l[i * 3] / 2, l[i * 3 + 1] / 2, l[i * 3 + 2] / 2 + low]) })) };
  for (const kind of ["roads", "decks"]) for (const { width, points } of lines[kind]) for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], r = width / 2 + 8;
    for (let p = Math.floor((Math.min(a[0], b[0]) - r) / SIZE); p <= Math.floor((Math.max(a[0], b[0]) + r) / SIZE); p++) for (let q = Math.floor((Math.min(a[1], b[1]) - r) / SIZE); q <= Math.floor((Math.max(a[1], b[1]) + r) / SIZE); q++) { const k = `${p},${q}`, l = cells[kind].get(k); if (l) l.push([a, b, width]); else cells[kind].set(k, [[a, b, width]]); }
  }
  /** The height of each road of a kind that passes within a few meters. */
  const near = (kind, [x, y], slack) => (cells[kind].get(`${Math.floor(x / SIZE)},${Math.floor(y / SIZE)}`) ?? []).flatMap(([a, b, width]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) <= width / 2 + slack ? [a[2] + (b[2] - a[2]) * t] : [];
  });
  return { reach, to, from, ground, near, lines, holds: ([x, y], edge = 60) => Math.max(Math.abs(x), Math.abs(y)) < reach - edge };
}

/** Differences between two maps where both have something, in meters. */
export function compare(a, b) {
  const ground = [], bridges = [];
  let roads = 0, both = 0;
  for (let i = 0; i < SPOTS; i++) for (let j = 0; j < SPOTS; j++) {
    const p = [((i + 0.5) / SPOTS - 0.5) * 2 * a.reach, ((j + 0.5) / SPOTS - 0.5) * 2 * a.reach], q = b.to(a.from(p));
    if (a.holds(p) && b.holds(q)) ground.push(Math.abs(a.ground(p) - b.ground(q)));
  }
  const walk = (one, other, kind, least, each) => {
    for (const { width, points } of one.lines[kind]) if (width >= least) for (let i = 1; i < points.length; i++) {
      const [s, e] = [points[i - 1], points[i]], n = Math.max(1, Math.round(Math.hypot(e[0] - s[0], e[1] - s[1]) / 40));
      for (let k = 0; k < n; k++) { const p = s.map((v, c) => v + ((e[c] - v) * (k + 0.5)) / n), q = other.to(one.from(p)); if (one.holds(p) && other.holds(q)) each(p, q); }
    }
  };
  for (const [one, other] of [[a, b], [b, a]]) {
    walk(one, other, "decks", 6, (p, q) => {
      const there = other.near("decks", q, 0);
      if (p[2] - one.ground(p) > CLEAR && there.length) bridges.push(Math.min(...there.map((h) => Math.abs(h - p[2]))));
    });
    walk(one, other, "roads", 12, (p, q) => { both++; if (other.near("roads", q, 6).length || other.near("decks", q, 6).length) roads++; });
  }
  return { ground: middle(ground), bridges: bridges.length >= 10 ? middle(bridges) : null, roads: both >= 20 ? roads / both : null };
}

/** The viewer draws the three closest neighbors at once (`MOST` in engine/beside.ts), from up to about this far away in an ordinary view. */
export const DRAWN = 3, SEEN = 3000;
/** The most neighbors that can be close to one spot of a map, and where. More than `DRAWN` means the farthest may be left out there. */
export function crowd({ center: [lat, lon], reach }, others) {
  const w = wide(lat), boxes = others.map(({ id, center, reach: r }) => ({ id, x: (center[1] - lon) * w, y: (center[0] - lat) * METERS, r }));
  let most = { near: [], at: [lat, lon] };
  for (let i = 0; i <= SPOTS; i++) for (let j = 0; j <= SPOTS; j++) {
    const x = (i / SPOTS - 0.5) * 2 * reach, y = (j / SPOTS - 0.5) * 2 * reach;
    const near = boxes.map((b) => ({ id: b.id, away: Math.max(0, Math.hypot(Math.max(0, Math.abs(x - b.x) - b.r), Math.max(0, Math.abs(y - b.y) - b.r))) })).filter((b) => b.away < SEEN);
    if (near.length > most.near.length) most = { near: near.sort((a, b) => a.away - b.away).map((b) => b.id), at: [lat + y / METERS, lon + x / w] };
  }
  return most;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../.."), only = process.argv[2]?.replace(/^places\/|\/$/g, ""), json = (f) => JSON.parse(readFileSync(f, "utf8"));
  const dirs = (p) => readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  const maps = [...dirs(join(root, "places")).flatMap((c) => dirs(join(root, "places", c)).map((n) => [`${c}/${n}`, join(root, "places", c, n)])), ...Object.entries(json(join(root, "examples/links.json"))).map(([id, f]) => [id, join(root, f)])]
    .filter(([, folder]) => existsSync(join(folder, "place.json"))).map(([id, folder]) => ({ id, folder, place: json(join(folder, "place.json")) }));
  const touch = ({ place: a }, { place: b }) => { const both = a.reach + b.reach; return Math.abs(a.center[0] - b.center[0]) * METERS < both && Math.abs(a.center[1] - b.center[1]) * wide(a.center[0]) < both; };
  const read = (m) => (m.survey ??= surveyOf(m.place, json(join(m.folder, "scene.json"))));
  let pairs = 0;
  maps.sort((a, b) => a.id.localeCompare(b.id));
  for (const [i, a] of maps.entries()) for (const b of maps.slice(i + 1)) {
    if (!touch(a, b) || (only && a.id !== only && b.id !== only)) continue;
    pairs++;
    const { ground, bridges, roads } = compare(read(a), read(b)), name = `${a.id} + ${b.id}`, bad = [];
    if (ground > LIMITS.ground) bad.push("the ground is at different heights");
    if (bridges > LIMITS.bridges) bad.push("bridges are at different heights");
    if (roads !== null && roads < LIMITS.roads) bad.push("wide roads don't line up");
    const known = bad.length === 1 && bridges > LIMITS.bridges && bridges <= KNOWN[name]?.bridges ? KNOWN[name].why : null;
    console.log(`${bad.length ? (known ? "!" : "✗") : "✓"} ${name}: ground ${ground?.toFixed(1) ?? "-"} m apart, bridges ${bridges?.toFixed(1) ?? "none shared"}${bridges === null ? "" : " m apart"}, wide roads ${roads === null ? "none shared" : `${Math.round(roads * 100)}% on both`}${bad.length ? `. ${known ? `Known: ${known}` : bad.join(", ")}` : ""}`);
    if (bad.length && !known) process.exitCode = 1;
  }
  for (const m of maps) {
    if (only && m.id !== only) continue;
    const { near, at } = crowd(m.place, maps.filter((o) => o !== m && touch(m, o)).map((o) => ({ id: o.id, center: o.place.center, reach: o.place.reach })));
    if (near.length > DRAWN) console.log(`! ${m.id}: ${near.length} neighbors are close to ${at.map((n) => n.toFixed(4)).join(", ")}, and the map draws ${DRAWN} at once. ${near.slice(DRAWN).join(" and ")} may be left out there until someone comes closer.`);
  }
  console.log(pairs ? `${pairs} pairs of neighbors.` : "No neighbors overlap here.");
}
