// How much graphics memory a place's shapes take. It builds them the way the viewer does, so it needs no browser.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildingGeometry } from "./engine/build.ts";
import { compact } from "./engine/corners.ts";
import { applyEdits } from "./engine/data.ts";
import { decksOf, groundOf } from "./engine/hills.ts";
import { modelGeometry } from "./engine/models.ts";
import { partGeometry } from "./engine/parts.ts";
import { cut } from "./engine/squares.ts";
import { STYLES } from "./engine/styles.ts";
import { STREAMED } from "./streamed.mjs";

/** The most a place's shapes may take. Phones have little to spare, and Safari reloads a page that takes too much. */
export const MOST = 250e6;

/** The bytes that one map's buildings, landmarks and raised roads take. */
export function weightOf(data, center, look, stream = false) {
  const ground = groundOf(data.hills), known = () => 0, { base, spots, rows } = cut(data, center, look.tiles, known, stream);
  let bytes = 0;
  const add = (g) => { compact(g); for (const a of [g.index, ...Object.values(g.attributes)]) bytes += a.array.byteLength; };
  const roads = decksOf(base.decks ?? [], look.road, base.deckColors, { ground, banks: base.banks ?? (base.posts && []), posts: base.posts });
  for (const { key, d = [], o = [] } of spots) {
    const { b, p, t, m = [] } = rows.get(key);
    if (b.length) add(buildingGeometry({ ...base, stadiums: [], buildings: b.map(([, ...row]) => row) }, ground, known, look.glass, b.map(([n]) => n), stream));
    if (p.length + t.length) add(partGeometry([...p, ...t], known, ground, look.glass));
    if (d.length + o.length) add(roads(d, o));
    for (const [n, model] of m) add(modelGeometry([model], known, [n]));
  }
  return bytes;
}

export function weightOfPlace(folder) {
  const read = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = read("place.json"), own = existsSync(join(folder, "buildings")) ? readdirSync(join(folder, "buildings")).filter((f) => f.endsWith(".json")).map((f) => read(`buildings/${f}`)) : [];
  return weightOf(applyEdits(read("scene.json"), { buildings: Object.fromEntries(own.map((b) => [b.id, b])), businesses: [] }, place.center), place.center, STYLES[place.style] ?? STYLES.city, STREAMED.has(place.id));
}
