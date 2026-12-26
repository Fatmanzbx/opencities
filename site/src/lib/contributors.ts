import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type Listed, REPO } from "./brand";
import { withoutCountry } from "./countries.ts";
import { pathOf } from "./language.ts";
import { allPlaces } from "./places";
import { type Changed, plain, tell, type Works } from "./pull";

type Kind = "added" | "buildings" | "bridges" | "businesses";
type Credit = { user: string; places: Record<string, Partial<Record<Kind, number>> & { /** The building they shaped in the most detail. */ best?: { name: string } }> };
/** What someone did for one place. */
export type Did = Partial<Record<Kind, number>>;
type Pull = { number: number; title: string; merged_at: string | null; user: { login: string; type: string } | null };
export type Contributor = { user: string; founder: boolean; places: { place: Listed; did: Did }[]; pulls: { number: number; title: string }[]; certificates: Certificate[] };
/** One for each merged pull request, at an address such as `gdilla/3`. Work that came without one, and the founder, have a general one. */
export type Certificate = { user: string; /** Its address after /contributors/ and /certificates/. */ path: string; name: string; title: string; /** What they made, in one short line. */ made: string; /** The same thing said for posts. */ told: string; /** The place it leads to. */ link: string; /** That place, if there is one. */ place: Listed | null; /** The place whose 3D picture it shows. */ picture: string | null };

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

/** The files a merged pull request changed. They never change again, so the answer is kept for good. */
async function changed(number: number): Promise<Changed[]> {
  const all: Changed[] = [];
  for (let page = 1; page <= 30; page++) {
    const r = await fetch(`https://api.github.com/repos/${REPO.split("/").slice(3).join("/")}/pulls/${number}/files?per_page=100&page=${page}`, { headers: { Accept: "application/vnd.github+json" }, cache: "force-cache", signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    const some: Changed[] = await r.json();
    all.push(...some.map(({ filename, status }) => ({ filename, status })));
    if (some.length < 100) break;
  }
  return all;
}
/** The places a pull request added. When GitHub doesn't answer, none, and the general certificate shows too. */
const addedBy = (number: number) => changed(number).then((l) => l.flatMap((f) => (f.status === "added" && f.filename.match(/^places\/([^/]+\/[^/]+)\/place\.json$/)?.[1]) || []), () => [] as string[]);
const published = (f: string) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), "public/places", f), "utf8").then((t) => JSON.parse(t));

const count = (n: number | undefined, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

export async function contributors(): Promise<Contributor[]> {
  const [credits, places, pulls] = await Promise.all([published("credits.json") as Promise<Credit[]>, allPlaces(), merged()]);
  const people = new Map<string, Contributor>();
  const person = (user: string) => { const k = user.toLowerCase(); if (!people.has(k)) people.set(k, { user, founder: k === FOUNDER, places: [], pulls: [], certificates: [] }); return people.get(k)!; };
  for (const p of pulls) person(p.user!.login).pulls.push({ number: p.number, title: withoutCountry(plain(p.title)) });
  for (const c of credits) if (USER.test(c.user)) for (const p of places) {
    const did = c.places[p.id];
    if (!did) continue;
    person(c.user).places.push({ place: p, did });
  }
  for (const c of people.values()) {
    const work = credits.filter((x) => x.user.toLowerCase() === c.user.toLowerCase()).flatMap((x) => Object.entries(x.places)), sum = (kind: Kind) => work.reduce((n, [, did]) => n + (did[kind] ?? 0), 0), size = (did: Credit["places"][string]) => (did.added ?? 0) * 1000 + (did.buildings ?? 0) + (did.bridges ?? 0) + (did.businesses ?? 0);
    const added = places.filter((p) => work.some(([id, did]) => id === p.id && did.added)).sort((a, b) => (a.added ?? "").localeCompare(b.added ?? "")), most = [...work].sort((a, b) => size(b[1]) - size(a[1]))[0];
    // Without a place of their own, it shows the one they did the most for. The founder's shows the first place on the map.
    const shown = c.founder ? [places[0]] : added.length ? added : [places.find((p) => p.id === most?.[0])];
    c.certificates = shown.map((main, i) => {
      const did = work.find(([id]) => id === main?.id)?.[1], best = did?.best, put = !c.founder && did?.added;
      const total = (kind: Kind) => (c.founder ? sum(kind) : did?.[kind] ?? 0), rest = total("buildings") - 1;
      const other = [...count(total("buildings"), "building", "buildings"), ...count(total("bridges"), "bridge", "bridges"), ...count(total("businesses"), "business", "businesses")][0];
      return {
        // The first place keeps the short address, so links already shared never change.
        user: c.user, path: i && main ? `${c.user}${pathOf(main.id)}` : c.user, name: main?.name ?? "OpenCities",
        link: main ? pathOf(main.id) : "/", place: main ?? null, picture: main?.picture ? main.id : null,
        title: `${c.user} ${c.founder ? "started OpenCities" : !main ? "helped build OpenCities" : put ? `put ${main.name} on the map` : `improved ${main.name}`}`,
        made: best ? `${best.name}${rest > 0 ? ` and ${rest} more ${rest === 1 ? "building" : "buildings"}` : ""}, in 3D` : other ? `${other}, in 3D` : "The open-source 3D map",
        told: `${c.user} ${c.founder ? "started" : !main ? "helped build" : put ? `put ${main.name} on` : `improved ${main.name} on`} OpenCities, the open-source 3D map.`,
      };
    });
  }
  // The newest contributor comes first, and the founder last.
  return [...people.values()].sort((a, b) => Number(a.founder) - Number(b.founder) || (b.pulls[0]?.number ?? 0) - (a.pulls[0]?.number ?? 0));
}

/** The general certificates to offer: only for work that no pull request of theirs already has one for. */
export async function generalOf(c: Contributor) {
  if (c.founder || !c.pulls.length) return c.certificates;
  if (!c.places.some((p) => p.did.added)) return [];
  const own = new Set((await Promise.all(c.pulls.map((p) => addedBy(p.number)))).flat());
  return c.certificates.filter((w) => w.place && !own.has(w.place.id));
}

/** The certificate at an address such as `gdilla`, `gdilla/3` (a pull request) or `gdilla/vancouver`. */
export async function findCertificate(path: string): Promise<Certificate | undefined> {
  const [user, ...place] = path.toLowerCase().split("/"), person = (await contributors()).find((c) => c.user.toLowerCase() === user), all = person?.certificates;
  if (person && place.length === 1 && /^\d+$/.test(place[0])) {
    const pull = person.pulls.find((p) => String(p.number) === place[0]);
    if (!pull) return undefined;
    const [files, works, places] = await Promise.all([changed(pull.number), published("works.json") as Promise<Works>, allPlaces()]), { place: id, ...words } = tell(person.user, pull.title, files, works, places), main = places.find((p) => p.id === id) ?? null;
    return { user: person.user, path: `${person.user}/${pull.number}`, name: main?.name ?? "OpenCities", ...words, link: main ? pathOf(main.id) : "/", place: main, picture: main?.picture ? main.id : null };
  }
  return place.length ? all?.find((w) => w.link === `/${place.join("/")}`) : all?.[0];
}
