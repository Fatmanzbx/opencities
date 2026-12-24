// Reads what Wikidata says about the buildings the map links to it.
import { getJson, RECENT } from "./net.mjs";

/** How far an entry's location may be from the building it is about, in meters. */
const LINKED = 350;
export const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** One question at a time with a pause, as Wikidata asks. Answers already on disk need none. */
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
    const { entities } = await ask("www.wikidata.org", { action: "wbgetentities", ids: ids.join("|"), props: "claims" });
    for (const [id, f] of linked) {
      const e = entities[f.wikidata], c = e?.claims?.P625?.[0]?.mainsnak?.datavalue?.value, [x, y] = at.get(id);
      if (c && Math.hypot((c.longitude - lon0) * wide - x, (c.latitude - lat0) * 111320 - y) <= LINKED) found.set(id, e);
    }
  }
  return found;
}
