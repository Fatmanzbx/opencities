import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Listed } from "@/lib/brand";

// How many people roam in public right now, in each place and together, for the home page. The small server in `live/` counts them.
// It needs NEXT_PUBLIC_LIVE_URL. Everybody shares an answer for 30 seconds, so busy pages hardly ask that server.
const SERVER = process.env.NEXT_PUBLIC_LIVE_URL?.replace(/^ws/, "http").replace(/\/$/, "");
const no = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  // One address, so extra words can't get around the kept copy.
  if (new URL(request.url).search) return no(400);
  if (!SERVER) return no(503);
  const places: Record<string, number> = {};
  let total = 0;
  try {
    const listed = JSON.parse(await readFile(join(process.cwd(), "public/places/index.json"), "utf8")) as Listed[], r = await fetch(`${SERVER}/`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const { people } = r.ok ? ((await r.json()) as { people: Record<string, unknown> }) : { people: {} };
    for (const { id } of listed) { const n = Number(people[id]); if (Number.isInteger(n) && n > 0) { places[id] = n; total += n; } }
  } catch { /* The server is down, and the page says nothing about people. */ }
  return Response.json({ total, places }, { headers: { "Cache-Control": "public, max-age=15, s-maxage=30" } });
}
