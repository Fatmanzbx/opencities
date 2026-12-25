// Prague's own height models and photos, which the city's planning institute (IPR Praha) shares under CC BY 4.0: how far each roof stands above the ground, the bare ground, trees, and what color the roofs are.
import * as Lerc from "lerc";
import sharp from "sharp";
import { area, inside, METERS, project, tidy } from "./geo.mjs";
import { cells, towersOf } from "./measure.mjs";
import { getBytes, getJson } from "./net.mjs";
import { solemn } from "./sections.mjs";

/** The whole city, [south, west, north, east]. */
export const PRAGUE = [49.95, 14.23, 50.17, 14.7];
const IMAGES = "https://gs-pub.praha.eu/imgs/rest/services", TREES = "https://mp.iprpraha.cz/arcgis/rest/services/Hosted/OPK_CUR_OPK_SMZ_VP_B/FeatureServer/0";
export const IPR = { name: "Institut plánování a rozvoje hlavního města Prahy (IPR Praha), edited by OpenCities", license: "CC BY 4.0", url: "https://geoportalpraha.cz/en/data-and-services/open-data" };
export const EMPTY = -32768;

// The city's server turns its height models from the Czech grid to latitude and longitude about 10 meters off, everywhere in the city, so a request asks for a box that much further east and north. The server of its trees does the same. Its photos are right. Measured against the city's own 3D model and the outlines on OpenStreetMap.
const OFF = { east: 4.9, north: 8.3 };

const picture = (layer, [w, s, e, n], size, more) => `${IMAGES}/${layer}/ImageServer/exportImage?${new URLSearchParams({ bbox: [w, s, e, n].map((v) => v.toFixed(8)).join(","), bboxSR: "4326", imageSR: "4326", size: `${size},${size}`, adjustAspectRatio: "false", ...more, f: "image" })}`;
/** The city's photo of June 8, 2024, or the infrared one, which holds infrared, red and green in that order. */
export const PRAGUE_PHOTO = {
  area: PRAGUE, leaves: true,
  at: (box, size, { infrared } = {}) => picture(infrared ? "ort/infracervene_letecke_snimkovani" : "ort/letecke_snimkovani", box, size, { format: "jpg", compressionQuality: "92", interpolation: "RSP_BilinearInterpolation" }),
  source: { ...IPR, name: "Institut plánování a rozvoje hlavního města Prahy (IPR Praha), orthophoto of June 8, 2024" },
};

/** Asks for a square around the center in pieces, four at a time, and hands each on with the row and column it starts at. */
async function inPieces([lat0, lon0], half, cell, address, on) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180), n = Math.round((2 * half) / cell), MOST = 1024, jobs = [];
  for (let top = 0; top < n; top += MOST) for (let left = 0; left < n; left += MOST) jobs.push([top, left]);
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let job; (job = jobs.pop()); ) {
      const [top, left] = job, x = left * cell - half, y = half - top * cell, wide = MOST * cell;
      await on(await getBytes(address([lon0 + x / kx, lat0 + (y - wide) / METERS, lon0 + (x + wide) / kx, lat0 + y / METERS], MOST), { timeout: 90_000 }), top, left, MOST);
    }
  }));
  return n;
}

/** One of the city's height models on a square grid, in decimeters, row by row from the northwest. */
async function heights(layer, center, half, cell) {
  const L = Lerc.default ?? Lerc, n = Math.round((2 * half) / cell), out = new Int16Array(n * n).fill(EMPTY);
  await L.load();
  const east = OFF.east / (METERS * Math.cos((center[0] * Math.PI) / 180)), north = OFF.north / METERS;
  await inPieces(center, half, cell, ([w, s, e, t], size) => picture(`d3m/${layer}`, [w + east, s + north, e + east, t + north], size, { format: "lerc", compressionTolerance: "0.05", pixelType: "F32", interpolation: "RSP_NearestNeighbor" }), (b, top, left, size) => {
    const { pixels: [up], mask, width, height } = L.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    if (width !== size || height !== size) throw new Error("Prague's height model came back in another form.");
    for (let r = 0; r < Math.min(size, n - top); r++) for (let c = 0; c < Math.min(size, n - left); c++) { const k = r * size + c, v = up[k]; if ((!mask || mask[k]) && v > -100 && v < 1000) out[(top + r) * n + left + c] = Math.round(v * 10); }
  });
  return { up: out, n, half, cell };
}

const around = ([s, w, n, e]) => ({ center: [(s + n) / 2, (w + e) / 2], half: Math.ceil(((n - s) * METERS) / 2) });
const ranked = (list, q) => list[Math.min(list.length - 1, Math.floor(list.length * q))];

/** The bare ground: the model of the ground with buildings on it, less how high the buildings and bridges are. The middle of nine spots, because the two models can be a pixel apart at a wall. */
export async function pragueGround(box, say = () => {}) {
  say("Reading bare ground from Prague's height models...");
  const { center: [lat0, lon0], half } = around(box), CELL = 4, reach = half + 40, kx = METERS * Math.cos((lat0 * Math.PI) / 180);
  const [all, built] = await Promise.all(["nadmorske_vysky_teren_budovy", "relativni_vysky_budov"].map((l) => heights(l, [lat0, lon0], reach, CELL)));
  return (lat, lon) => {
    const c = Math.floor(((lon - lon0) * kx + reach) / CELL), r = Math.floor((reach - (lat - lat0) * METERS) / CELL), seen = [];
    for (let j = Math.max(0, r - 1); j <= Math.min(all.n - 1, r + 1); j++) for (let i = Math.max(0, c - 1); i <= Math.min(all.n - 1, c + 1); i++) { const k = j * all.n + i; if (all.up[k] !== EMPTY) seen.push(all.up[k] - (built.up[k] === EMPTY ? 0 : built.up[k])); }
    return seen.length ? ranked(seen.sort((a, b) => a - b), 0.5) / 10 : undefined;
  };
}

/** What a roof is made of, from its color in the photo: clay tiles, old copper, or gray slate, metal and tar. Copper is greener than it is blue, and slate in the shade is the other way around. Each kind has a few calm colors, by how bright it is. */
export function paintOf([r, g, b]) {
  const light = (r + g + b) / 3, step = (list, low, high) => list[Math.min(list.length - 1, Math.max(0, Math.floor(((light - low) / (high - low)) * list.length)))];
  if (r > g * 1.12 && r > b * 1.18) return step(["#7d4a3a", "#94553f", "#a65f45", "#b56b4e"], 70, 160);
  if (g > r * 1.08 && g > b * 1.02 && b > r * 0.98) return step(["#6f9484", "#86aa98"], 90, 170);
  return step(["#565a5e", "#6e7174", "#878989", "#a5a5a2"], 60, 190);
}

/** How a roof stands: its gutter, its ridge and its shape, from `spots` of [east, north, height] in half meters and decimeters. A flat one has no rise. */
export function shapeOf(ring, spots, { church = false, yards = false } = {}) {
  let list = spots.map((q) => q[2]).sort((a, b) => a - b);
  // A low wing in the yard and the house in front are one building on the map. Where the house is most of it, the wing is left out, and otherwise the house stands on the wing.
  let sum = 0, cutAt = 0, best = -1;
  const total = list.reduce((s, v) => s + v, 0), m = list.length;
  for (let i = 1; i < m; i++) { sum += list[i - 1]; const gap = (total - sum) / (m - i) - sum / i, score = i * (m - i) * gap * gap; if (score > best) [best, cutAt] = [score, i]; }
  const low = list[cutAt >> 1], high = list[(cutAt + m) >> 1], line = list[cutAt], share = (m - cutAt) / m;
  let used = spots, raised = null;
  if (high - low > 60 && !church) {
    if (share >= 0.5) { used = spots.filter((q) => q[2] >= line); list = list.slice(cutAt); }
    else if (share > 0.08) { raised = { spots: spots.filter((q) => q[2] >= line), up: high / 10 }; used = spots.filter((q) => q[2] < line); list = list.slice(0, cutAt); }
  }
  // A church's towers cover little of it, and are drawn by themselves.
  const eaves = ranked(list, 0.08), top = ranked(list, church ? 0.85 : 0.95);
  let level = 0, at = 0;
  for (let i = 0, j = 0; i < list.length; i++) { while (list[i] - list[j] > 12) j++; if (i - j + 1 > level) [level, at] = [i - j + 1, j]; }
  if (level > list.length * 0.55 || top - eaves < 15) return { eaves: list[at + (level >> 1)] / 10, rise: 0, raised };
  // The ridge runs along the side that the height doesn't change with.
  let along = 0, turn = 0;
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > along) [along, turn] = [d, Math.atan2(b[1] - a[1], b[0] - a[0])]; });
  const co = Math.cos(turn), si = Math.sin(turn), axes = [([x, y]) => x * co + y * si, ([x, y]) => y * co - x * si].map((on) => { const v = ring.map(on), a = Math.min(...v), b = Math.max(...v); return { on, mid: (a + b) / 2, half: (b - a) / 2 || 1 }; }).sort((a, b) => b.half - a.half);
  const falls = axes.map(({ on, mid, half }) => { let x = 0, y = 0, xx = 0, yy = 0, xy = 0; for (const q of used) { const d = Math.abs(on(q) - mid) / half, h = q[2]; x += d; y += h; xx += d * d; yy += h * h; xy += d * h; } const n = used.length; return (n * xy - x * y) / (Math.sqrt((n * xx - x * x) * (n * yy - y * y)) || 1); });
  const plain = !yards && ring.length <= 10 && area(ring) > axes[0].half * axes[1].half * 0.82, [lengthwise, crosswise] = falls;
  const kind = !plain ? 5 : crosswise < -0.45 && lengthwise > -0.35 ? 3 : lengthwise < -0.45 && crosswise > -0.35 ? 3 : lengthwise < -0.3 && crosswise < -0.3 ? 1 : 5;
  // A steep roof on a few spots is a tower or a mistake, not a roof.
  const rise = Math.min((top - eaves) / 10, church ? 16 : 9);
  return { eaves: top / 10 - rise, rise, kind, across: kind === 3 && lengthwise < crosswise ? 1 : 0, raised };
}

/** Towers and spires: what stands well above the rest of a building on a small footprint. `spots` are square meters by [column, row, height]. */
export function spiresOf(spots, over, most = 400) {
  const high = new Map(spots.filter((q) => q[2] > over).map((q) => [q[1] * 1e5 + q[0], q])), out = [];
  for (const [k, first] of high) {
    high.delete(k);
    const one = [first];
    for (let i = 0; i < one.length; i++) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const j = (one[i][1] + y) * 1e5 + one[i][0] + x, q = high.get(j); if (q) { high.delete(j); one.push(q); } }
    const up = one.map((q) => q[2]).sort((a, b) => a - b), peak = up.at(-1), xs = one.map((q) => q[0]), ys = one.map((q) => q[1]), w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    if (one.length < 6 || one.length > most || peak < over + 20 || Math.max(w, h) > Math.min(w, h) * 2.2 || one.length < w * h * 0.35) continue;
    const eaves = ranked(up, 0.12), rise = peak - eaves;
    // Half of a cone's floor lies under the lowest third of it, and half of a dome's under most of its height.
    out.push({ c: xs.reduce((s, v) => s + v, 0) / one.length + 0.5, r: ys.reduce((s, v) => s + v, 0) / one.length + 0.5, size: one.length, eaves: eaves / 10, top: peak / 10, rise: rise / 10, shape: rise < 20 ? "flat" : ranked(up, 0.5) - eaves > rise * 0.55 ? "dome" : "pyramidal", spots: one });
  }
  return out;
}

const linesOf = (b, role) => (b.geometry ? (role === "outer" ? [b.geometry] : []) : (b.members ?? []).filter((m) => m.role === role && m.geometry).map((m) => m.geometry));

/** Gives every building the roof that the city measured, as `official`, or just its height when the roof is flat. Also draws towers and spires that the map has no sections for. */
export async function pragueRoofs(buildings, box, { center, drawn = [], say = () => {} } = {}) {
  say("Reading roofs from Prague's height model...");
  const { half } = around(box), { to, from } = project(center), { up, n } = await heights("relativni_vysky_budov", center, half, 1);
  const photo = new Uint8Array(n * n * 3);
  await inPieces(center, half, 1, PRAGUE_PHOTO.at, async (b, top, left, size) => {
    const data = await sharp(b).removeAlpha().raw().toBuffer();
    for (let r = 0; r < Math.min(size, n - top); r++) { const row = r * size * 3; photo.set(data.subarray(row, row + Math.min(size, n - left) * 3), ((top + r) * n + left) * 3); }
  });
  // The sunny half of a roof has its real color. Skylights and sheds don't make a clay roof gray.
  const paint = (spots) => { const seen = spots.map(([c, r]) => { const k = (r * n + c) * 3; return [photo[k], photo[k + 1], photo[k + 2]]; }).sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]), clay = seen.filter(([r, g, b]) => r > g * 1.12 && r > b * 1.18), sunny = clay.length > seen.length * 0.4 ? clay.slice(clay.length >> 1) : seen.slice(seen.length >> 1); return paintOf([0, 1, 2].map((k) => sunny.reduce((s, q) => s + q[k], 0) / sunny.length)); };
  // Buildings that the map already draws in sections keep those.
  const known = new Set();
  for (const p of drawn) for (const line of linesOf(p, "outer")) { const at = line.filter(Boolean).map(to); if (at.length) { const [x, y] = [0, 1].map((k) => at.reduce((s, q) => s + q[k], 0) / at.length); known.add(`${Math.floor(x / 40)},${Math.floor(y / 40)}`); } }
  // The city sees a mast and not the hall it stands on, so such a hall keeps the height it has.
  const masts = buildings.filter((b) => /tower|mast|chimney/.test(b.tags?.man_made ?? "")).map((b) => [b, linesOf(b, "outer")[0]?.filter(Boolean).map(to)[0]]).filter(([, q]) => q);
  const sections = [], differ = [], section = (b, k, ring, tags) => sections.push({ type: "way", id: b.id * 100 + k, tags: { "building:part": "yes", ...tags }, geometry: [...ring, ring[0]].map(from) });
  let added = 0;
  for (const b of buildings) {
    const t = (b.tags ??= {}), rings = linesOf(b, "outer").map((l) => tidy(l.filter(Boolean).map(to))).filter(Boolean).sort((p, q) => area(q) - area(p)), ring = rings[0];
    if (!ring || /^(roof|carport|bridge|houseboat)$/.test(t.building)) continue;
    if (masts.some(([o, q]) => o !== b && inside(q, ring))) continue;
    const mine = new Map();
    cells(ring, half, n, (k, c, r) => mine.set(k, [c, r]));
    const yards = linesOf(b, "inner");
    for (const l of yards) { const hole = tidy(l.filter(Boolean).map(to)); if (hole) cells(hole, half, n, (k) => mine.delete(k)); }
    // The city's outlines and the map's can be a meter apart, so the edge is left out where there is enough else.
    const core = [...mine].filter(([k]) => mine.has(k - 1) && mine.has(k + 1) && mine.has(k - n) && mine.has(k + n)), read = (list) => list.filter(([k]) => up[k] >= 20).map(([k, [c, r]]) => [c, r, up[k]]);
    const use = core.length >= 12 ? core : [...mine], seen = read(use);
    if (seen.length < 4 || seen.length < use.length * 0.35) continue;
    const church = solemn(t), at = seen.map(([c, r, m]) => [(c + 0.5 - half) * 2, (half - r - 0.5) * 2, m]), roof = shapeOf(ring, at, { church, yards: yards.length > 0 }), top = roof.eaves + roof.rise;
    let said = parseFloat(t.height);
    if (said > 0 && Math.abs(said - top) > Math.max(8, top * 0.3)) differ.push([Math.abs(said - top), `${b.type[0]}${b.id} ${t["name:en"] ?? t.name ?? ""} (map ${said} m, city ${top.toFixed(1)} m)`]);
    // Some mappers gave a hotel the height of its ground floor. A taller height on the map can be a newer building, so it stays.
    if (said < top * 0.6 && top - said > 8 && area(ring) > 150) { delete t.height; said = NaN; }
    if (!(said > 0)) added++;
    // A single ridge or tip over wings and courtyards would be a tent over the whole palace, so there the measured roof replaces the map's word for it.
    if (/^(hipped|gabled|half-hipped|side_hipped|pyramidal|mansard|gambrel)$/.test(t["roof:shape"] ?? "") && (yards.length || ring.length > 10)) { delete t["roof:shape"]; delete t["roof:height"]; }
    if (roof.rise && area(ring) >= 40) b.official = { eaves: roof.eaves, rise: roof.rise, shape: roof.kind, across: roof.across, color: paint(seen), church };
    else if (!(said > 0)) t.height = top.toFixed(1);
    const [x0, y0, x1, y1] = ring.reduce(([a, c, d, e], [x, y]) => [Math.min(a, x), Math.min(c, y), Math.max(d, x), Math.max(e, y)], [Infinity, Infinity, -Infinity, -Infinity]);
    let own = false;
    for (let i = Math.floor(x0 / 40); i <= Math.floor(x1 / 40) && !own; i++) for (let j = Math.floor(y0 / 40); j <= Math.floor(y1 / 40); j++) if (known.has(`${i},${j}`)) { own = true; break; }
    if (own) continue;
    let k = 0;
    if (roof.raised) for (const r of towersOf(ring, roof.raised.spots)) section(b, k++, r, { height: roof.raised.up.toFixed(1) });
    // Towers stand along the building's longest wall.
    let long = 0, turn = 0;
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > long) [long, turn] = [d, Math.atan2(q[1] - p[1], q[0] - p[0])]; });
    if (!roof.raised) for (const s of spiresOf(read([...mine]), (top + (church ? 4 : 7)) * 10, church ? 400 : 160)) {
      const w = Math.sqrt(s.size), x = (s.c - half) * 2, y = (half - s.r) * 2, corners = s.shape === "dome" ? 10 : 4, far = corners === 4 ? w * Math.SQRT2 : w * 1.13;
      section(b, k++, Array.from({ length: corners }, (_, i) => { const a = turn + ((i + 0.5) / corners) * 2 * Math.PI; return [x + Math.cos(a) * far, y + Math.sin(a) * far]; }), { height: s.top.toFixed(1), min_height: Math.max(0, roof.eaves - 1).toFixed(1), ...(s.shape !== "flat" && { "roof:shape": s.shape, "roof:height": s.rise.toFixed(1) }), "roof:colour": paint(s.spots) });
    }
  }
  if (differ.length) say(`${differ.length} heights on the map are far from the city's, so check these by hand: ${differ.sort((a, b) => b[0] - a[0]).slice(0, 30).map(([, d]) => d).join(", ")}`);
  return { added, sections };
}

/** Single trees that the city looks after. It doesn't record how tall they are, so each gets a typical height: 71 is a tree, and conifers are 1. */
export async function pragueTrees([s, w, n, e]) {
  const out = [], PAGE = 2000, east = OFF.east / (METERS * Math.cos((s * Math.PI) / 180)), north = OFF.north / METERS;
  for (let from = 0; ; from += PAGE) {
    const { features, error, exceededTransferLimit } = await getJson(`${TREES}/query?${new URLSearchParams({ where: "kod_vp=71", geometry: [w, s, e, n].join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", outFields: "objectid,kod_drevin", orderByFields: "objectid", resultOffset: from, resultRecordCount: PAGE, f: "json" })}`, { timeout: 60_000 });
    if (!features) throw new Error(error?.message ?? "no trees came back");
    // Each tree comes as a list of one spot.
    for (const { attributes: a, geometry: g } of features) for (const [lon, lat] of g?.points ?? []) out.push({ lon: lon - east, lat: lat - north, tall: 7 + ((a.objectid * 7919) % 100) / 14 });
    if (!exceededTransferLimit && features.length < PAGE) return out;
  }
}
