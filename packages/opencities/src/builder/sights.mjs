// The page behind each peak and waterfall named on a park's map: what it is, how tall, what it is called in other languages and a short story.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CLOSED } from "../sources.mjs";
import { storiesIn } from "./about.mjs";
import { ask, chunks } from "./intros.mjs";
import { LANGUAGES } from "./languages.mjs";
import { overpass, RECENT } from "./net.mjs";
import { number } from "./sections.mjs";

/** How far apart a label and its entry may be, in meters: on the map itself, and in Wikidata, which often marks a mountain loosely. */
const SAME = 700, LINKED = 1500;
/** Every peak and waterfall the viewer names, with where its label stands in meters from the center. Those nobody writes about stay unnamed. */
export const labelled = ({ peaks = [], falls = [] }) => [
  ...falls.filter(([, , fame]) => fame > 1).map(([name, tall, , x, y]) => ({ kind: "fall", name, height: tall, x: x / 2, y: y / 2 })),
  ...peaks.filter(([, , , , fame]) => fame).map(([name, x, y, up]) => ({ kind: "peak", name, elevation: up || undefined, x: x / 2, y: y / 2 })),
];
const web = (v) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) && !CLOSED.test(u.hostname) ? u.href : undefined; } catch { return undefined; } };
const claim = (e, p) => { const all = (e?.claims?.[p] ?? []).filter((c) => c.rank !== "deprecated" && c.mainsnak.datavalue), c = all.find((x) => x.rank === "preferred") ?? all[0]; return c?.mainsnak.datavalue.value; };

/** Finds the map's own mark for each label. */
export function match(labels, elements, [lat0, lon0]) {
  const wide = 111320 * Math.cos((lat0 * Math.PI) / 180), found = new Map();
  for (const l of labels) {
    let best = SAME;
    for (const e of elements) {
      const t = e.tags ?? {}, away = Math.hypot((e.lon - lon0) * wide - l.x, (e.lat - lat0) * 111320 - l.y);
      if ((t["name:en"] ?? t.name) !== l.name || (l.kind === "fall") !== (t.waterway === "waterfall") || away >= best) continue;
      best = away;
      found.set(l, e);
    }
  }
  return found;
}

/** Writes `sights.json` for a park. */
export async function addSights(folder, say) {
  const json = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = json("place.json"), scene = json("scene.json"), labels = labelled(scene);
  if (place.kind !== "park" || !labels.length) return say(`${folder} has no named peaks or waterfalls.`);
  const [lat, lon] = place.center, half = (scene.reach * 1.05) / 111320, wide = half / Math.cos((lat * Math.PI) / 180), box = [lat - half, lon - wide, lat + half, lon + wide].map((n) => n.toFixed(5)).join(",");
  const marks = match(labels, await overpass(`[out:json][timeout:90];(node["natural"="peak"]["name"](${box});node["waterway"="waterfall"]["name"](${box}););out;`, { maxAge: RECENT }), place.center);
  const ids = [...new Set([...marks.values()].map((e) => e.tags.wikidata))].filter((q) => /^Q\d+$/.test(q ?? "")), entries = new Map(), linked = new Map(), sights = {};
  for (const some of chunks(ids.sort(), 50)) {
    const { entities } = await ask("www.wikidata.org", { action: "wbgetentities", ids: some.join("|"), props: "sitelinks|claims|labels", languages: ["en", "zh-cn", "zh-hans", ...Object.keys(LANGUAGES)].join("|") });
    for (const q of some) {
      const c = claim(entities[q], "P625");
      if (c) entries.set(q, { ...entities[q], at: [c.latitude, c.longitude] });
    }
  }
  const told = (w) => Object.keys(w?.sitelinks ?? {}).some((k) => k !== "commonswiki" && /^[a-z_]+wiki$/.test(k)), apart = (w, e) => Math.hypot((w.at[1] - e.lon) * 111320 * Math.cos((lat * Math.PI) / 180), (w.at[0] - e.lat) * 111320);
  // The upper and lower drops of one fall share its article, if that article is about somewhere right there.
  const shared = (l) => { const [, whole] = l.name.match(/^(?:Upper|Middle|Lower) (.+?)s?$/) ?? []; return l.kind === "fall" && whole ? [`${whole}s`, whole] : []; };
  const wholes = [...new Set([...marks].filter(([, e]) => !told(entries.get(e.tags.wikidata))).flatMap(([l]) => shared(l)))], byTitle = new Map();
  if (wholes.length) {
    const { entities } = await ask("www.wikidata.org", { action: "wbgetentities", sites: "enwiki", titles: wholes.sort().join("|"), props: "sitelinks|claims" });
    for (const e of Object.values(entities)) { const c = claim(e, "P625"); if (c) byTitle.set(e.sitelinks.enwiki.title, { ...e, labels: {}, at: [c.latitude, c.longitude] }); }
  }
  for (const [l, e] of marks) {
    const id = `n${e.id}`, w = entries.get(e.tags.wikidata), whole = told(w) ? undefined : shared(l).map((t) => byTitle.get(t)).find((x) => x && apart(x, e) <= LINKED), own = w && apart(w, e) <= LINKED ? w : undefined, n = own?.labels ?? {};
    if (whole ?? own) linked.set(id, whole ?? own);
    const names = Object.fromEntries(Object.keys(LANGUAGES).map((k) => [k, k === "zh" ? (n["zh-cn"] ?? n["zh-hans"] ?? n.zh)?.value : n[k]?.value]).filter(([, v]) => v && v !== l.name));
    sights[id] = { kind: l.kind, name: l.name, at: [e.lat, e.lon], ...(l.height && { height: l.height }), ...(l.elevation && { elevation: l.elevation }), ...(number(e.tags.height) && l.kind === "fall" && { height: Math.round(number(e.tags.height)) }), ...(own && { wikidata: own.id }), ...(web(e.tags.website ?? claim(own, "P856")) && { website: web(e.tags.website ?? claim(own, "P856")) }), ...(Object.keys(names).length && { names }) };
  }
  const stories = {};
  for (const l of ["en", ...Object.keys(LANGUAGES)]) stories[l] = await storiesIn(l, linked);
  for (const [id, s] of Object.entries(sights)) { const story = Object.fromEntries(Object.entries(stories).flatMap(([l, all]) => (all[id] ? [[l, all[id]]] : []))); if (Object.keys(story).length) s.story = story; }
  const lines = Object.entries(sights).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n");
  writeFileSync(join(folder, "sights.json"), `{"source":"OpenStreetMap contributors, Wikidata and Wikipedia","license":"ODbL","storyLicense":"CC BY-SA 4.0","read":"${new Date().toISOString().slice(0, 10)}",\n"sights":{\n${lines}\n}}\n`);
  const missed = labels.filter((l) => !marks.has(l)).map((l) => l.name);
  say(`Sights: ${Object.keys(sights).length} peaks and waterfalls with a page, ${Object.values(sights).filter((s) => s.story).length} with a story.${missed.length ? ` Not found on the map: ${missed.join(", ")}.` : ""}`);
}
