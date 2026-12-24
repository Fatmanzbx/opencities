import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getCache } from "@vercel/functions";
import { type About, pieceOf } from "@/lib/about";
import type { Listed } from "@/lib/brand";
import { LANGUAGES } from "@/lib/language";
import { checked, type Found, questionFor, type Reply } from "@/lib/more";

// Asks Exa about one building when someone opens it. Only a building on the map can be asked about, so nobody can use this to search for anything else.
// It needs EXA_API_KEY. Without it, the rest of the site works as before.
export const maxDuration = 30;
/** Each costs money, so there are only so many new questions a day. After that, the panel shows what the map and Wikipedia say. Answers are kept for a week, here and by the network. */
const DAILY = Number(process.env.EXA_DAILY ?? 300), WEEK = 7 * 86400;
/** Raise it when the question or the checks change, so old answers aren't used. */
const VERSION = 1;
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
  const wild = building[0] === "n", [facts, piece] = await Promise.all([wild ? read<{ sights: Record<string, { name?: string; kind?: "peak" | "fall" }> }>(`${place}/sights.json`).then((s) => s.sights, () => ({} as Record<string, { name?: string; kind?: "peak" | "fall" }>)) : read<Record<string, { name?: string; kind?: "peak" | "fall" }>>(`${place}/facts.json`), read<Record<string, About>>(`${place}/about/${pieceOf(building)}.json`)]);
  const name = facts[building]?.name, { address, near } = piece[building] ?? {};
  if (!name && !address) return no(404);
  const answer = (found: Found) => Response.json(found, { headers: { "Cache-Control": `public, max-age=3600, s-maxage=${WEEK}` } });
  const kept = getCache({ namespace: "exa" }), id = `${VERSION}-${place}-${building}-${language}`, before = await kept.get(id).catch(() => null) as Found | null;
  if (before) return answer(before);
  const day = `asked-${new Date().toISOString().slice(0, 10)}`, asked = Number((await kept.get(day).catch(() => 0)) ?? 0);
  if (asked >= DAILY) return no(429);
  await kept.set(day, asked + 1, { ttl: 2 * 86400 }).catch(() => {});
  const about = { name, address, near, city: [listed.name, listed.region, listed.country].filter(Boolean).join(", "), language, sight: wild ? facts[building]?.kind : undefined };
  try {
    const r = await fetch("https://api.exa.ai/search", { method: "POST", headers: { "x-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify(questionFor(about)), signal: AbortSignal.timeout(20_000), cache: "no-store" });
    if (!r.ok) { console.error(`Exa answered ${r.status}`); return no(502); }
    const found = checked(await r.json() as Reply, about);
    await kept.set(id, found, { ttl: WEEK }).catch(() => {});
    return answer(found);
  } catch (e) { console.error(`Exa didn't answer: ${(e as Error).name}`); return no(502); }
}
