// Checks every place, building and business before a pull request. The same checks run on GitHub.
import { trianglesOf } from "./engine/heavy.ts";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { area, inside, project } from "./builder/geo.mjs";
import { MIN_PEOPLE } from "./builder/places.mjs";
import { LANGUAGES } from "./builder/languages.mjs";
import { NORTHMOST } from "./engine/grid.ts";
import { EDGES } from "./engine/pit.ts";
import { CLOSED } from "./sources.mjs";
import { adviseOn, baseOf, before, changedSince, checkContribution, citesWiki, OWNERS } from "./changed.mjs";

const MB = 1024 * 1024, HEX = /^#[0-9a-f]{6}$/i, DAY = /^\d{4}-\d{2}-\d{2}$/, ID = /^[nwr]\d+$/, NAME = /^[a-z0-9-]+$/;
const FACTS = ["height", "floors", "year", "architect", "style", "use", "address", "material", "renovated"];
const BUSINESS = ["id", "name", "category", "at", "building", "address", "website", "hours", "source", "checked", "by"];
const FILES = /^(place\.json|scene\.json|facts\.json|street\.json|about\.json|border\.json|sights\.json|trees\.bin|(near|mid|far|beyond)(-small)?\.webp|preview\.jpg|preview-small\.webp)$/;

// A place's page is the last part of its id, so /boston for us/boston. These belong to the site's own pages. `site/src/lib/language.ts` has the same names, and the tests compare them.
export const TAKEN = ["about", "api", "avatars", "badges", "brand", "certificates", "contribute", "contributors", "drive", "explore", "music", "passport", "places", "privacy", "share", "shared-map", "tours", "use", "viewer"];
/** Whether a place's address is its own, and it names no country as its region. */
export function checkAddress(place, others) {
  const said = [], slug = `${place.id}`.split("/").at(-1), twin = others.find((o) => o !== place.id && o.split("/").at(-1) === slug);
  // Two letters would look like a language, such as /fr.
  if (!/^[a-z][a-z0-9-]{2,}$/.test(slug)) said.push(`its address /${slug} needs at least three characters, starting with a letter. Use a longer name with "--name"`);
  if (TAKEN.includes(slug)) said.push(`its address /${slug} is a page of the site. Add the state or province to its folder's name`);
  if (twin) said.push(`its address /${slug} belongs to ${twin}. Add the state or province to this folder's name, such as portland-maine`);
  if (place.region && place.region === place.country) said.push("\"region\" must be a state or province, or null. The site never shows a country");
  return said;
}

const link = (v, what) => {
  let u;
  try { u = new URL(v); } catch { return `${what} must be a full web address`; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return `${what} must be a web address`;
  return CLOSED.test(u.hostname) ? `${what} can't be ${u.hostname}. Use the official website or an open source instead` : null;
};
const day = (v) => (DAY.test(v ?? "") && !Number.isNaN(Date.parse(v)) && Date.parse(v) <= Date.now() + 864e5 ? null : "needs a \"checked\" date such as 2026-12-23, not in the future");
const spot = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 180;
const text = (v, most) => typeof v === "string" && v.trim().length > 0 && v.length <= most;

/** How far a point is from an outline, or 0 inside it. */
const away = (p, ring) => (inside(p, ring) ? 0 : Math.min(...ring.map((a, i) => {
  const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
})));

export function checkBuilding(b, file, { center, outlines }) {
  const bad = [], say = (m) => m && bad.push(m);
  if (!ID.test(b.id ?? "")) return ["\"id\" must be the building's map id, such as w123456"];
  if (file !== `${b.id}.json`) say(`the file must be named ${b.id}.json`);
  if (!text(b.name, 120)) say("needs a \"name\"");
  if (!text(b.by, 60)) say("needs \"by\", your GitHub username");
  for (const k of Object.keys(b)) if (!["id", "name", "by", "facts", "sections", "shapeSources", "notes"].includes(k)) say(`"${k}" isn't a field we use`);
  for (const [k, f] of Object.entries(b.facts ?? {})) {
    if (!FACTS.includes(k)) say(`"${k}" isn't a fact we keep. Use ${FACTS.join(", ")}`);
    if (typeof f?.value !== "number" && !text(f?.value, 200)) say(`${k} needs a "value"`);
    say(link(f?.source, `${k}'s source`));
    if (day(f?.checked)) say(`${k} ${day(f?.checked)}`);
  }
  if (!b.sections?.length && !Object.keys(b.facts ?? {}).length) say("needs at least one fact or one section");
  const home = outlines.get(b.id);
  if (!home) say(`${b.id} isn't a building on this map`);
  if (b.sections && (!Array.isArray(b.sections) || b.sections.length > 2000)) return [...bad, "\"sections\" must be a list of at most 2,000"];
  if (b.notes !== undefined && !text(b.notes, 600)) say("\"notes\" must be text of at most 600 characters");
  if (b.sections?.length && !b.shapeSources?.length) say("needs \"shapeSources\", a list of the pages its shape and colors came from");
  if (b.shapeSources !== undefined && !Array.isArray(b.shapeSources)) say("\"shapeSources\" must be a list");
  else for (const s of b.shapeSources ?? []) say(link(s, "each shape source"));
  // Half meters from the center, like the map, but not rounded.
  const kx = 111320 * Math.cos((center[0] * Math.PI) / 180) * 2;
  (b.sections ?? []).forEach((s, i) => {
    const at = `section ${i + 1}`;
    if (!Array.isArray(s.outline) || s.outline.length < 3 || s.outline.length > 200 || !s.outline.every(spot)) return say(`${at} needs an "outline" of 3 to 200 [latitude, longitude] corners`);
    const ring = s.outline.map(([lat, lon]) => [(lon - center[1]) * kx, (lat - center[0]) * 111320 * 2]);
    if (Math.abs(area(ring)) < 0.02) say(`${at} is smaller than 0.02 square meters`);
    if (home && !ring.every((p) => home.some((h) => away(p, h) <= 30))) say(`${at} sits more than 15 m outside the real building`);
    if (!(s.top > 0 && s.top <= 850)) say(`${at} needs a "top" in meters, up to 850`);
    if (s.base !== undefined && !(s.base >= 0 && s.base < s.top)) say(`${at}'s "base" must be below its top`);
    if (s.roofHeight !== undefined && !(s.roofHeight >= 0 && s.roofHeight <= s.top - (s.base ?? 0))) say(`${at}'s "roofHeight" must fit inside the section`);
    if (s.roof && !["flat", "pointed", "dome", "gable", "slope"].includes(s.roof)) say(`${at}'s roof must be flat, pointed, dome, gable or slope`);
    if (s.windows && !["auto", "separate", "glass", "bands", "none"].includes(s.windows)) say(`${at}'s windows must be auto, separate, glass, bands or none`);
    if (s.ridge !== undefined && !["long", "short"].includes(s.ridge)) say(`${at}'s ridge must be long or short`);
    for (const c of ["wall", "roofColor"]) if (s[c] !== undefined && !HEX.test(s[c])) say(`${at}'s "${c}" must be a color such as #cdc3b1`);
  });
  // Up close every section is drawn, on phones too.
  const triangles = bad.length ? 0 : (b.sections ?? []).reduce((n, s) => n + trianglesOf([0, 0, s.roof === "dome" ? 2 : s.roof === "pointed" ? 1 : 0, 0, 0, 0, "", "", 0, 0, ...s.outline.flat()]), 0);
  if (triangles > 45_000) say(`has about ${Math.round(triangles / 1000)},000 triangles, over the limit of 45,000. Use a 3D model instead, which can hold more: see "Add a 3D model of a landmark" in AGENTS.md`);
  const said = b.facts?.height?.value, tallest = Math.max(0, ...(b.sections ?? []).map((s) => s.top));
  if (typeof said === "number" && tallest && Math.abs(said - tallest) > Math.max(3, said * 0.05)) say(`the shape is ${tallest} m tall, but the height fact says ${said} m`);
  return bad;
}

export function checkBusiness(b, file, { center, reach, outlines }) {
  const bad = [], say = (m) => m && bad.push(m);
  if (!NAME.test(b.id ?? "") || file !== `${b.id}.json`) say("\"id\" must be simple, such as blue-bottle-ferry-building, and match the file name");
  for (const k of Object.keys(b)) if (!BUSINESS.includes(k)) say(`"${k}" isn't a field we use. Phone numbers, reviews and ads stay out`);
  for (const [k, n] of [["name", 100], ["category", 40], ["by", 60]]) if (!text(b[k], n)) say(`needs "${k}"`);
  if (!spot(b.at)) say("needs \"at\", as [latitude, longitude]");
  else { const { to } = project(center), p = to({ lat: b.at[0], lon: b.at[1] }); if (Math.max(...p.map(Math.abs)) > reach * 2) say("is outside this map"); }
  if (b.building !== undefined && !outlines.has(b.building)) say(`"building" ${b.building} isn't on this map`);
  say(link(b.website, "website"));
  say(link(b.source, "source"));
  if (day(b.checked)) say(day(b.checked));
  return bad;
}

const BRIDGE = ["id", "name", "by", "type", "facts", "deck", "width", "color", "towerColor", "legs", "legThickness", "towerWidth", "crossbars", "braced", "cables", "lowest", "stays", "backStays", "arch", "mast", "towers", "ends", "shapeSources", "notes"];
export function checkBridge(b, file) {
  const bad = [], say = (m) => m && bad.push(m), size = (v, most) => typeof v === "number" && v > 0 && v <= most;
  if (!NAME.test(b.id ?? "") || file !== `${b.id}.json`) say("\"id\" must be simple, such as brooklyn-bridge, and match the file name");
  for (const k of Object.keys(b)) if (!BRIDGE.includes(k)) say(`"${k}" isn't a field we use`);
  for (const [k, n] of [["name", 120], ["by", 60]]) if (!text(b[k], n)) say(`needs "${k}"`);
  if (!["suspension", "truss", "stayed", "arch"].includes(b.type)) say("\"type\" must be suspension, truss, stayed or arch");
  const a = b.arch;
  if (b.type === "arch" && !(size(a?.top, 400) && size(a.thick, 100) && size(a.endThick, 150) && size(a.apart, 100) && a.foot >= 0 && a.top > b.deck && a.top - a.thick > a.foot && a.foot + a.endThick < a.top && (a.panels === undefined || (Number.isInteger(a.panels) && a.panels >= 4 && a.panels <= 60)))) say("needs \"arch\", with its \"top\", \"foot\", \"thick\", \"endThick\" and \"apart\" in meters");
  if (b.type !== "arch" && a !== undefined) say("\"arch\" is only for bridges of that type");
  if (!size(b.deck, 200)) say("needs \"deck\", the road's height over the water in meters");
  if (!size(b.width, 100)) say("needs \"width\" in meters");
  if (b.legs !== undefined && !(Number.isInteger(b.legs) && b.legs >= 2 && b.legs <= 6)) say("\"legs\" must be from 2 to 6");
  if (b.stays !== undefined && !(Number.isInteger(b.stays) && b.stays >= 2 && b.stays <= 40)) say("\"stays\" must be from 2 to 40");
  if (b.backStays !== undefined && !["middle", "sides"].includes(b.backStays)) say("\"backStays\" must be middle or sides");
  if (b.mast !== undefined && !(b.type === "stayed" && size(b.mast?.base, 30) && size(b.mast?.tip, 30) && (b.mast.metalFrom === undefined || size(b.mast.metalFrom, 400)) && (b.mast.metal === undefined || HEX.test(b.mast.metal)))) say("\"mast\" is for stayed bridges, and needs \"base\" and \"tip\", half its thickness in meters at the foot and the top");
  for (const c of ["color", "towerColor"]) if ((c === "color" || b[c] !== undefined) && !HEX.test(b[c] ?? "")) say(`"${c}" must be a color such as #a89b88`);
  if (!Array.isArray(b.towers) || b.towers.length < 2 || b.towers.length > 12 || !b.towers.every((t) => spot(t?.at) && t.top > b.deck && t.top <= 400)) say("needs \"towers\", at least two, each with \"at\" and a \"top\" above the road");
  if (!Array.isArray(b.ends) || b.ends.length !== 2 || !b.ends.every(spot)) say("needs \"ends\", the two spots where its cables or trusses meet the ground");
  if (!b.shapeSources?.length) say("needs \"shapeSources\"");
  else for (const s of b.shapeSources) say(link(s, "each shape source"));
  for (const [k, f] of Object.entries(b.facts ?? {})) { if (!FACTS.includes(k)) say(`"${k}" isn't a fact we keep`); say(link(f?.source, `${k}'s source`)); if (day(f?.checked)) say(`${k} ${day(f?.checked)}`); }
  if (b.notes !== undefined && !text(b.notes, 600)) say("\"notes\" must be text of at most 600 characters");
  return bad;
}

const MODEL = ["id", "name", "building", "by", "at", "source", "license", "partly", "near", "replaces", "road", "notes", "corners", "faces"];
const OPEN = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "CC0-1.0", "CC-BY-4.0", "ODbL-1.0"], KINDS = ["plain", "windows", "glass", "stone", "bands", "lit"];
/** The height of a map's lowest ground above its zero. A measured map counts from the sea, so an inland city's is far above it. */
export function lowestOf(hills) {
  let at = 0, low = Infinity;
  for (const v of hills?.steps ?? []) { at += v; if (at < low) low = at; }
  return Number.isFinite(low) ? low / 10 : 0;
}

export function checkModel(m, file, { center, reach, outlines, low = 0 }) {
  const bad = [], say = (x) => x && bad.push(x);
  if (!NAME.test(m.id ?? "") || file !== `${m.id}.json`) say("\"id\" must be simple, such as tower-bridge, and match the file name");
  for (const k of Object.keys(m)) if (!MODEL.includes(k)) say(`"${k}" isn't a field we use`);
  for (const [k, n] of [["name", 120], ["by", 60]]) if (!text(m[k], n)) say(`needs "${k}"`);
  if (!ID.test(m.building ?? "") || !outlines.has(m.building)) say("\"building\" must be a map id on this map");
  if (m.replaces !== undefined && !(Array.isArray(m.replaces) && m.replaces.every((id) => ID.test(id)))) say("\"replaces\" must be a list of map ids");
  for (const k of ["partly", "near"]) if (m[k] !== undefined && typeof m[k] !== "boolean") say(`"${k}" must be true or false`);
  if (!spot(m.at)) say("needs \"at\", as [latitude, longitude]");
  else if (Math.max(...project(center).to({ lat: m.at[0], lon: m.at[1] }).map(Math.abs)) > reach * 2) say("is outside this map");
  say(link(m.source, "source"));
  if (!OPEN.includes(m.license)) say(`"license" must be one of ${OPEN.join(", ")}`);
  if (!text(m.notes, 600)) say("needs \"notes\" of at most 600 characters, saying how the shape was made");
  // A road stands over the lowest ground, by 200 m at most.
  const high = (h) => h > low && h <= low + 200;
  if (m.road !== undefined && !(high(m.road?.height) && m.road.width > 0 && m.road.width <= 100 && Array.isArray(m.road.ends) && m.road.ends.length === 2 && m.road.ends.every(spot))) say(`"road" needs a height from ${low} to ${low + 200} m, a width and two ends`);
  if (m.road?.along !== undefined && !(Array.isArray(m.road.along) && m.road.along.length > 1 && m.road.along.length <= 200 && m.road.along.every((q) => Array.isArray(q) && q.length === 3 && spot(q.slice(0, 2)) && high(q[2])))) say(`"road" needs "along" as a list of [latitude, longitude, height], with heights from ${low} to ${low + 200} m`);
  if (!Array.isArray(m.corners) || m.corners.length < 9 || m.corners.length % 3 || !m.corners.every(Number.isInteger)) return [...bad, "\"corners\" must be whole decimeters, three for each corner"];
  if (!Array.isArray(m.faces) || !m.faces.length) return [...bad, "needs \"faces\""];
  const count = m.corners.length / 3, at = [0, 0, 0];
  let wide = 0, top = 0;
  m.corners.forEach((d, i) => { at[i % 3] += d; if (i % 3 === 1) top = Math.max(top, at[1]); else wide = Math.max(wide, Math.abs(at[i % 3])); });
  if (wide > 5000) say("reaches more than 500 m from its own spot");
  if (top > 8500) say("is taller than 850 m");
  m.faces.forEach(([color, kind, ...f], i) => {
    if (!HEX.test(color ?? "")) say(`face group ${i + 1} needs a color such as #cdc3b1`);
    if (!KINDS.includes(kind)) say(`face group ${i + 1} must be ${KINDS.join(", ")}`);
    if (!f.length || f.length % 3 || !f.every((n) => Number.isInteger(n) && n >= 0 && n < count)) say(`face group ${i + 1} must list its corners in threes`);
  });
  if (JSON.stringify(m).length > 600 * 1024) say("is over the 600 KB limit for one model. Simplify it");
  return bad;
}

const SHOP = ["id", "name", "kind", "at", "cuisine", "address", "website", "hours", "level", "checked"];
/** `street.json` is made by a command, so only its shape is checked. */
export function checkStreet({ source, read, shops, timeZone, raised, buried }, { center, reach }) {
  if (!/OpenStreetMap/.test(source ?? "") || !DAY.test(read ?? "") || !Array.isArray(shops)) return ["must be made with npm run street"];
  const bad = [], ids = new Set(), { to } = project(center);
  try { new Intl.DateTimeFormat("en", { timeZone }); } catch { bad.push(`"${timeZone}" isn't a time zone`); }
  if (![...Object.keys(raised ?? {}), ...(buried ?? [])].every((id) => ID.test(id)) || !Object.values(raised ?? {}).every((v) => v === "bridge" || v >= 0)) bad.push("raised and buried buildings need map ids");
  for (const s of shops) {
    const say = (m) => m && bad.push(`${s.id}: ${m}`);
    if (!/^[nwr]\d+$/.test(s.id ?? "") || ids.has(s.id)) say("needs its own map id");
    ids.add(s.id);
    for (const k of Object.keys(s)) if (!SHOP.includes(k)) say(`"${k}" isn't a field we use`);
    if (!text(s.name, 200) || !text(s.kind, 100)) say("needs a name and a kind");
    if (!spot(s.at) || Math.max(...to({ lat: s.at[0], lon: s.at[1] }).map(Math.abs)) > reach * 2 + 200) say("is outside this map");
    if (s.website !== undefined) say(link(s.website, "website"));
  }
  return bad;
}
const ABOUT = ["address", "hours", "entry", "record", "material", "website", "year", "architect", "style", "heritage", "named", "doubt"];
export function checkAbout({ license, read, names, buildings, areas, stories }) {
  if (license !== "ODbL" || !DAY.test(read ?? "") || !buildings || stories) return ["must be made with npm run about"];
  const bad = Object.entries(names ?? {}).filter(([q, n]) => !/^Q\d+$/.test(q) || !text(n.en, 300)).map(([q]) => `${q} needs a name in English`);
  for (const a of areas ?? []) if (!text(a.name, 100) || !Array.isArray(a.in) || !a.in.every((id) => ID.test(id))) bad.push("a neighborhood needs a name and its buildings");
  for (const [id, b] of Object.entries(buildings)) {
    const say = (m) => m && bad.push(`${id}: ${m}`);
    if (!ID.test(id)) say("isn't a map id");
    for (const k of Object.keys(b)) if (!ABOUT.includes(k)) say(`"${k}" isn't a field we use`);
    for (const k of ["website", "record"]) if (b[k] !== undefined) say(link(b[k], k));
    if (b.entry !== undefined && !["free", "ticket"].includes(b.entry)) say("\"entry\" must be free or ticket");
  }
  return bad;
}
/** What a park's named spot can be. */
const SPOTS = ["camp", "icefall"];
/** `named` in `place.json` lists more spots to name in a park, most important first. */
export const checkNamed = (named) => (Array.isArray(named) ? named : [{}]).filter((n) => !/^n\d+$/.test(n.id ?? "") || !SPOTS.includes(n.kind) || !text(n.name, 60)).map((n) => `"named" ${n.id ?? ""} needs an OpenStreetMap node as "id", a "name", and a "kind": ${SPOTS.join(" or ")}`);
const LANDMARK = ["id", "name", "names", "also", "wikidata", "shape"], BLOCK = ["ends", "width", "low", "high"];
/** The blocks that make a landmark clickable when the map has no building for it, such as a bridge. */
const checkBlocks = (shape) => (Array.isArray(shape) && shape.length > 0 && shape.length <= 20 && shape.every((b) => b && Object.keys(b).every((k) => BLOCK.includes(k)) && Array.isArray(b.ends) && b.ends.length === 2 && b.ends.every(spot) && String(b.ends[0]) !== String(b.ends[1]) && b.width > 0 && b.width <= 300 && b.low >= -20 && b.high > b.low && b.high <= 900) ? null : "needs a \"shape\" of 1 to 20 blocks, each with two \"ends\", a \"width\", and \"low\" and \"high\" in meters above the map's zero");
/** `landmarks` in `place.json` is the place's tour: its five best-known landmarks. `known` holds every id people can click. */
export function checkLandmarks(landmarks, known) {
  if (!Array.isArray(landmarks) || landmarks.length !== 5) return ["\"landmarks\" must list the place's top five landmarks for its tour. See \"List its five landmarks\" in AGENTS.md"];
  const bad = [], seen = new Set();
  landmarks.forEach((l, i) => {
    const say = (m) => bad.push(`landmark ${i + 1} (${l?.name ?? l?.id ?? "empty"}) ${m}`), ids = [l?.id, ...(Array.isArray(l?.also) ? l.also : [])];
    if (!text(l?.name, 60)) say("needs a \"name\" of at most 60 letters");
    for (const k of Object.keys(l ?? {})) if (!LANDMARK.includes(k)) say(`has "${k}", which isn't a field we use`);
    if (l?.also !== undefined && !Array.isArray(l.also)) say("needs a list of map ids in \"also\"");
    if (l?.shape !== undefined && checkBlocks(l.shape)) say(checkBlocks(l.shape));
    if (l?.wikidata !== undefined && !/^Q\d+$/.test(l.wikidata)) say("needs a \"wikidata\" such as Q243");
    for (const [k, n] of Object.entries(l?.names ?? {})) if (!LANGUAGES.includes(k) || !text(n, 80)) say(`has a name in "${k}" that can't be used`);
    for (const id of ids) {
      if (!known.has(id)) say(`can't be clicked, because ${id ?? "it"} isn't a building or a named sight on this map`);
      if (seen.has(id)) say(`repeats ${id}`);
      seen.add(id);
    }
  });
  return bad;
}
/** `sights.json` holds the pages of a park's peaks, waterfalls and other named spots. */
export function checkSights({ license, read, sights }) {
  if (license !== "ODbL" || !DAY.test(read ?? "") || !sights || Object.values(sights).some((s) => s.story)) return ["must be made with npm run sights"];
  return Object.entries(sights).filter(([id, s]) => !/^n\d+$/.test(id) || !text(s.name, 120) || !["peak", "fall", ...SPOTS].includes(s.kind) || s.at?.length !== 2 || !s.at.every(Number.isFinite) || (s.website && !/^https?:\/\//.test(s.website))).map(([id]) => `${id} needs a name, a kind and a spot`);
}

/** Every building's outline by map id, in half meters. */
export function outlinesOf(scene) {
  const out = new Map(), pairs = (f) => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1]]); return r; };
  const add = (id, ring) => { if (id) out.set(id, [...(out.get(id) ?? []), ring]); };
  for (const [id, , ...f] of scene.buildings) add(id, pairs(f));
  for (const p of scene.parts ?? []) add(p[9], pairs(p.slice(10)));
  for (const m of scene.models ?? []) {
    const s = [0, 0, 0], xs = [], ys = [];
    for (let i = 0; i < m.corners.length; i += 3) { for (const j of [0, 1, 2]) s[j] += m.corners[i + j]; xs.push(s[0] / 5); ys.push(s[2] / 5); }
    const [a, b, c, d] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    add(m.id, [[a, b], [c, b], [c, d], [a, d]]);
  }
  return out;
}

export const placeFolders = (root = "places") => readdirSync(root).filter((c) => statSync(join(root, c)).isDirectory()).flatMap((c) => readdirSync(join(root, c)).filter((p) => statSync(join(root, c, p)).isDirectory()).map((p) => join(root, c, p)));

/** Waterfalls, and the country beyond the edge of a mountain map. */
export function checkWild({ hills, beyond, falls, reach }) {
  const bad = [];
  if (beyond) {
    const { half, across, ring, steps } = beyond, inner = across - 1 - 2 * ring;
    if (!hills) bad.push("\"beyond\" needs \"hills\" in the middle");
    else if (!(Number.isInteger(across) && ring > 0 && inner > 0) || steps?.length !== across * across || !steps.every(Number.isInteger)) bad.push("\"beyond\" isn't a full square of heights. Run \"npm run new\" again");
    else if (Math.abs((half * inner) / (across - 1) - hills.half) > 0.5) bad.push("\"beyond\" doesn't meet the edge of \"hills\". Run \"npm run new\" again");
  }
  for (const [name, tall, fame, ...path] of falls ?? []) if (!text(name, 120) || !(fame >= 0) || !(tall > 0 && tall < 1000) || path.length < 4 || path.length % 2 || !path.every((v) => Number.isInteger(v) && Math.abs(v) <= reach * 2.2)) bad.push(`the waterfall ${name} needs a name, a height and a path on this map`);
  return bad;
}

/** The most a visitor downloads to open a place. */
const DOWNLOAD = 10 * MB;
/** How much of a file a visitor downloads. Data travels compressed, a phone gets the small photos instead of the full ones, and preview pictures aren't part of the map. */
export const downloadOf = (name, bytes) => (/-small\.webp$|^preview\./.test(name) ? 0 : /\.webp$/.test(name) ? bytes.length : gzipSync(bytes).length);

/** Landmarks' detailed versions, which load only when someone comes close. Each needs a full file and a smaller one for phones. */
export function checkNear(ids, files, read) {
  const bad = [], wanted = ids.flatMap((id) => [`${id}.bin`, `${id}-small.bin`]);
  for (const f of files) if (!wanted.includes(f)) bad.push(`${f} belongs to no model with "near": true`);
  for (const f of wanted) {
    if (!files.includes(f)) { bad.push(`${f} is missing`); continue; }
    const file = read(f), size = file.length;
    // A phone gets the small file, so only the other one may be twice as heavy.
    const more = f.endsWith("-small.bin") ? 1 : 2;
    if (size > more * 600 * 1024) bad.push(`${f} downloads ${Math.round(size / 1024)} KB, over the ${more * 600} KB limit. Simplify it`);
    try {
      const bytes = gunzipSync(file, { maxOutputLength: 40 * MB }), long = bytes.readUInt32LE(0), h = JSON.parse(bytes.subarray(4, 4 + long).toString());
      if (h.faces > more * 130_000) bad.push(`${f} has ${h.faces} triangles, over the limit of ${(more * 130_000).toLocaleString("en")}`);
      if (4 + long + h.faces * 9 + h.corners * 15 + h.drawn * 4 + h.picture !== bytes.length) bad.push(`${f} is cut short`);
      else if (h.corners > more * 260_000) bad.push(`${f} has ${h.corners} corners, over the limit of ${(more * 260_000).toLocaleString("en")}`);
    } catch { bad.push(`${f} can't be read`); }
  }
  return bad;
}

/** `border.json` holds the city's real border, where roaming changes to the next city. */
export function checkBorder({ source, checked, rings }, { center, reach }) {
  const bad = [];
  if (!/^https:\/\/www\.openstreetmap\.org\/(relation|way)\/\d+$/.test(source ?? "") || !/^\d{4}-\d\d-\d\d$/.test(checked ?? "")) bad.push("needs its OpenStreetMap \"source\" and the day it was \"checked\"");
  if (!Array.isArray(rings) || !rings.length || !rings.every((r) => Array.isArray(r) && r.length > 2 && r.every(spot))) return [...bad, "\"rings\" must be lists of [latitude, longitude]"];
  if (rings.reduce((n, r) => n + r.length, 0) > 4000) bad.push("has more than 4,000 points. Run \"npm run border\" again");
  // The middle of a map can be a little outside a city with ragged edges.
  const wide = Math.cos((center[0] * Math.PI) / 180) * 111320, to = ([lat, lon]) => [(lon - center[1]) * wide, (lat - center[0]) * 111320];
  let is = false, near = Infinity;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = to(r[j]), [bx, by] = to(r[i]), dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    if (ay > 0 !== by > 0 && ax - (ay * dx) / dy > 0) is = !is;
    near = Math.min(near, Math.hypot(ax + t * dx, ay + t * dy));
  }
  if (!is && !(near < reach / 4)) bad.push("is far from the middle of the map, so it may be another city's");
  return bad;
}

/** Maps can only join when it is known how high each one's zero is, and where it is on the world grid. */
export function checkJoins(place, scene) {
  const bad = [], low = scene.hills?.low, { elevation } = place, real = (v) => Number.isFinite(v) && v > -430 && v < 9000;
  if (low === undefined && elevation === undefined) bad.push("doesn't say how high above the sea its zero is. Run \"npm run elevation\" for this place");
  else if (low !== undefined && elevation !== undefined) bad.push("\"elevation\" is only for a map whose heights don't have their own \"low\". Take it out");
  else if (!real(low ?? elevation)) bad.push(`its zero can't be ${low ?? elevation} m above the sea`);
  if (spot(place.center) && Math.abs(place.center[0]) + scene.reach / 111320 > NORTHMOST) bad.push("is too close to a pole for the world map grid, which ends at 85 degrees");
  return bad;
}

/** Squares and stairs below the street, in place.json. */
export function checkPits(pits, { center, reach }) {
  if (!Array.isArray(pits)) return ["\"pits\" must be a list"];
  const bad = [], { to } = project(center), near = (p) => spot(p) && to({ lat: p[0], lon: p[1] }).every((v) => Math.abs(v) / 2 < reach);
  pits.forEach((p, i) => {
    const say = (m) => bad.push(`pit ${p?.name ?? i + 1} ${m}`);
    if (!text(p?.name, 80)) say("needs a \"name\"");
    if (!Array.isArray(p?.edge) || p.edge.length < 3 || !p.edge.every((c) => c?.length === 2 && near(c))) say("needs an \"edge\" of three or more [latitude, longitude] corners on the map");
    if (!p?.floor?.length || !p.floor.every((f) => f?.length > 2 && f.every((c) => c?.length === 3 && near(c.slice(0, 2)) && Number.isFinite(c[2])))) say("needs a \"floor\" of flat pieces, each with three or more [latitude, longitude, meters above the sea] corners");
  });
  const corners = pits.reduce((n, p) => n + (p?.edge?.length ?? 0), 0);
  if (corners > EDGES) bad.push(`the edges of all pits have ${corners} corners, over the limit of ${EDGES}`);
  return bad;
}

export function checkPlace(folder) {
  const bad = [], say = (where, m) => bad.push(`${where}: ${m}`), read = (f) => JSON.parse(readFileSync(join(folder, f), "utf8"));
  let place, scene, size = 0;
  for (const f of readdirSync(folder)) {
    if (f === "buildings" || f === "businesses" || f === "bridges" || f === "models" || f === "near" || f === ".DS_Store") continue;
    if (!FILES.test(f)) say(f, "isn't a file we use. Places hold data only, never code");
    // These load later: the shops when someone walks the streets, and the rest in small pieces, one building at a time.
    else if (f === "street.json" || f === "about.json" || f === "sights.json" || f === "border.json") { const { size: big } = statSync(join(folder, f)); if (big > 6 * MB) say("size", `${f} is ${(big / MB).toFixed(1)} MB, over its 6 MB limit`); }
    else size += downloadOf(f, readFileSync(join(folder, f)));
  }
  try { place = read("place.json"); scene = read("scene.json"); if (existsSync(join(folder, "facts.json"))) read("facts.json"); } catch (e) { return { bad: [`${folder}: ${e.message}`], edits: 0 }; }
  if (size > DOWNLOAD) say("size", `opening this place downloads ${(size / MB).toFixed(1)} MB, over the ${DOWNLOAD / MB} MB limit`);
  const detailed = existsSync(join(folder, "models")) ? readdirSync(join(folder, "models")).filter((f) => f.endsWith(".json")).map((f) => read(`models/${f}`)).filter((m) => m.near).map((m) => m.id) : [], files = existsSync(join(folder, "near")) ? readdirSync(join(folder, "near")).filter((f) => f !== ".DS_Store") : [];
  for (const m of checkNear(detailed, files, (f) => readFileSync(join(folder, "near", f)))) say("near", m);
  if (place.id !== relative("places", folder).replaceAll("\\", "/") && !folder.endsWith(place.id)) say("place.json", "\"id\" must match its folder");
  for (const m of checkAddress(place, placeFolders().map((f) => relative("places", f).replaceAll("\\", "/")))) say("place.json", m);
  if (!place.maintainers?.length || !place.maintainers.every((m) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(m))) say("place.json", "\"maintainers\" must list the GitHub username of whoever added the place, for the contributors page");
  for (const k of ["name", "country", "style"]) if (!text(place[k], 100)) say("place.json", `needs "${k}"`);
  if (!["city", "park"].includes(place.kind)) say("place.json", "\"kind\" must be city or park");
  if (place.named) for (const m of checkNamed(place.named)) say("place.json", m);
  if (!spot(place.center)) say("place.json", "\"center\" must be [latitude, longitude]");
  if (place.kind === "city" && !(place.population >= MIN_PEOPLE) && !/college town|^Approved in /.test(place.qualifies ?? "")) say("place.json", `needs ${MIN_PEOPLE.toLocaleString("en-US")} people or more, a college, or a maintainer's approval`);
  if (!place.sources?.some((s) => /OpenStreetMap/.test(s.name))) say("place.json", "must credit OpenStreetMap in \"sources\"");
  for (const s of place.sources ?? []) { const m = link(s?.url, `the link of the source "${s?.name}"`); if (m) say("place.json", m); }
  if (!scene.buildings?.length && place.kind === "city") say("scene.json", "has no buildings");
  if (scene.banks?.some((i) => !Number.isInteger(i) || !(scene.decks?.[i]?.[0] >= 2))) say("scene.json", "\"banks\" must be places in the list of \"decks\". Run \"npm run roads\" again");
  if (scene.posts?.some((p) => p.length !== 5 || !p.every(Number.isFinite))) say("scene.json", "each of \"posts\" needs five numbers. Run \"npm run roads\" again");
  for (const m of checkJoins(place, scene)) say("place.json", m);
  if (place.pits) { if (!scene.hills) say("place.json", "has \"pits\", which need a map with hills"); else for (const m of checkPits(place.pits, { center: place.center, reach: scene.reach })) say("place.json", m); }
  for (const m of checkWild(scene)) say("scene.json", m);
  const about = { center: place.center, reach: scene.reach, outlines: outlinesOf(scene), low: lowestOf(scene.hills) }, drawn = new Set(about.outlines.keys()), shapes = (Array.isArray(place.landmarks) ? place.landmarks : []).filter((l) => l?.shape && !checkBlocks(l.shape));
  // A bridge isn't a building, but its facts are kept like one's.
  for (const l of shapes) { if (drawn.has(l.id)) say("place.json", `landmark ${l.name} is already a building on this map, so it needs no "shape"`); else about.outlines.set(l.id, []); if (!read("facts.json")[l.id]?.name) say("facts.json", `needs an entry with the "name" of ${l.name}, ${l.id}, because it has a "shape"`); }
  for (const [f, test] of [["street.json", checkStreet], ["about.json", checkAbout], ["sights.json", checkSights], ["border.json", checkBorder]]) if (existsSync(join(folder, f))) try { for (const m of test(read(f), about).slice(0, 20)) say(f, m); } catch (e) { say(f, `can't be read: ${e.message}`); }
  const shaped = existsSync(join(folder, "buildings")) ? readdirSync(join(folder, "buildings")).filter((f) => f.endsWith(".json")).flatMap((f) => { try { const b = read(`buildings/${f}`); return b.sections?.length ? [b.id] : []; } catch { return []; } }) : [];
  let sights = [];
  try { sights = Object.keys(read("sights.json").sights); } catch { /* a city has none */ }
  const known = new Set([...(scene.buildings ?? []).map((b) => b[0]), ...(scene.parts ?? []).map((p) => p[9]), ...(scene.models ?? []).map((m) => m.id), ...shaped, ...sights, ...shapes.map((l) => l.id)].filter(Boolean));
  for (const m of checkLandmarks(place.landmarks, known)) say("place.json", m);
  const names = existsSync(join(folder, "facts.json")) ? read("facts.json") : {};
  // The site looks a building up by its name.
  for (const l of Array.isArray(place.landmarks) ? place.landmarks : []) if (known.has(l?.id) && !sights.includes(l.id) && !l.shape && !names[l.id]?.name) say("facts.json", `${l.name} (${l.id}) has no "name", so the site can't look it up. "npm run ready" adds it, or add "name" to that entry yourself`);
  let edits = 0;
  for (const [kind, test] of [["buildings", checkBuilding], ["businesses", checkBusiness], ["bridges", checkBridge], ["models", checkModel]]) {
    if (!existsSync(join(folder, kind))) continue;
    for (const f of readdirSync(join(folder, kind))) {
      if (f === ".DS_Store") continue;
      edits++;
      if (!f.endsWith(".json")) { say(`${kind}/${f}`, "must be a .json file"); continue; }
      try {
        const x = read(`${kind}/${f}`);
        for (const m of test(x, f, about)) say(`${kind}/${f}`, m);
        if (kind === "models" && !place.sources?.some((s) => s.url && x.source?.startsWith(s.url))) say(`${kind}/${f}`, "comes from a project that \"sources\" in place.json doesn't credit");
      } catch (e) { say(`${kind}/${f}`, `can't be read: ${e.message}`); }
    }
  }
  return { bad, edits };
}

/** The stricter checks for the files a pull request changes in one place, and what is worth a look. */
export function checkChanges(folder, base, files, author) {
  const bad = [], path = folder.replaceAll("\\", "/"), json = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
  const place = json(join(folder, "place.json")), mine = files.filter((f) => f.startsWith(`${path}/`));
  if (!place || !mine.length) return { bad, look: [], ideas: [] };
  const wiki = [];
  const old = before(base, `${path}/place.json`);
  if (author && !old && ![author, ...OWNERS].some((n) => place.maintainers?.some((m) => m.toLowerCase() === n.toLowerCase()))) bad.push(`place.json: "maintainers" must list ${author}, who opened the pull request, so the contributors page credits them`);
  for (const f of mine) if (/\/(buildings|bridges|businesses|models)\/[^/]+\.json$/.test(f)) { const x = json(f); if (!x) continue; const was = before(base, f); if (citesWiki(x, was)) wiki.push(x.name ?? f); for (const m of checkContribution(x, was, { author, maintainers: place.maintainers })) bad.push(`${f.slice(path.length + 1)}: ${m}`); }
  const cited = wiki.length ? [`Wikipedia or Wikidata is a source for ${wiki.slice(0, 5).join(", ")}${wiki.length > 5 ? ` and ${wiki.length - 5} more` : ""}. That is fine, but if you know a better page, such as the building's own site, link that instead`] : [];
  if (!mine.some((f) => /\/(place|scene|facts)\.json$/.test(f))) return { bad, look: cited, ideas: [] };
  const scene = json(join(folder, "scene.json")), list = (kind) => (existsSync(join(folder, kind)) ? readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json")).map((f) => json(join(folder, kind, f))).filter(Boolean) : []);
  const shaped = new Set([...list("buildings").map((b) => b.id), ...list("models").flatMap((m) => [m.building, ...(m.replaces ?? [])])]);
  try { const { look, ideas } = adviseOn(place, scene, { facts: json(join(folder, "facts.json")) ?? {}, sights: json(join(folder, "sights.json"))?.sights ?? {}, outlines: outlinesOf(scene), shaped }); return { bad, look: [...cited, ...look], ideas }; } catch (e) { return { bad: [...bad, `can't be compared: ${e.message}`], look: cited, ideas: [] }; }
}

/** On GitHub, each line also shows on the pull request. */
const note = (kind, m) => { if (process.env.GITHUB_ACTIONS) console.log(`::${kind}::${m.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`); };

export async function check(target) {
  const { MOST, weightOfPlace } = await import("./weight.mjs");
  let ok = true, base = null, files = [];
  try { base = baseOf(); if (base) files = changedSince(base); } catch (e) { if (process.env.BASE) throw e; }
  for (const folder of target ? [target.replace(/\/$/, "")] : placeFolders()) {
    const { bad, edits } = checkPlace(folder), { bad: newer, look, ideas } = base ? checkChanges(folder, base, files, process.env.AUTHOR) : { bad: [], look: [], ideas: [] };
    if (!bad.length) { const size = weightOfPlace(folder); if (size > MOST) bad.push(`size: its shapes take ${Math.round(size / 1e6)} MB of graphics memory, over the ${MOST / 1e6} MB limit. Draw fewer buildings, or simplify the heaviest. See "Speed" in BUILDING.md`); }
    bad.push(...newer);
    console.log(`${bad.length ? "✗" : "✓"} ${folder}${edits ? ` (${edits} contributed)` : ""}`);
    for (const m of bad) { console.log(`    ${m}`); note("error", `${folder}: ${m}`); }
    for (const m of look) { console.log(`    ! ${m}`); note("warning", `${folder}: ${m}`); }
    if (ideas.length) console.log(`    An idea for later, never required: give ${ideas.join(", ")} a shape of their own`);
    if (bad.length) ok = false;
  }
  console.log(ok ? "\nEverything passes. Next, look at it on the running site and run npm test." : "\nFix the lines above, then run it again.");
  return ok;
}
