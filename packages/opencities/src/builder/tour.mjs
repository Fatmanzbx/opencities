// The five landmarks of a place's tour: their names in every language, and where they stand.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LANGUAGES, reads } from "./languages.mjs";
import { ask, standing } from "./wikidata.mjs";

/** Puts new landmarks into the text of `place.json`. The rest of the file keeps the layout its author gave it. */
export function withLandmarks(text, landmarks) {
  const list = `"landmarks": [\n${landmarks.map((l) => `    ${JSON.stringify(l)}`).join(",\n")}\n  ]`, from = text.search(/^ {2}"landmarks": \[/m);
  if (from < 0) { const before = text.search(/^ {2}"sources":/m); if (before < 0) throw new Error("place.json has no \"sources\""); return `${text.slice(0, before)}  ${list},\n${text.slice(before)}`; }
  const start = from + 2;
  let to = text.indexOf("[", start), deep = 0, quoted = false;
  for (; ; to++) {
    const c = text[to];
    if (quoted) { if (c === "\\") to++; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    if (c === "[" || c === "{") deep++;
    if ((c === "]" || c === "}") && !--deep) break;
  }
  return text.slice(0, start) + list + text.slice(to + 1);
}

/** Wikidata writes "tour Eiffel" in some languages. A name that stands alone starts with a capital. */
export const capital = (name, language) => name && name[0].toLocaleUpperCase(language) + name.slice(1);

/** Reads what each landmark is called in every language from Wikidata, and leaves the names that are already there. */
export async function nameLandmarks(folder, say) {
  const file = join(folder, "place.json"), json = (f) => (existsSync(join(folder, f)) ? JSON.parse(readFileSync(join(folder, f), "utf8")) : {});
  const { landmarks } = json("place.json"), facts = json("facts.json"), sights = json("sights.json").sights ?? {};
  if (!landmarks) return say(`${folder} has no "landmarks" yet, so there is nothing to name.`);
  const entry = (l) => l.wikidata ?? facts[l.id]?.wikidata ?? sights[l.id]?.wikidata, lacking = landmarks.filter((l) => entry(l) && LANGUAGES.some((k) => !l.names?.[k]));
  if (lacking.length) {
    const { entities } = await ask("www.wikidata.org", { action: "wbgetentities", ids: [...new Set(lacking.map(entry))].join("|"), props: "labels", languages: [...LANGUAGES, "zh-hans", "zh-cn", "pt-br"].join("|") });
    for (const l of lacking) {
      const said = entities[entry(l)]?.labels ?? {}, of = (k) => (k === "zh" ? said["zh-hans"] ?? said["zh-cn"] ?? said.zh : k === "pt" ? said["pt-br"] ?? said.pt : said[k])?.value.replaceAll("\u00ad", "").replace(/ \([^)]*\)$/, "");
      l.names = Object.fromEntries(LANGUAGES.flatMap((k) => { const n = capital(l.names?.[k] ?? of(k), k); return n && reads(n, k) ? [[k, n]] : []; }));
    }
    writeFileSync(file, withLandmarks(readFileSync(file, "utf8"), landmarks));
  }
  const without = landmarks.filter((l) => !entry(l)).map((l) => l.name);
  say(`${folder}: ${lacking.length ? "landmarks named" : "landmarks needed nothing new"}.${without.length ? ` No Wikidata entry for ${without.join(", ")}. Add "wikidata" to name them in other languages.` : ""}`);
}

const middleOf = (block) => block && [0, 1].map((i) => Math.round((block.ends[0][i] + block.ends[1][i]) * 5e5) / 1e6);
/** Where each landmark stands, for the published copy of `place.json`. */
export function placeLandmarks({ landmarks, center }, scene, sights = {}) {
  const at = standing(scene), wide = 111320 * Math.cos((center[0] * Math.PI) / 180), round = (n) => Math.round(n * 1e6) / 1e6;
  return landmarks?.map((l) => { const s = sights[l.id]?.at ?? middleOf(l.shape?.[0]), p = at.get(l.id); return { ...l, ...(s ? { at: s } : p && { at: [round(center[0] + p[1] / 111320), round(center[1] + p[0] / wide)] }) }; });
}

/** The site looks a landmark up by its name in `facts.json`. Where the map gives none, the one from the tour's list is used. Returns the names it added. */
export function nameInFacts(folder) {
  const file = join(folder, "facts.json"), json = (f) => (existsSync(join(folder, f)) ? JSON.parse(readFileSync(join(folder, f), "utf8")) : {});
  const facts = json("facts.json"), sights = json("sights.json").sights ?? {}, { landmarks } = json("place.json");
  const nameless = (Array.isArray(landmarks) ? landmarks : []).filter((l) => /^[wr]\d+$/.test(l?.id ?? "") && l.name && !sights[l.id] && !facts[l.id]?.name);
  for (const l of nameless) facts[l.id] = { name: l.name, ...facts[l.id], ...(l.wikidata && !facts[l.id]?.wikidata && { wikidata: l.wikidata }) };
  if (nameless.length) writeFileSync(file, `{\n${Object.entries(facts).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  return nameless.map((l) => l.name);
}
