import { REPO } from "@/lib/brand";
import { claimsFrom, type Open } from "@/lib/claims";

// The places people are building now, so two people don't build the same one. GitHub is the only list, and nothing is kept here.
export const dynamic = "force-static", revalidate = 900;
const API = `https://api.github.com/repos/${REPO.split("/").slice(3).join("/")}`;
const ask = async <T,>(path: string): Promise<T> => {
  const r = await fetch(`${API}/${path}`, { headers: { Accept: "application/vnd.github+json" }, next: { revalidate }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  return r.json();
};

export async function GET() {
  try {
    const open = await ask<Open[]>("issues?state=open&per_page=100");
    // The time of the last change is in the address, so an unchanged pull request isn't read again.
    const added = await Promise.all(open.filter((o) => o.pull_request).map(async (o) => [o.number, (await ask<{ filename: string; status: string }[]>(`pulls/${o.number}/files?per_page=100&v=${o.updated_at}`)).flatMap((f) => (f.status === "added" && f.filename.match(/^places\/([^/]+\/[^/]+)\/place\.json$/)?.[1]) || [])] as const));
    return Response.json(claimsFrom(open, Object.fromEntries(added), Date.now()));
  } catch (e) {
    // While building, go on without them. Later, failing keeps the last good list.
    if (process.env.NEXT_PHASE !== "phase-production-build") throw e;
    console.warn("Built without the places being built:", e);
    return Response.json([]);
  }
}
