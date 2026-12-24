import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { REPO, where } from "./brand";
import { allPlaces } from "./places";

type Kind = "added" | "buildings" | "bridges" | "businesses";
type Credit = { user: string; places: Record<string, Partial<Record<Kind, number>>> };
type Pull = { number: number; title: string; merged_at: string | null; user: { login: string; type: string } | null };
export type Contributor = { user: string; founder: boolean; places: { id: string; name: string; did: string }[]; pulls: { number: number; title: string }[]; certificate: Certificate };
/** One for each person, for all their work together. */
export type Certificate = { user: string; title: string; thanks: string; /** The same thing said about the person, for posts. */ told: string; /** The place it shows and leads to. */ link: string; open: string; facts: [name: string, value: string][]; picture: string | null };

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
  const [credits, places, pulls] = await Promise.all([readFile(join(/*turbopackIgnore: true*/ process.cwd(), "public/places/credits.json"), "utf8").then((t) => JSON.parse(t) as Credit[]), allPlaces(), merged()]);
  const people = new Map<string, Contributor>();
  const person = (user: string) => { const k = user.toLowerCase(); if (!people.has(k)) people.set(k, { user, founder: k === FOUNDER, places: [], pulls: [], certificate: null! }); return people.get(k)!; };
  for (const p of pulls) person(p.user!.login).pulls.push({ number: p.number, title: p.title });
  for (const c of credits) if (USER.test(c.user)) for (const p of places) {
    const did = c.places[p.id];
    if (!did) continue;
    const made = [...count(did.buildings, "building", "buildings"), ...count(did.bridges, "bridge", "bridges"), ...count(did.businesses, "business", "businesses")].join(", ").replace(/, ([^,]*)$/, " and $1");
    person(c.user).places.push({ id: p.id, name: p.name, did: did.added ? `Added the ${p.kind}${made && ` and improved ${made}`}` : `Improved ${made}` });
  }
  for (const c of people.values()) {
    const work = credits.filter((x) => x.user.toLowerCase() === c.user.toLowerCase()).flatMap((x) => Object.entries(x.places)), sum = (kind: Kind) => work.reduce((n, [, did]) => n + (did[kind] ?? 0), 0), size = (did: Credit["places"][string]) => (did.added ?? 0) * 1000 + (did.buildings ?? 0) + (did.bridges ?? 0) + (did.businesses ?? 0);
    // It shows the place they did the most for. The founder's shows the first place on the map.
    const most = [...work].sort((a, b) => size(b[1]) - size(a[1]))[0], main = c.founder ? places[0] : places.find((p) => p.id === most?.[0]), added = !c.founder && main && most?.[1].added;
    const title = c.founder || !main ? "OpenCities" : main.name;
    c.certificate = {
      user: c.user, title, link: main ? `/${main.id}` : "/", open: main ? `See ${main.name} in 3D` : "Open the map", picture: main?.picture ? main.id : null,
      thanks: c.founder ? "Thank you for starting it." : added ? `Thank you for putting this ${main.kind} on the map in 3D.` : main ? `Thank you for improving this ${main.kind} in 3D.` : "Thank you for helping build it.",
      told: `${c.user} ${c.founder ? "started" : added ? `put ${title} on` : main ? `improved ${title} on` : "helped build"} OpenCities, the open-source 3D map.`,
      facts: [...(main && !c.founder ? [["Place", `${main.name}, ${where(main)}`]] : []), ...([["Places added", sum("added")], ["Buildings", sum("buildings")], ["Bridges", sum("bridges")], ["Businesses", sum("businesses")], ["Pull requests", c.pulls.length]] as const).filter(([, n]) => n).map(([k, n]) => [k, String(n)]), ["Find it at", `opencities.dev${main && !c.founder ? `/${main.id}` : ""}`]] as [string, string][],
    };
  }
  // The newest contributor comes first, and the founder last.
  return [...people.values()].sort((a, b) => Number(a.founder) - Number(b.founder) || (b.pulls[0]?.number ?? 0) - (a.pulls[0]?.number ?? 0));
}

export const findContributor = async (user: string) => (await contributors()).find((c) => c.user.toLowerCase() === user.toLowerCase());
