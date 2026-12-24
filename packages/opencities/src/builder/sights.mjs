// The page behind each peak, waterfall and other spot named on a park's map: what it is, how tall and what it is called in other languages.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CLOSED } from "../sources.mjs";
import { ask, chunks } from "./wikidata.mjs";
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
  const extra = place.named ?? [];
  if (place.kind !== "park" || !(labels.length || extra.length)) return say(`${folder} has no named peaks or waterfalls.`);
  const [lat, lon] = place.center, half = (scene.reach * 1.05) / 111320, wide = half / Math.cos((lat * Math.PI) / 180), box = [lat - half, lon - wide, lat + half, lon + wide].map((n) => n.toFixed(5)).join(",");
  const marks = match(labels, await overpass(`[out:json][timeout:90];(node["natural"="peak"]["name"](${box});node["waterway"="waterfall"]["name"](${box}););out;`, { maxAge: RECENT }), place.center);
  // Spots someone chose by hand in place.json, such as a famous camp. The map says where they are and how high.
  if (extra.length) {
    const nodes = new Map((await overpass(`[out:json][timeout:60];node(id:${extra.map((x) => x.id.slice(1)).join(",")});out;`, { maxAge: RECENT })).map((e) => [`n${e.id}`, e]));
    for (const { id, kind, name } of extra) {
      const e = nodes.get(id), l = { kind, name, elevation: Math.round(number(e?.tags?.ele) ?? 0) || undefined };
      labels.push(l);
      if (e) marks.set(l, { ...e, tags: e.tags ?? {} });
    }
  }
  const ids = [...new Set([...marks.values()].map((e) => e.tags.wikidata))].filter((q) => /^Q\d+$/.test(q ?? "")), entries = new Map(), sights = {};
  for (const some of chunks(ids.sort(), 50)) {
    const { entities } = await ask("www.wikidata.org", { action: "wbgetentities", ids: some.join("|"), props: "claims|labels", languages: ["en", "zh-cn", "zh-hans", ...LANGUAGES].join("|") });
    for (const q of some) {
      const c = claim(entities[q], "P625");
      if (c) entries.set(q, { ...entities[q], at: [c.latitude, c.longitude] });
    }
  }
  const apart = (w, e) => Math.hypot((w.at[1] - e.lon) * 111320 * Math.cos((lat * Math.PI) / 180), (w.at[0] - e.lat) * 111320);
  for (const [l, e] of marks) {
    const id = `n${e.id}`, w = entries.get(e.tags.wikidata), own = w && apart(w, e) <= LINKED ? w : undefined, n = own?.labels ?? {};
    // A camp's link on the map is usually a general page about the trek, so only Wikidata's counts.
    const site = web((l.kind === "camp" || l.kind === "icefall" ? undefined : e.tags.website) ?? claim(own, "P856"));
    const names = Object.fromEntries(LANGUAGES.map((k) => [k, k === "zh" ? (n["zh-cn"] ?? n["zh-hans"] ?? n.zh)?.value : n[k]?.value]).filter(([, v]) => v && v !== l.name));
    sights[id] = { kind: l.kind, name: l.name, at: [e.lat, e.lon], ...(l.height && { height: l.height }), ...(l.elevation && { elevation: l.elevation }), ...(number(e.tags.height) && l.kind === "fall" && { height: Math.round(number(e.tags.height)) }), ...(own && { wikidata: own.id }), ...(site && { website: site }), ...(Object.keys(names).length && { names }) };
  }
  const lines = Object.entries(sights).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n");
  writeFileSync(join(folder, "sights.json"), `{"source":"OpenStreetMap contributors and Wikidata","license":"ODbL","read":"${new Date().toISOString().slice(0, 10)}",\n"sights":{\n${lines}\n}}\n`);
  const missed = labels.filter((l) => !marks.has(l)).map((l) => l.name);
  say(`Sights: ${Object.keys(sights).length} places with a page.${missed.length ? ` Not found on the map: ${missed.join(", ")}.` : ""}`);
}
