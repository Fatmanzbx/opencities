import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getCache } from "@vercel/functions";
import { type About, pieceOf } from "@/lib/about";
import type { Listed } from "@/lib/brand";
import { LANGUAGES } from "@/lib/language";
import { askAgain, type Asked, canTell, checked, type Found, questionFor, type Reply, type Wild } from "@/lib/more";

// Asks Exa about one building when someone opens it. Only a building on the map can be asked about, so nobody can use this to search for anything else.
// It needs EXA_API_KEY. Without it, the rest of the site works as before.
export const maxDuration = 30;
/** Each costs money, so there are only so many new questions a day. After that, the panel shows what the map says. Answers are kept for a year, here and by the network, because a building's history hardly changes. When Exa finds nothing, that is kept for 30 days, so the building gets another chance. */
const DAILY = Number(process.env.EXA_DAILY ?? 2000), DAY = 86400;
/** Raise it when the question or the checks change, so old answers aren't used. */
const VERSION = 7;
/** The language of a country, for what its people call a city. */
const SPOKEN: Record<string, string> = { fr: "fr", jp: "ja", de: "de", it: "it", es: "es", mx: "es", ar: "es", br: "pt", kr: "ko", cn: "zh", np: "ne" };
/** What Wikidata calls a building today, in English and in the language of its country. */
async function namesFor(id: string | undefined, country: string, had?: string) {
  if (!/^Q\d+$/.test(id ?? "")) return [];
  try {
    const languages = [...new Set(["en", SPOKEN[country] ?? "en"])], r = await fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: "wbgetentities", ids: id!, props: "labels|aliases", languages: languages.join("|"), format: "json" })}`, { headers: { "User-Agent": "opencities.dev" }, signal: AbortSignal.timeout(3000) });
    const e = (await r.json() as { entities: Record<string, { labels?: Record<string, { value: string }>; aliases?: Record<string, { value: string }[]> }> }).entities[id!];
    return [...new Set(languages.flatMap((l) => [e.labels?.[l]?.value, ...(e.aliases?.[l] ?? []).slice(0, 2).map((a) => a.value)]))].filter((n): n is string => Boolean(n) && n !== had && n!.length > 3);
  } catch { return []; }
}
const said = (f: Found) => Boolean(f.about || f.surprise || f.story), keep = (f: Found) => (said(f) || f.inside.length ? 365 : 30) * DAY;
type Known = { name?: string; kind?: Wild; wikidata?: string; website?: string };
const read = async <T>(path: string) => JSON.parse(await readFile(join(process.cwd(), "public/places", path), "utf8")) as T;
const no = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const url = new URL(request.url), place = url.searchParams.get("place") ?? "", building = url.searchParams.get("building") ?? "", language = url.searchParams.get("language") ?? "";
  // One address per question, so extra words can't get around the kept copy.
  if (!/^[a-z]{2}\/[a-z\d-]{1,60}$/.test(place) || !/^[nwr]\d{1,15}$/.test(building) || !(language in LANGUAGES) || url.search !== `?${new URLSearchParams({ place, building, language })}`) return no(400);
  if (request.headers.get("sec-fetch-site") === "cross-site") return no(403);
  const key = process.env.EXA_API_KEY;
  if (!key) return no(503);
  const listed = (await read<Listed[]>("index.json")).find((p) => p.id === place);
  if (!listed) return no(404);
  // A point is a park's sight, or one of a city's five landmarks, which are in facts.json like its buildings.
  const point = building[0] === "n", [sights, facts, piece] = await Promise.all([point ? read<{ sights: Record<string, Known> }>(`${place}/sights.json`).then((s) => s.sights, () => ({} as Record<string, Known>)) : ({} as Record<string, Known>), read<Record<string, Known>>(`${place}/facts.json`), read<Record<string, About>>(`${place}/about/${pieceOf(building)}.json`)]);
  const wild = sights[building], fact = wild ?? facts[building], name = fact?.name, { address, near, area } = piece[building] ?? {};
  if (!name && !address) return no(404);
  const answer = (found: Found) => Response.json(found, { headers: { "Cache-Control": `public, max-age=3600, s-maxage=${keep(found)}` } });
  const country = place.slice(0, 2), about: Asked = { name, address, near, area, city: [listed.name, listed.region, listed.country].filter(Boolean).join(", "), town: listed.names?.[SPOKEN[country]]?.name, language, known: Boolean(point || fact?.wikidata || fact?.website || piece[building]?.website), sight: wild?.kind };
  if (!canTell(about)) return answer({ inside: [] });
  // Places with two names, such as "Sagarmatha (Everest)", kept empty answers until December 24, 2026, so theirs start again with a "b".
  const kept = getCache({ namespace: "exa" }), id = `${VERSION}${listed.name.includes("(") ? "b" : ""}-${place}-${building}-${language}`, before = await kept.get(id).catch(() => null) as Found | null;
  if (before) return answer(before);
  const day = `asked-${new Date().toISOString().slice(0, 10)}`, asked = Number((await kept.get(day).catch(() => 0)) ?? 0);
  if (asked >= DAILY) return no(429);
  await kept.set(day, asked + 1, { ttl: 2 * 86400 }).catch(() => {});
  const ask = async (question: object, wait: number) => {
    const r = await fetch("https://api.exa.ai/search", { method: "POST", headers: { "x-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify(question), signal: AbortSignal.timeout(wait), cache: "no-store" });
    if (!r.ok) throw new Error(`Exa answered ${r.status}`);
    return await r.json() as Reply;
  };
  try {
    const began = Date.now();
    let found = checked(await ask(questionFor(about), 15_000), about);
    // Nothing yet, so it is asked once more, by its other names and in the language of the country.
    if (!said(found) && Date.now() - began < 12_000 && asked + 1 < DAILY) {
      await kept.set(day, asked + 2, { ttl: 2 * 86400 }).catch(() => {});
      about.also = await namesFor(fact?.wikidata, country, name);
      const reply = await ask(askAgain(about, country), 12_000).catch(() => null), second = reply && checked(reply, about);
      if (second && (said(second) || !found.inside.length)) found = second;
      if (!said(found)) console.info(`Nothing found for ${place} ${building}: ${reply?.results?.length ?? 0} pages, ${reply?.output?.content?.about ? "answered but not confirmed" : "no answer"}`);
    }
    await kept.set(id, found, { ttl: keep(found) }).catch(() => {});
    return answer(found);
  } catch (e) { console.error(`Exa didn't answer: ${(e as Error).message}`); return no(502); }
}
