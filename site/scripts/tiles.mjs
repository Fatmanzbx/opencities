// Cuts places into the tiles of one shared map. Takes any list of places, and remakes only the areas whose places changed.
//   npm run tiles -- us/philadelphia us/camden
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clipBox, clipPath } from "../../packages/opencities/src/builder/shapes.mjs";
import { ownerOf } from "../../packages/opencities/src/engine/beside.ts";
import { tileOf } from "../../packages/opencities/src/engine/grid.ts";
import { groundOf } from "../../packages/opencities/src/engine/hills.ts";
import { zeroOf } from "../../packages/opencities/src/engine/sea.mjs";
import { ACROSS, boxOf, CELLS, FULL, keyOf, PAD, SIMPLE, UNITS } from "../../packages/opencities/src/engine/world-format.mjs";
import { matchColors, photosOf, picture, sizeFor } from "./tile-photos.mjs";

const TOP = SIMPLE.at(-1), M = 111320;
/** A place's ground, photos and streets go this much further than its `reach`. */
const EDGE = 1.05;
const FLAT = ["land", "green", "water", "islands", "piers"];
/** What the simple tiles still show: buildings this tall or this wide, in meters, and roads this wide. */
const KEEP = { 13: { tall: 14, wide: 1500, road: 9, green: 3000 }, 11: { tall: 60, wide: 1e9, road: 1e9, green: 60_000 } };
/** These belong to a place and can't be cut yet, so a place with one is refused instead of losing it quietly. */
const LATER = ["tapers", "beams", "falls", "beyond"];
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const short = (...all) => { const h = createHash("sha256"); for (const a of all) h.update(a); return h.digest("hex").slice(0, 12); };
const turn = (d) => ((d + 180) % 360 + 360) % 360 - 180;
const cross = (a, b) => { const c = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]; return c[2] - c[0] > 1e-9 && c[3] - c[1] > 1e-9 ? c : null; };
const two = (flat, step = 2) => { const out = []; for (let i = 0; i + step - 1 < flat.length; i += step) out.push(flat.slice(i, i + step)); return out; };
const areaOf = (ring) => Math.abs(ring.reduce((n, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return n + x * b - a * y; }, 0)) / 2;
const spanOf = (ring) => ring.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

/** What is needed to know where a place is, without reading its map. */
export function headOf(id, place) {
  const [lat, lon] = place.center, wide = M * Math.cos((lat * Math.PI) / 180), reach = place.reach * EDGE, up = reach / M, side = reach / wide;
  return {
    id, center: place.center, reach, border: place.border, style: place.style,
    /** West, south, east and north, in degrees. */
    box: [lon - side, lat - up, lon + side, lat + up],
    /** The same box in this place's own meters. */
    meters: ([w, s, e, n]) => [(w - lon) * wide, (s - lat) * M, (e - lon) * wide, (n - lat) * M],
    degrees: (x, y) => [lon + x / 2 / wide, lat + y / 2 / M],
  };
}

/** Divides a box between places, so every spot in it comes from exactly one. The place that owns the middle goes first. */
export function shares(box, places) {
  const near = places.filter((p) => cross(p.box, box));
  if (!near.length) return [];
  const middle = [(box[1] + box[3]) / 2, (box[0] + box[2]) / 2], over = near.filter(({ box: b }) => middle[1] >= b[0] && middle[1] <= b[2] && middle[0] >= b[1] && middle[0] <= b[3]);
  const size = (p) => { const c = cross(p.box, box); return (c[2] - c[0]) * (c[3] - c[1]); };
  const place = over.length ? over[ownerOf(over, middle)] : near.reduce((a, b) => (size(b) > size(a) ? b : a)), own = cross(place.box, box), rest = near.filter((p) => p !== place);
  const left = [[box[0], box[1], box[2], own[1]], [box[0], own[3], box[2], box[3]], [box[0], own[1], own[0], own[3]], [own[2], own[1], box[2], own[3]]].filter((b) => cross(b, b));
  return [{ place, box: own }, ...left.flatMap((b) => shares(b, rest))];
}

/** Everything on a place's map, read from the files the site already serves. */
async function open(head, folder, place) {
  const files = join(folder, "squares", place.squares.made), base = json(join(files, "base.json"));
  for (const k of LATER) if (Array.isArray(base[k]) ? base[k].length : base[k]) throw new Error(`${head.id} has ${k}, which the shared map can't show yet`);
  if (base.hills?.tunnels) throw new Error(`${head.id} has a tunnel, which the shared map can't show yet`);
  if (base.hills?.pits) throw new Error(`${head.id} has a square below the street, which the shared map can't show yet`);
  const zero = zeroOf(base.hills, place), level = groundOf(base.hills), things = [];
  const add = (kind, id, rows, ring, high) => { const b = spanOf(ring); things.push({ kind, id, rows, high, size: areaOf(ring) / 4, ring, at: head.degrees((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) }); };
  const known = {};
  for (const { key } of place.squares.spots) {
    const rows = json(join(files, `${key}.json`));
    // The most detailed buildings are in files of their own. A full tile holds all of their detail.
    for (const [group, id] of rows.x ?? []) rows.p = [...rows.p.filter((r) => r[8] !== group), ...json(join(files, `${id}.json`))];
    if (rows.s) rows.p.push(...json(join(files, `${key}-small.json`)).p);
    Object.assign(known, rows.k);
    if (rows.m?.length) throw new Error(`${head.id} has 3D landmarks, which the shared map can't show yet`);
    for (const r of rows.b) add("b", r[1], [r], two(r.slice(3)), r[2] / 2);
    for (const kind of ["p", "t"]) {
      const groups = new Map();
      for (const r of rows[kind]) groups.set(r[8], [...(groups.get(r[8]) ?? []), r]);
      for (const g of groups.values()) add(kind, g[0][9], g, g.flatMap((r) => two(r.slice(10))), Math.max(...g.map((r) => r[0])) / 2);
    }
  }
  for (const s of base.stadiums) add("s", 0, [s], two(s.slice(1)), s[0]);
  const flat = Object.fromEntries(FLAT.map((k) => [k, base[k].map((r) => two(r)).map((ring) => ({ ring, box: spanOf(ring), size: areaOf(ring) / 4 }))]));
  const trees = existsSync(join(folder, "trees.bin")) ? readFileSync(join(folder, "trees.bin")) : Buffer.alloc(0);
  return {
    ...head, zero, things, known, flat, trees: new Int16Array(trees.buffer.slice(trees.byteOffset, trees.byteOffset + trees.length)),
    height: (lon, lat) => { const [x, y] = head.meters([lon, lat, lon, lat]); return level(x, -y) + zero; },
    roads: base.roads.map(([wide, ...r]) => ({ wide, line: two(r), box: spanOf(two(r)) })),
    decks: (base.decks ?? []).map(([wide, ...r], i) => ({ wide, line: two(r, 3).map(([x, y, up]) => [x, y, up + zero * 2]), box: spanOf(two(r, 3)), color: base.deckColors?.[i] ?? "", bank: base.banks?.includes(i) ?? false })),
    posts: (base.posts ?? []).map(([x, y, up, ...r]) => [x, y, up + zero * 2, ...r]),
  };
}

/** Which place each building comes from, and where it stands. One on several maps is taken once, from the map that owns its spot. */
export function settle(places) {
  const named = new Map(), out = [];
  for (const place of places) for (const t of place.things) {
    if (!t.id) { if (shares([t.at[0] - 1e-7, t.at[1] - 1e-7, t.at[0] + 1e-7, t.at[1] + 1e-7], places)[0]?.place === place) out.push({ ...t, place }); continue; }
    const have = named.get(t.id) ?? named.set(t.id, new Map()).get(t.id);
    have.set(place, [...(have.get(place) ?? []), t]);
  }
  for (const have of named.values()) {
    const at = [...have.values()][0][0].at, owner = shares([at[0] - 1e-7, at[1] - 1e-7, at[0] + 1e-7, at[1] + 1e-7], places)[0]?.place, place = have.has(owner) ? owner : [...have.keys()][0];
    for (const t of have.get(place)) out.push({ ...t, at, place });
  }
  return out;
}

/** Ground heights of a tile above the sea, in decimeters, row by row from the northwest. Maps blend where they overlap, so there is never a step. */
export function heights(box, places) {
  const out = [], side = (box[2] - box[0]) / CELLS, up = (box[3] - box[1]) / CELLS;
  for (let j = -1; j <= CELLS + 1; j++) for (let i = -1; i <= CELLS + 1; i++) {
    const lon = box[0] + i * side, lat = box[3] - j * up;
    let sum = 0, all = 0, far = -Infinity, edge = 0;
    for (const p of places) {
      const [x, y] = p.meters([lon, lat, lon, lat]), deep = p.reach - Math.max(Math.abs(x), Math.abs(y));
      if (deep > 0) { const share = Math.min(1, deep / 300); sum += p.height(lon, lat) * share; all += share; }
      else if (deep > far) { far = deep; edge = p.height(lon, lat); }
    }
    out.push(Math.round((all ? sum / all : edge) * 10));
  }
  return out;
}

/** The flat ground in a tile: land, parks, water and streets. `keep` leaves out what is too small to see from far away. */
function painted(box, places, keep) {
  const side = (box[2] - box[0]) * PAD, up = (box[3] - box[1]) * PAD, wide = [box[0] - side, box[1] - up, box[2] + side, box[3] + up];
  const out = { ...Object.fromEntries(FLAT.map((k) => [k, []])), roads: [], stadiums: [] };
  for (const { place, box: own } of shares(wide, places)) {
    const near = place.meters(own).map((v) => v * 2), to = stepsIn(box, place), ring = (r) => { const c = clipBox(r, near)?.map(to).filter((p, i, all) => { const q = all.at(i - 1); return p[0] !== q[0] || p[1] !== q[1]; }); return c && c.length > 2 ? c.flat() : null; };
    for (const k of FLAT) for (const f of place.flat[k]) if (cross(f.box, near) && !(keep && k !== "land" && f.size < keep.green / (k === "green" ? 1 : 3))) { const r = ring(f.ring); if (r) out[k].push(r); }
    for (const r of place.roads) if (cross([r.box[0] - 1, r.box[1] - 1, r.box[2] + 1, r.box[3] + 1], near) && !(keep && r.wide < keep.road)) for (const c of clipPath(r.line, near)) out.roads.push([r.wide, ...c.flatMap(to)]);
    if (!keep) for (const t of place.things) if (t.kind === "s") { const r = ring(t.ring); if (r) out.stadiums.push(r); }
  }
  return out;
}
/** Turns a place's half meters into steps across a tile. A third number, a height, stays as it is. */
const stepsIn = (box, place) => ([x, y, ...up]) => { const [lon, lat] = place.degrees(x, y); return [Math.round(((lon - box[0]) / (box[2] - box[0])) * UNITS), Math.round(((lat - box[1]) / (box[3] - box[1])) * UNITS), ...up.map((u) => Math.round(u * 10) / 10)]; };
/** The same for a whole row, whose first `from` entries aren't positions. */
const moved = (row, from, to) => [...row.slice(0, from), ...two(row.slice(from)).flatMap(to)];

/** One tile with everything in it. */
export function fullTile(box, places, things) {
  const towns = new Map(), town = (place) => towns.get(place.style) ?? towns.set(place.style, { style: place.style, b: [], p: [], t: [], s: [], k: {} }).get(place.style);
  for (const t of things) {
    const own = town(t.place), to = stepsIn(box, t.place);
    for (const r of t.rows) own[t.kind].push(moved(r, { b: 3, p: 10, t: 10, s: 1 }[t.kind], to));
    if (t.place.known[t.id]) own.k[t.id] = t.place.known[t.id];
  }
  const decks = [], around = [], posts = [], trees = [];
  for (const { place, box: own } of shares(box, places)) {
    const near = place.meters(own).map((v) => v * 2), to = stepsIn(box, place), more = [near[0] - 80, near[1] - 80, near[2] + 80, near[3] + 80];
    for (const d of place.decks) {
      if (!cross([d.box[0] - 1, d.box[1] - 1, d.box[2] + 1, d.box[3] + 1], more)) continue;
      const row = (c) => [d.wide, d.color, Number(d.bank), ...c.flatMap(to)];
      for (const c of clipPath(d.line, near)) decks.push(row(c));
      // Raised roads just outside, so a road that joins one there has no wall across it.
      for (const b of [[more[0], more[1], more[2], near[1]], [more[0], near[3], more[2], more[3]], [more[0], near[1], near[0], near[3]], [near[2], near[1], more[2], near[3]]]) for (const c of clipPath(d.line, b)) around.push(row(c));
    }
    const holds = (x, y) => x >= near[0] && x < near[2] && y >= near[1] && y < near[3];
    for (const [x, y, ...r] of place.posts) if (holds(x, y)) posts.push([...to([x, y]), ...r]);
    for (let i = 0; i < place.trees.length; i += 3) if (holds(place.trees[i], place.trees[i + 1])) trees.push(...to([place.trees[i], place.trees[i + 1]]), place.trees[i + 2]);
  }
  return { h: steps(heights(box, places)), ...painted(box, places), towns: [...towns.values()], decks, ...(around.length && { around }), posts, trees: Buffer.from(Int16Array.from(trees).buffer).toString("base64"), look: shares(box, places)[0].place.style };
}
const steps = (list) => list.map((v, i) => v - (i ? list[i - 1] : 0));

/** One simple tile: the ground, and the biggest buildings as plain blocks, grouped by the smaller tile that shows them in full. */
export function simpleTile(zoom, box, places, cells) {
  const keep = KEEP[zoom], blocks = {};
  for (const [cell, things] of cells) for (const t of things) {
    if (t.kind === "s" || (t.high < keep.tall && t.size < keep.wide)) continue;
    const to = stepsIn(box, t.place), r = t.rows.reduce((a, b) => (t.kind === "b" || areaOf(two(b.slice(10))) <= areaOf(two(a.slice(10))) ? a : b));
    ((blocks[cell] ??= {})[t.place.style] ??= []).push(t.kind === "b" ? moved(r, 3, to) : [r[8] % 1e6, r[9], Math.round(t.high * 2), ...two(r.slice(10)).flatMap(to)]);
  }
  return { h: steps(heights(box, places)), ...painted(box, places, keep), blocks, look: shares(box, places)[0].place.style };
}

/** Every tile at a zoom that a box touches. */
function tilesIn(box, zoom) {
  const n = 2 ** zoom, [x0, y0] = tileOf([box[3], box[0]], zoom), [x1, y1] = tileOf([box[1], box[2]], zoom), out = [];
  for (let x = x0, more = (x1 - x0 + n) % n; more >= 0; more--, x = (x + 1) % n) for (let y = y0; y <= y1; y++) out.push([x, y]);
  return out;
}

export async function makeTiles(ids, from, to, say = () => {}) {
  mkdirSync(to, { recursive: true });
  const code = short(...["tiles.mjs", "tile-photos.mjs"].map((f) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), f))), readFileSync(new URL("../../packages/opencities/src/engine/world-format.mjs", import.meta.url)));
  const heads = ids.map((id) => {
    const folder = join(from, id), place = json(join(folder, "place.json"));
    if (!place.squares) throw new Error(`${id} isn't prepared yet. Run npm run prepare-data -w site first`);
    const stamp = short(JSON.stringify(place), ...["near.webp", "mid.webp", "far.webp", "trees.bin"].map((f) => join(folder, f)).filter(existsSync).map((f) => readFileSync(f)));
    return { ...headOf(id, place), folder, place, stamp };
  });
  const before = existsSync(join(to, "root.json")) ? json(join(to, "root.json")).tiles : {}, root = {}, used = new Set(["root.json"]), count = { made: 0, kept: 0, tiles: 0 };
  const groups = new Map();
  for (const h of heads) for (const [x, y] of tilesIn(h.box, TOP)) groups.set(keyOf(TOP, x, y), [TOP, x, y]);
  const write = (name, data) => { used.add(name); if (!existsSync(join(to, name))) writeFileSync(join(to, name), data); };
  const keepAll = ([name, photo]) => { used.add(`${name}.json`).add(`${photo}.webp`); count.tiles++; for (const kid of Object.values(json(join(to, `${name}.json`)).kids ?? {})) keepAll(kid); };
  const opened = new Map();
  for (const [key, [, gx, gy]] of [...groups].sort()) {
    // A place on the other side of the date line is moved next to the tiles it is on.
    const area = boxOf(TOP, gx, gy), middle = (area[0] + area[2]) / 2, side = (area[2] - area[0]) * PAD, wide = [area[0] - side, area[1] - side, area[2] + side, area[3] + side];
    const near = heads.map((h) => { const lon = middle + turn(h.center[1] - middle); return lon === h.center[1] ? h : { ...h, ...headOf(h.id, { ...h.place, center: [h.center[0], lon] }) }; }).filter((h) => cross(h.box, wide));
    // Colors also depend on the places next to these.
    const touching = heads.filter((h) => near.some((n) => cross(h.box, n.box))), stamp = short(code, ...touching.map((h) => h.id + h.stamp));
    if (before[key]?.[3] === stamp) { root[key] = before[key]; keepAll(before[key]); count.kept++; continue; }
    count.made++;
    for (const k of opened.keys()) if (!near.some((h) => h.id + h.center[1] === k)) opened.delete(k);
    for (const h of near) { const k = h.id + h.center[1]; if (!opened.has(k)) opened.set(k, { place: await open(h, h.folder, h.place), photos: await photosOf({ ...h.place, center: h.center }, h.folder), gain: [1, 1, 1] }); }
    const sources = near.map((h) => opened.get(h.id + h.center[1])), places = sources.map((s) => s.place);
    const wider = [...sources];
    for (const h of touching) if (!near.some((n) => n.id === h.id)) wider.push({ place: h, photos: await photosOf(h.place, h.folder) });
    matchColors(wider);
    say(`${key}: ${sources.map((s) => `${s.place.id} (color ${s.gain.join(" ")})`).join(", ")}`);
    const all = new Map();
    for (const t of settle(places)) { const k = keyOf(FULL, ...tileOf([t.at[1], t.at[0]], FULL)); all.set(k, [...(all.get(k) ?? []), t]); }

    const make = async (zoom, x, y) => {
      const own = keyOf(zoom, x, y), box = boxOf(zoom, x, y);
      if (!places.some((p) => cross(p.box, box))) return null;
      const [pw, ph] = [(box[2] - box[0]) * PAD, (box[3] - box[1]) * PAD], padded = [box[0] - pw, box[1] - ph, box[2] + pw, box[3] + ph];
      let tile, things = [];
      if (zoom === FULL) { things = all.get(own) ?? []; tile = fullTile(box, places, things); }
      else {
        const below = [FULL, ...SIMPLE][SIMPLE.indexOf(zoom)], cells = [], kids = {};
        for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++) {
          const kid = await make(below, x * ACROSS + i, y * ACROSS + j);
          if (!kid) continue;
          kids[j * ACROSS + i] = kid.entry;
          cells.push([j * ACROSS + i, kid.things]);
          things.push(...kid.things);
        }
        tile = { ...simpleTile(zoom, box, places, cells), kids };
      }
      const here = sources.filter((s) => cross(s.place.box, padded)), px = sizeFor(here, padded, zoom === FULL ? 2048 : 1024);
      const photo = `${own}-${short(code, String(px), ...here.map((s) => s.place.id + near.find((h) => h.id === s.place.id).stamp + s.gain))}`;
      used.add(`${photo}.webp`);
      if (!existsSync(join(to, `${photo}.webp`))) writeFileSync(join(to, `${photo}.webp`), await picture(here, padded, px));
      const text = JSON.stringify(tile), name = `${own}-${short(text)}`;
      write(`${name}.json`, text);
      count.tiles++;
      // About what it takes on the graphics chip, until the viewer has measured it.
      return { entry: [name, photo, Math.round(px * px * 5.4 + 3e6 + text.length * 8)], things };
    };
    root[key] = [...(await make(TOP, gx, gy)).entry, stamp];
  }
  writeFileSync(join(to, "root.json"), JSON.stringify({ tiles: root }));
  for (const f of readdirSync(to)) if (!used.has(f)) rmSync(join(to, f));
  return count;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2), site = join(dirname(fileURLToPath(import.meta.url)), ".."), since = Date.now();
  if (!ids.length) throw new Error("Name the places, as in: npm run tiles -- us/philadelphia us/camden");
  const { made, kept, tiles } = await makeTiles(ids, join(site, "public/places"), join(site, "public/world"), console.log);
  console.log(`${tiles} tiles ready. ${made} areas made, ${kept} unchanged. ${Math.round((Date.now() - since) / 1000)} s`);
}
