// Works out a place's roads again, for places built before their heights were, or when the map changes. Everything else stays as it is.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { groundFrom, knownBridges } from "./bridges.mjs";
import { readExtract } from "./extract.mjs";
import { boxOf, inside, project, simplify } from "./geo.mjs";
import { heightsAlong, heldBy, isOpen, roadsOver } from "./models.mjs";
import { overpass, RECENT } from "./net.mjs";
import { layOut, levels, ROADS } from "./roads.mjs";
import { clipLine } from "./shapes.mjs";

const pairs = (f) => Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2], f[i * 2 + 1]]);

/** Reads roads from a downloaded map file instead of asking the free service. */
export const roadsIn = (file) => async (query, filter, box) => readExtract(file, [[filter]], box)[0];

export async function refreshRoads(folder, say = () => {}, read = (q) => overpass(q, { maxAge: RECENT })) {
  const place = JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), scene = JSON.parse(readFileSync(join(folder, "scene.json"), "utf8"));
  if (place.kind !== "city") throw new Error("Only a city's roads can be read again.");
  const p = project(place.center), k = place.reach * 2.2, a = p.from([-k, -k]), b = p.from([k, k]);
  const kept = (kind) => { const from = join(folder, kind); return existsSync(from) ? readdirSync(from).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(from, f), "utf8"))) : []; };
  const written = [...kept("bridges"), ...roadsOver(kept("models"))];
  const known = knownBridges(written, p);
  const filter = `way["highway"~"^(${Object.keys(ROADS).join("|")})$"]`, box = [a.lat, a.lon, b.lat, b.lon];
  const ways = (await read(`[out:json][timeout:180][maxsize:1000000000];${filter}(${box.map((n) => n.toFixed(5)).join(",")});out body geom;`, filter, box)).filter((w) => isOpen(w, known, p) && w.tags.area !== "yes");
  // Heights from a scan are better than worked out ones.
  const old = scene.decks ?? [], seen = /scan|lidar/i.test(place.heights ?? "") && old.length ? heightsOf(old) : undefined;
  const { roads, decks, banks, posts, counts } = roadsOf(ways, scene, p, { known, seen, along: heightsAlong(kept("models"), p), held: heldBy(kept("models"), p) }), thin = old.map((d, i) => [d, scene.deckColors?.[i] ?? ""]).filter(([d]) => d[0] < 2);
  // Some places leave the color of a bridge with cables to the viewer, which knows it. An empty color here would paint over that.
  const plain = !scene.deckColors && thin.length > 0;
  Object.assign(scene, { roads, decks: [...decks, ...thin.map(([d]) => d)], deckColors: plain ? undefined : [...decks.map(() => ""), ...thin.map(([, c]) => c)], banks, posts });
  writeFileSync(join(folder, "scene.json"), JSON.stringify(scene));
  say(`Roads of ${folder}: ${counts.cleared} of ${counts.crossings} overpasses clear the road beneath, with ${decks.length} raised roads and ${posts.length} supports.`);
}

/** A scene's roads from the map's ways. */
export function roadsOf(ways, scene, p, { known = [], seen, along, held } = {}) {
  const h = Math.round(scene.reach * 1.05) * 2, areas = (list) => (list ?? []).map((f) => { const r = pairs(f); return [boxOf(r), r]; }), within = (list, q) => list.some(([b, r]) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3] && inside(q, r));
  const water = areas(scene.water), land = scene.inland ? [] : areas(scene.land), islands = areas(scene.islands), ground = groundFrom(scene.hills);
  const wet = ([x, y]) => { const q = [x * 2, y * 2]; return !within(islands, q) && (within(water, q) || (land.length > 0 && !within(land, q))); };
  const solved = levels(ways, { to: (q) => p.to(q).map((v) => v / 2), ground: ([x, y]) => ground([x * 2, y * 2]), wet, known, seen: (seen || along) && ((x, y, expected) => along?.(x, y) ?? (!seen || Math.max(Math.abs(x), Math.abs(y)) * 2 > h ? undefined : seen(x, y, expected))) });
  return { ...layOut(solved, { wet, h, clip: clipLine, simplify, held }), counts: solved.counts };
}
/** Looks up the height of some raised roads at a point, picking the closest to what was expected where there are several. */
export function heightsOf(decks) {
  const squares = new Map(), size = 60;
  for (const [w, ...f] of decks) if (w >= 2) for (let i = 0; i + 5 < f.length; i += 3) { const s = f.slice(i, i + 6); for (let x = Math.floor((Math.min(s[0], s[3]) - 8) / size); x <= Math.floor((Math.max(s[0], s[3]) + 8) / size); x++) for (let y = Math.floor((Math.min(s[1], s[4]) - 8) / size); y <= Math.floor((Math.max(s[1], s[4]) + 8) / size); y++) { const k = `${x},${y}`; squares.has(k) ? squares.get(k).push(s) : squares.set(k, [s]); } }
  return (east, north, expected) => {
    const x = east * 2, y = north * 2;
    let best = null;
    for (const [ax, ay, az, bx, by, bz] of squares.get(`${Math.floor(x / size)},${Math.floor(y / size)}`) ?? []) {
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), up = (az + (bz - az) * t) / 2;
      if (Math.hypot(ax + dx * t - x, ay + dy * t - y) < 6 && (best === null || Math.abs(up - expected) < Math.abs(best - expected))) best = up;
    }
    return best;
  };
}
