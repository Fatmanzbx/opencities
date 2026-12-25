import { totalFrom } from "@/lib/explorers";

// How many people have explored OpenCities, for the home page. PostHog adds it up at a saved endpoint, which is all the key can read.
// It needs POSTHOG_READ_KEY. Without it, as in forks and local copies, the home page leaves the line out.
export const dynamic = "force-static", revalidate = 3600;
const TOTAL = "https://us.posthog.com/api/projects/844238/endpoints/explorers_total/run?version=1";

export async function GET() {
  const key = process.env.POSTHOG_READ_KEY;
  if (!key) return Response.json({ total: null });
  try {
    const r = await fetch(TOTAL, { headers: { Authorization: `Bearer ${key}` }, next: { revalidate }, signal: AbortSignal.timeout(20_000) });
    const total = r.ok ? totalFrom(await r.json()) : null;
    if (total === null) throw new Error(`PostHog answered ${r.status} without a total`);
    return Response.json({ total });
  } catch (e) {
    // While building, go on without it. Later, failing keeps the last good number.
    if (process.env.NEXT_PHASE !== "phase-production-build") throw e;
    console.warn("Built without the number of explorers:", e);
    return Response.json({ total: null });
  }
}
