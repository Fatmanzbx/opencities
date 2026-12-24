// Everything the building panel says beyond facts.json: the address, how old and whose design it is, whether it is protected, and what is inside.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CLOSED } from "../sources.mjs";
import { LANGUAGES, LENGTH } from "./languages.mjs";
import { ask, chunks, linkedTo, sentencesOf, shorten, standing } from "./intros.mjs";
import { overpass, RECENT } from "./net.mjs";
import { namesOf as namesIn } from "./places.mjs";

/** The site downloads one small piece at a time, and finds a building's piece by its number. */
export const PIECES = 64;
export const pieceOf = (id) => Number(id.slice(-6).replace(/\D/g, "")) % PIECES;

const web = (v) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) && !CLOSED.test(u.hostname) ? u.href : undefined; } catch { return undefined; } };
const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));

/** Someone's house. Its address isn't shown. */
const HOME = /^(house|detached|semidetached_house|semi|terrace|bungalow|residential|cabin|farm|houseboat|static_caravan|garage|garages|shed)$/;
/** What OpenStreetMap records about one building. Nothing is guessed. */
export function fromMap(t) {
  const street = t["addr:street"], listed = t["ref:GB:nhle"] ?? t.HE_ref, us = t["ref:nrhp"];
  return tidy({
    // A range of numbers for a whole terrace reads badly, but it is what the map says.
    address: street && t["addr:housenumber"] && !(HOME.test(t.building ?? "") && !t.name) ? `${t["addr:housenumber"].replaceAll(";", ", ")} ${street}` : undefined,
    hours: t.opening_hours, entry: t.fee === "no" ? "free" : t.fee === "yes" ? "ticket" : undefined,
    record: /^\d{7}$/.test(listed ?? "") ? `https://historicengland.org.uk/listing/the-list/list-entry/${listed}` : /^\d{8}$/.test(us ?? "") ? `https://npgallery.nps.gov/AssetDetail/NRIS/${us}` : undefined,
    material: t["building:material"] && /^[a-z_]+$/.test(t["building:material"]) && t["building:material"] !== "yes" ? t["building:material"].replaceAll("_", " ") : undefined,
  });
}

/** The best values of one property. Ones an editor marked as wrong, or that ended, are left out. */
const best = (claims, p) => {
  const all = (claims[p] ?? []).filter((c) => c.rank !== "deprecated" && c.mainsnak.datavalue && !c.qualifiers?.P582), top = all.filter((c) => c.rank === "preferred");
  return (top.length ? top : all).map((c) => c.mainsnak.datavalue.value);
};
/** Kinds of entries whose founding date is when the building went up. For a museum or a church it is often when the institution began, so theirs isn't used:
 * building, structure, skyscraper, high-rise, tower block, office, apartment, hotel and theater buildings, house, terrace and tower. */
const BUILT = new Set(["Q41176", "Q811979", "Q11303", "Q18142", "Q1021645", "Q13402009", "Q63099748", "Q24354", "Q3947", "Q18814858", "Q12518"]);
/** Entries for a surname or a first name, linked by mistake in place of a person. */
const ONLY_A_NAME = new Set(["Q101352", "Q66480858", "Q202444", "Q4167410"]);
/** What Wikidata says about a building, with names still as ids. */
export function fromWikidata({ claims }) {
  const ids = (p, most = 3) => best(claims, p).map((v) => v.id).filter(Boolean).slice(0, most), architect = ids("P84"), style = ids("P149", 2), heritage = ids("P1435", 2), record = best(claims, "P1216")[0], us = best(claims, "P649")[0];
  const kinds = ids("P31", 9), began = kinds.length && kinds.every((k) => BUILT.has(k)) ? best(claims, "P571").filter((d) => d.precision >= 9 && d.time[0] === "+") : [], years = [...new Set(began.map((d) => String(Number(d.time.slice(1, 5)))))];
  return tidy({
    year: years.length === 1 ? years[0] : undefined, architect, style, heritage, named: ids("P138", 1),
    website: web(best(claims, "P856")[0]),
    record: /^\d{7}$/.test(record ?? "") ? `https://historicengland.org.uk/listing/the-list/list-entry/${record}` : /^\d{8}$/.test(us ?? "") ? `https://npgallery.nps.gov/AssetDetail/NRIS/${us}` : undefined,
  });
}

/** Wikidata has these only in traditional characters. */
const SIMPLIFIED = { "Grade I listed building": "一级登录建筑", "Grade II* listed building": "二级*登录建筑", "Grade II listed building": "二级登录建筑" };
const INSTITUTION = /^(museum|arts_centre|gallery|university|college|school|hospital|library)$/;
/** Whether the map's year is probably not when the building went up: it is the year an institution was founded, or is far from every year Wikidata gives. */
export function doubts(year, use, { claims }) {
  const mine = Number(year?.match(/^\d{4}/)?.[0]), theirs = ["P571", "P1619"].flatMap((p) => best(claims, p)).filter((d) => d.precision >= 9 && d.time[0] === "+").map((d) => Number(d.time.slice(1, 5)));
  if (!mine || !theirs.length) return false;
  const building = (claims.P31 ?? []).every((c) => BUILT.has(c.mainsnak.datavalue?.value.id));
  return (!building && INSTITUTION.test(use ?? "") && theirs.includes(mine)) || theirs.every((y) => Math.abs(y - mine) > 25);
}

/** Names of people, styles and kinds of protection in every language the site speaks. */
async function namesOf(ids) {
  const names = {};
  for (const some of chunks([...ids].sort(), 50)) {
    const { entities } = await ask("www.wikidata.org", { action: "wbgetentities", ids: some.join("|"), props: "labels|claims", languages: ["en", "mul", "zh-cn", "zh-hans", ...Object.keys(LANGUAGES)].join("|") });
    for (const id of some) {
      const l = entities[id]?.labels ?? {}, en = (l.en?.value ?? l.mul?.value)?.replace(/\.? \([^)]*\)$/, "");
      if (!en || entities[id].claims?.P31?.some((c) => ONLY_A_NAME.has(c.mainsnak.datavalue?.value.id))) continue;
      const own = { ...Object.fromEntries(Object.keys(LANGUAGES).map((k) => [k, l[k]?.value])), zh: SIMPLIFIED[en] ?? (l["zh-cn"] ?? l["zh-hans"] ?? l.zh)?.value };
      names[id] = { en, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v && v !== en)) };
    }
  }
  return names;
}

/** The same introductions from Wikipedia in the site's other languages, for buildings with an article there. */
export async function storiesIn(language, linked) {
  const titles = new Map([...linked].flatMap(([id, e]) => (e.sitelinks?.[`${language}wiki`] ? [[id, e.sitelinks[`${language}wiki`].title]] : []))), pages = new Map(), stories = {};
  for (const some of chunks([...new Set(titles.values())].sort(), 20)) {
    const { query } = await ask(`${language}.wikipedia.org`, { action: "query", prop: "extracts|info|pageprops", ppprop: "disambiguation", inprop: "url", exintro: "1", explaintext: "1", exlimit: "20", redirects: "1", ...LANGUAGES[language], titles: some.join("|") });
    const became = new Map([...(query.normalized ?? []), ...(query.converted ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to])), byTitle = new Map(query.pages.map((p) => [p.title, p]));
    for (const t of some) { let to = t; for (let i = 0; i < 4 && became.has(to); i++) to = became.get(to); const p = byTitle.get(to) ?? byTitle.get(t); if (p?.extract && !p.pageprops) pages.set(t, p); }
  }
  for (const [id, t] of [...titles].sort((a, b) => a[0].localeCompare(b[0]))) { const p = pages.get(t), text = p && shorten(p.extract, LENGTH[language] ?? 480, language); if (text) stories[id] = { text, url: p.fullurl }; }
  return stories;
}

/** Writes `about.json`. `extract` is a downloaded map, which saves asking the free service for a big city. */
export async function addAbout(folder, say, { extract } = {}) {
  const json = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = json("place.json"), scene = json("scene.json"), facts = json("facts.json"), drawn = standing(scene);
  const [lat, lon] = place.center, half = scene.reach / 111320, wide = half / Math.cos((lat * Math.PI) / 180), box = [lat - half, lon - wide, lat + half, lon + wide].map((n) => Number(n.toFixed(5)));
  const kinds = ['["addr:housenumber"]', '["opening_hours"]', '["fee"]', '["ref:GB:nhle"]', '["HE_ref"]', '["ref:nrhp"]', '["building:material"]'], buildings = {};
  const add = (id, more) => { if (drawn.has(id) && Object.keys(more).length) buildings[id] = { ...buildings[id], ...more }; };
  if (extract) { const [found] = (await import("./extract.mjs")).readExtract(extract, [['way["building"]', 'relation["building"]']], box); for (const e of found) add(`${e.type[0]}${e.id}`, fromMap(e.tags)); }
  else {
    // A big city's addresses are too much for one question.
    const rows = Math.max(1, Math.round(scene.reach / 2000));
    for (let i = 0; i < rows; i++) {
      const part = [box[0] + ((box[2] - box[0]) * i) / rows, box[1], box[0] + ((box[2] - box[0]) * (i + 1)) / rows, box[3]].map((n) => n.toFixed(5)).join(",");
      for (const e of await overpass(`[out:json][timeout:180];(${kinds.map((k) => `wr["building"]${k}(${part});`).join("")});out tags;`, { maxAge: RECENT })) add(`${e.type[0]}${e.id}`, fromMap(e.tags));
    }
  }
  const linked = await linkedTo(place, scene, facts), ids = new Set();
  for (const [id, e] of linked) { const w = fromWikidata(e); if (doubts(facts[id].year, facts[id].use, e)) { delete w.year; w.doubt = true; } for (const k of ["architect", "style", "heritage", "named"]) w[k]?.forEach((q) => ids.add(q)); add(id, { ...w, ...(buildings[id]?.record && { record: buildings[id].record }) }); }
  const names = await namesOf(ids), stories = {};
  for (const l of Object.keys(LANGUAGES)) stories[l] = await storiesIn(l, linked);
  save(folder, { read: new Date().toISOString().slice(0, 10), names, buildings, stories });
  const has = (k) => Object.values(buildings).filter((b) => b[k]).length;
  say(`Building panel: ${has("address")} addresses, ${has("year")} years, ${has("architect")} architects, ${has("style")} styles, ${has("record")} heritage records, ${has("hours")} with opening hours. Introductions: ${Object.entries(stories).map(([l, s]) => `${Object.keys(s).length} ${l}`).join(", ")}.`);
}

/** Adds the languages a place doesn't have yet, and changes nothing else about it. For when the site learns a new language. */
export async function addLanguages(folder, say) {
  const json = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = json("place.json"), about = json("about.json");
  const lacks = Object.keys(LANGUAGES).filter((l) => !place.names?.[l]), silent = Object.keys(LANGUAGES).filter((l) => !about.stories[l]);
  if (lacks.length && place.names && place.osm) { place.names = { ...place.names, ...(await namesIn(place.osm, lacks)) }; 
    // Only the names change. The rest of the file keeps the layout its author gave it.
    const text = readFileSync(join(folder, "place.json"), "utf8"), from = text.indexOf("{", text.indexOf('"names":')), short = /"names": \{\s*"\w+": \{"/.test(text);
    const inner = short ? `{\n${Object.entries(place.names).map(([l, n]) => `    "${l}": {"name": ${JSON.stringify(n.name)}, "region": ${JSON.stringify(n.region)}}`).join(",\n")}\n  }` : JSON.stringify(place.names, null, 2).replaceAll("\n", "\n  ");
    let to = from; for (let deep = 0; ; to++) { if (text[to] === "{") deep++; if (text[to] === "}" && !--deep) break; }
    writeFileSync(join(folder, "place.json"), text.slice(0, from) + inner + text.slice(to + 1));
  }
  if (silent.length) {
    const found = await namesOf(new Set(Object.keys(about.names))), linked = await linkedTo(place, json("scene.json"), json("facts.json"));
    for (const [id, had] of Object.entries(about.names)) for (const l of silent) if (found[id]?.[l] && found[id][l] !== had.en) had[l] = found[id][l];
    for (const l of silent) about.stories[l] = await storiesIn(l, linked);
    save(folder, about);
  }
  say(`${folder}: ${lacks.length ? `named in ${lacks.map((l) => `${l} (${place.names?.[l]?.name ?? "nothing found"})`).join(", ")}` : "already named in every language"}. Introductions: ${silent.map((l) => `${Object.keys(about.stories[l]).length} ${l}`).join(", ") || "nothing new"}.`);
}

function save(folder, { read, names, buildings, stories }) {
  const lines = (o) => `{\n${Object.entries(o).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}`;
  writeFileSync(join(folder, "about.json"), `{"source":"OpenStreetMap contributors, Wikidata and Wikipedia","license":"ODbL","storyLicense":"CC BY-SA 4.0","read":"${read}",\n"names":${lines(names)},\n"buildings":${lines(buildings)},\n"stories":{${Object.entries(stories).map(([l, s]) => `\n"${l}":${lines(s)}`).join(",")}}}\n`);
}

/** The shops and services on the map inside each building, by building id. */
export function insideOf(scene, center, shops) {
  const [lat0, lon0] = center, wide = 222640 * Math.cos((lat0 * Math.PI) / 180), CELL = 200, cells = new Map(), found = new Map();
  const put = (id, r) => { const xs = r.filter((_, i) => i % 2 === 0), ys = r.filter((_, i) => i % 2), b = { id, r, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; for (let x = Math.floor(b.box[0] / CELL); x <= b.box[2] / CELL; x++) for (let y = Math.floor(b.box[1] / CELL); y <= b.box[3] / CELL; y++) { const k = `${x},${y}`; cells.has(k) ? cells.get(k).push(b) : cells.set(k, [b]); } };
  for (const [id, , ...r] of scene.buildings) if (id) put(id, r);
  for (const p of scene.parts ?? []) if (p[9]) put(p[9], p.slice(10));
  const within = (r, x, y) => { let is = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) is = !is; return is; };
  for (const s of shops) {
    const x = (s.at[1] - lon0) * wide, y = (s.at[0] - lat0) * 222640, b = cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`)?.find(({ r, box }) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && within(r, x, y));
    if (b) found.has(b.id) ? found.get(b.id).push(s) : found.set(b.id, [s]);
  }
  return found;
}

const streetOf = (address) => address.replace(/^[\d\s,;–-]+[a-z]?\s+(?=\p{L})/iu, "");
/** The streets around each building that has a name but no address, nearest first, so a search can tell it from another with the same name. */
export function streetsNear(scene, facts, buildings, most = 4, reach = 220) {
  const at = standing(scene), cells = new Map(), near = {}, cell = (v) => Math.floor(v / reach);
  for (const [id, { address }] of Object.entries(buildings)) if (address && at.has(id)) { const [x, y] = at.get(id), k = `${cell(x)},${cell(y)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push([x, y, streetOf(address)]); }
  for (const [id, f] of Object.entries(facts)) {
    if (!f.name || buildings[id]?.address || !at.has(id)) continue;
    const [x, y] = at.get(id), around = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b, street] of cells.get(`${cell(x) + i},${cell(y) + j}`) ?? []) { const d = Math.hypot(a - x, b - y); if (d <= reach) around.push([d, street]); }
    const streets = [...new Set(around.sort((a, b) => a[0] - b[0]).map(([, s]) => s))].slice(0, most);
    if (streets.length) near[id] = streets;
  }
  return near;
}

/** Everything about each building in one place, cut into the pieces the site downloads. */
export function piecesOf(folder) {
  const json = (f, none) => (existsSync(join(folder, f)) ? JSON.parse(readFileSync(join(folder, f), "utf8")) : none), about = json("about.json", { names: {}, buildings: {}, stories: {} }), { intros } = json("intros.json", { intros: {} }), street = json("street.json", { shops: [] }), facts = json("facts.json", {});
  const scene = json("scene.json"), near = streetsNear(scene, facts, about.buildings), inside = insideOf(scene, json("place.json").center, street.shops), pieces = Array.from({ length: PIECES }, () => ({})), two = (text, l) => sentencesOf(text, l).slice(0, 2).join("").trim();
  for (const id of new Set([...Object.keys(about.buildings), ...Object.keys(intros), ...inside.keys(), ...Object.keys(near)])) {
    const b = { ...about.buildings[id] }, story = {}, own = facts[id]?.name?.toLowerCase();
    for (const k of ["architect", "style", "heritage", "named"]) if (b[k]) { b[k] = b[k].map((q) => about.names[q]).filter(Boolean); if (!b[k].length) delete b[k]; }
    // "Named after: shard" says nothing. A person's or a place's name does, if it is in the building's own: Chrysler the company has since been renamed Stellantis.
    if (b.named) { b.named = b.named.filter((n) => /^\p{Lu}/u.test(n.en) && n.en.toLowerCase().split(/[^\p{L}]+/u).some((w) => w.length > 3 && own?.includes(w))); if (!b.named.length) delete b.named; }
    if (intros[id]) story.en = { text: two(intros[id].text), url: intros[id].url };
    for (const [l, all] of Object.entries(about.stories)) if (all[id]) story[l] = { text: two(all[id].text, l), url: all[id].url };
    const shops = (inside.get(id) ?? []).filter((s) => s.name.toLowerCase() !== own).sort((x, y) => x.name.localeCompare(y.name)).map(({ name, kind, website }) => tidy({ name, kind, website }));
    pieces[pieceOf(id)][id] = tidy({ ...b, story: Object.keys(story).length ? story : undefined, inside: shops, near: near[id], zone: b.hours ? street.timeZone : undefined });
  }
  // A park's peaks and waterfalls have a page too.
  for (const [id, { story = {}, website }] of Object.entries(json("sights.json", { sights: {} }).sights)) pieces[pieceOf(id)][id] = tidy({ website, story: Object.keys(story).length ? Object.fromEntries(Object.entries(story).map(([l, s]) => [l, { text: two(s.text, l), url: s.url }])) : undefined });
  return pieces;
}
