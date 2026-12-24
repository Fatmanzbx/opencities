// Finds a short Wikipedia introduction for each building that has an article of its own.
import { getJson, RECENT } from "./net.mjs";

/** How far an article's location may be from the building it is about, in meters: linked by the map, or only by its name. */
const LINKED = 350, NAMED = 120;
export const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** One question at a time with a pause, as Wikipedia asks. Answers already on disk need none. */
export async function ask(host, params) {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  for (let i = 0; ; i++) {
    const began = Date.now();
    try {
      const answer = await getJson(url, { maxAge: RECENT });
      if (answer.error) throw new Error(answer.error.info);
      if (Date.now() - began > 40) await wait(1200);
      return answer;
    } catch (e) { if (i === 2) throw e; await wait(20_000 * (i + 1)); }
  }
}

const EXTRA = /\b(the|building|tower|towers|house|north|south|east|west|[nsew]|[ivx]+|\d)\b/g;
/** A name as words only, so "The Rookery Building" and "Rookery Building (Chicago)" are the same. */
export const plain = (s) => s.replace(/\s*\(.*?\)/g, "").split(",")[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/^the /, "").trim();
/** Whether an article is about a building with this name. A tower may add its own word, as "Marina City East Tower" does. */
export function sameName(building, article) {
  const a = plain(building), b = plain(article);
  if (!a || !b) return false;
  if (a === b || a.replace(/ building$/, "") === b.replace(/ building$/, "")) return true;
  return b.includes(" ") && a.startsWith(`${b} `) && !a.slice(b.length).replace(EXTRA, "").trim();
}

const GERMAN = /(?:\b(?:St|Mr|Mrs|Dr|Inc|Co|No|Jr|Sr|Mt|Nr|Str|ca|bzw|sog|geb|gest|engl|dt|ehem|urspr|Chr|Bd|vgl)|\b[A-Za-z]|\b\d{1,2})\.\s*$/;
/** Whole sentences, up to about this many characters. */
export function shorten(text, most = 620, language = "en") {
  let out = "";
  for (const s of sentencesOf(text, language)) { if (out && out.length + s.length > most) break; out += s; }
  return out.trim();
}
export function sentencesOf(text, language = "en") {
  const clean = text.replace(/\s*\((?:[^()]*(?:listen|pronounced|\/)[^()]*)\)/g, "").replace(/\(\s*[;,]?\s*\)/g, "").replace(/\s+/g, " ").replace(/ ([,.])/g, "$1").trim(), sentences = [];
  // "U.S." and "St." don't end a sentence, and neither does "19." in German, which is how it writes "19th".
  const goesOn = language === "de" ? GERMAN : /(?:\b(?:St|Mr|Mrs|Dr|Inc|Co|No|Jr|Sr|Mt)|\b[A-Z])\.\s*$/;
  for (const { segment } of new Intl.Segmenter(language, { granularity: "sentence" }).segment(clean)) { if (goesOn.test(sentences.at(-1) ?? "")) sentences.push(sentences.pop() + segment); else sentences.push(segment); }
  return sentences;
}

/** Where each building stands, in meters from the center. */
export function standing(scene) {
  const at = new Map(), mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  const put = (id, flat) => { if (id && !at.has(id)) at.set(id, [mean(flat.filter((_, i) => i % 2 === 0)) / 2, mean(flat.filter((_, i) => i % 2)) / 2]); };
  for (const [id, , ...r] of scene.buildings) put(id, r);
  for (const p of scene.parts ?? []) put(p[9], p.slice(10));
  for (const m of scene.models ?? []) { let x = 0, z = 0; const flat = []; for (let i = 0; i < m.corners.length; i += 3) { x += m.corners[i]; z += m.corners[i + 2]; flat.push(x / 5, z / 5); } put(m.id, flat); }
  return at;
}
/** What Wikidata says about each building the map links to it. A company's entry isn't about its building, and has no location, so it is left out. */
export async function linkedTo(place, scene, facts) {
  const at = standing(scene), [lat0, lon0] = place.center, wide = 111320 * Math.cos((lat0 * Math.PI) / 180), linked = Object.entries(facts).filter(([id, f]) => f.wikidata && at.has(id)), found = new Map();
  for (const ids of chunks([...new Set(linked.map(([, f]) => f.wikidata))].filter((q) => /^Q\d+$/.test(q)), 50)) {
    const { entities } = await ask("www.wikidata.org", { action: "wbgetentities", ids: ids.join("|"), props: "sitelinks|claims" });
    for (const [id, f] of linked) {
      const e = entities[f.wikidata], c = e?.claims?.P625?.[0]?.mainsnak?.datavalue?.value, [x, y] = at.get(id);
      if (c && Math.hypot((c.longitude - lon0) * wide - x, (c.latitude - lat0) * 111320 - y) <= LINKED) found.set(id, e);
    }
  }
  return found;
}

/** Introductions by building id. `fame` is how many languages have an article, a rough sign of how well known it is. */
export async function introsFor(place, scene, facts) {
  const [lat0, lon0] = place.center, wide = 111320 * Math.cos((lat0 * Math.PI) / 180), at = standing(scene);
  const spot = (lat, lon) => [(lon - lon0) * wide, (lat - lat0) * 111320], apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // First, the buildings the map links to Wikidata.
  const chosen = new Map(), fame = (e) => Object.keys(e.sitelinks ?? {}).filter((k) => /^[a-z_]+wiki$/.test(k) && k !== "commonswiki").length;
  for (const [id, e] of await linkedTo(place, scene, facts)) if (e.sitelinks?.enwiki) chosen.set(id, { title: e.sitelinks.enwiki.title, fame: fame(e) });
  // Then articles about somewhere right there with the building's own name.
  const named = Object.entries(facts).filter(([id, f]) => f.name && at.has(id) && !chosen.has(id)), STEP = 2000;
  const squares = new Set(named.map(([id]) => at.get(id).map((v) => Math.round(v / STEP)).join()));
  for (const key of [...squares].sort()) {
    const [i, j] = key.split(",").map((v) => v * STEP), { query } = await ask("en.wikipedia.org", { action: "query", list: "geosearch", gscoord: `${(lat0 + j / 111320).toFixed(5)}|${(lon0 + i / wide).toFixed(5)}`, gsradius: "1550", gslimit: "500" });
    for (const g of query?.geosearch ?? []) for (const [id, f] of named) if (!chosen.has(id) && apart(spot(g.lat, g.lon), at.get(id)) <= NAMED && sameName(f.name, g.title)) chosen.set(id, { title: g.title, fame: null });
  }

  const pages = new Map();
  for (const titles of chunks([...new Set([...chosen.values()].map((c) => c.title))], 20)) {
    const { query } = await ask("en.wikipedia.org", { action: "query", prop: "extracts|info|langlinkscount|pageprops", ppprop: "disambiguation", inprop: "url", exintro: "1", explaintext: "1", exlimit: "20", redirects: "1", titles: titles.join("|") });
    const became = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to])), byTitle = new Map(query.pages.map((p) => [p.title, p]));
    for (const t of titles) { let to = t; for (let i = 0; i < 3 && became.has(to); i++) to = became.get(to); const p = byTitle.get(to); if (p?.extract && !p.pageprops) pages.set(t, p); }
  }
  const intros = {};
  for (const [id, { title, fame: known }] of [...chosen].sort((a, b) => a[0].localeCompare(b[0]))) {
    const p = pages.get(title);
    if (p) intros[id] = { title: p.title.replace(/ \(.*\)$/, ""), text: shorten(p.extract), url: p.fullurl, fame: known ?? (p.langlinkscount ?? 0) + 1 };
  }
  return intros;
}
