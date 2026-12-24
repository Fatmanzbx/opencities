import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { REPO } from "./brand";
import { allPlaces } from "./places";

type Kind = "added" | "buildings" | "bridges" | "businesses";
type Credit = { user: string; places: Record<string, Partial<Record<Kind, number>>> };
type Pull = { number: number; title: string; merged_at: string | null; user: { login: string; type: string } | null };
export type Contributor = { user: string; founder: boolean; places: { id: string; name: string; did: string }[]; pulls: { number: number; title: string }[] };

const FOUNDER = REPO.split("/")[3], USER = /^[a-z\d][a-z\d-]{0,38}$/i;

/** Every merged pull request, newest first. The version in the address asks again after each deploy. */
async function merged(): Promise<Pull[]> {
  const all: Pull[] = [];
  try {
    for (let page = 1; page <= 20; page++) {
      const r = await fetch(`https://api.github.com/repos/${REPO.split("/").slice(3).join("/")}/pulls?state=closed&per_page=100&page=${page}&v=${process.env.VERCEL_GIT_COMMIT_SHA ?? "local"}`, { headers: { Accept: "application/vnd.github+json" }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
      const some: Pull[] = await r.json();
      all.push(...some);
      if (some.length < 100) break;
    }
  } catch (e) {
    // While building, go on with the map's own credits. Later, failing keeps the last good page.
    if (process.env.NEXT_PHASE !== "phase-production-build") throw e;
    console.warn("Contributors page built without pull requests:", e);
    return [];
  }
  return all.filter((p) => p.merged_at && p.user?.type === "User").sort((a, b) => b.merged_at!.localeCompare(a.merged_at!));
}

const count = (n: number | undefined, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

export async function contributors(): Promise<Contributor[]> {
  const [credits, places, pulls] = await Promise.all([readFile(join(process.cwd(), "public/places/credits.json"), "utf8").then((t) => JSON.parse(t) as Credit[]), allPlaces(), merged()]);
  const people = new Map<string, Contributor>();
  const person = (user: string) => { const k = user.toLowerCase(); if (!people.has(k)) people.set(k, { user, founder: k === FOUNDER, places: [], pulls: [] }); return people.get(k)!; };
  for (const p of pulls) person(p.user!.login).pulls.push({ number: p.number, title: p.title });
  for (const c of credits) if (USER.test(c.user)) for (const p of places) {
    const did = c.places[p.id];
    if (!did) continue;
    const made = [...count(did.buildings, "building", "buildings"), ...count(did.bridges, "bridge", "bridges"), ...count(did.businesses, "business", "businesses")].join(", ").replace(/, ([^,]*)$/, " and $1");
    person(c.user).places.push({ id: p.id, name: p.name, did: did.added ? `Added the ${p.kind}${made && ` and improved ${made}`}` : `Improved ${made}` });
  }
  // The newest contributor comes first, and the founder last.
  return [...people.values()].sort((a, b) => Number(a.founder) - Number(b.founder) || (b.pulls[0]?.number ?? 0) - (a.pulls[0]?.number ?? 0));
}
