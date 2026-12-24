import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { type Listed, REPO, where } from "./brand";
import { allPlaces } from "./places";

/** One thing someone put on the map, as `prepare.mjs` writes it. */
type Credit = { user: string; place: string; kind: "places" | "buildings" | "bridges" | "businesses"; id?: string; name?: string; /** They drew its shape, and didn't only add facts. */ shaped?: boolean; height?: number; year?: string | number; at?: [lat: number, lon: number]; /** How many meters across a place's map is. */ wide?: number; /** There is a piece of the map to draw it from. */ drawn?: boolean };
type Pull = { number: number; title: string; merged_at: string | null; user: { login: string; type: string } | null };
/** One contribution with its own certificate. */
export type Work = {
  user: string;
  /** Its address after /contributors/ and /certificates/. */
  path: string;
  title: string; thanks: string;
  /** The same thing said about the person, for posts and link previews. */
  told: string;
  /** Where the thing itself is, and what the button there says. */
  link: string; open: string;
  /** The lines at the foot of the certificate. */
  facts: [name: string, value: string][];
  /** What the certificate shows: a scale model, a place's own picture, or the beaver. */
  picture: { model: string } | { place: string } | null;
};
export type Contributor = { user: string; founder?: Work; places: { id: string; name: string; did: string; work: Work }[]; pieces: Work[]; pulls: { number: number; title: string; work: Work }[] };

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

const spot = ([lat, lon]: [number, number]) => `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? "W" : "E"}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const SITE_NAME = "opencities.dev";

function workOf(c: Credit, p: Listed): Work {
  const base = { user: c.user, link: `/${p.id}`, open: `See ${p.name} in 3D` }, shown = p.picture ? { place: p.id } : null;
  if (c.kind === "places") return {
    ...base, path: `${c.user}/${p.id}`, title: p.name, thanks: `Thank you for putting this ${p.kind} on the map in 3D.`, told: `${c.user} put ${p.name} on OpenCities, the open-source 3D map.`, picture: shown,
    facts: [["Place", where(p)], ...(p.buildings ? [["Buildings", p.buildings.toLocaleString("en-US")] as [string, string]] : []), ["Map", `${((c.wide ?? 0) / 1000).toFixed(1).replace(".0", "")} km across`], ["Find it at", `${SITE_NAME}/${p.id}`]],
  };
  const built = c.kind !== "businesses" && c.shaped, year = /^\d{4}\b/.exec(String(c.year ?? ""))?.[0];
  return {
    ...base, path: `${c.user}/${p.id}/${c.kind}/${c.id}`, title: c.name!,
    thanks: built ? "Thank you for building it in 3D." : c.kind === "businesses" ? "Thank you for adding it to the map." : "Thank you for researching its facts.",
    told: `${c.user} ${built ? `built ${c.name} in 3D` : c.kind === "businesses" ? `added ${c.name}` : `researched ${c.name}`} on OpenCities, the open-source 3D map.`,
    ...(c.kind === "buildings" && { link: `/${p.id}?building=${c.id}`, open: "See it in 3D" }),
    facts: [["Place", `${p.name}, ${where(p)}`], ...(c.height ? [["Height", `${Math.round(c.height)} m`] as [string, string]] : []), ...(year ? [["Built", year] as [string, string]] : []), ...(c.at ? [["Position", spot(c.at)] as [string, string]] : []), ["Find it at", `${SITE_NAME}/${p.id}`]],
    picture: c.drawn ? { model: `${p.id}/${c.kind}/${c.id}` } : shown,
  };
}

export const contributors = cache(async (): Promise<Contributor[]> => {
  const [credits, places, pulls] = await Promise.all([readFile(join(/*turbopackIgnore: true*/ process.cwd(), "public/places/credits.json"), "utf8").then((t) => JSON.parse(t) as Credit[]), allPlaces(), merged()]);
  const people = new Map<string, Contributor>();
  // GitHub usernames ignore capitals, so the same person always lands on one line.
  const person = (user: string) => { const k = user.toLowerCase(); if (!people.has(k)) people.set(k, { user, places: [], pieces: [], pulls: [] }); return people.get(k)!; };
  for (const p of pulls) {
    const c = person(p.user!.login), about = places.find((q) => q.picture && new RegExp(`(^|\\P{L})${q.name.replace(/[^\p{L}\p{N} ]/gu, ".")}(\\P{L}|$)`, "iu").test(p.title));
    c.pulls.push({ number: p.number, title: p.title, work: {
      user: c.user, path: `${c.user}/pull/${p.number}`, title: p.title, thanks: "Thank you for improving the map for everyone.", told: `${c.user} contributed to OpenCities, the open-source 3D map: ${p.title}`,
      link: `${REPO}/pull/${p.number}`, open: "See it on GitHub", facts: [["Pull request", `#${p.number}`], ["Merged", day(p.merged_at!)], ["Find it at", SITE_NAME]], picture: about ? { place: about.id } : null,
    } });
  }
  for (const c of credits) if (USER.test(c.user)) person(c.user);
  for (const c of people.values()) for (const p of places) {
    const mine = credits.filter((x) => x.place === p.id && x.user.toLowerCase() === c.user.toLowerCase()).map((x) => ({ ...x, user: c.user }));
    if (!mine.length) continue;
    const many = (kind: Credit["kind"]) => mine.filter((x) => x.kind === kind).length, added = mine.find((x) => x.kind === "places"), pieces = mine.filter((x) => x.kind !== "places").map((x) => workOf(x, p));
    c.pieces.push(...pieces);
    const made = [...count(many("buildings"), "building", "buildings"), ...count(many("bridges"), "bridge", "bridges"), ...count(many("businesses"), "business", "businesses")].join(", ").replace(/, ([^,]*)$/, " and $1");
    // Someone who improved a place without adding it is thanked for all of it together.
    const whole = workOf({ user: c.user, place: p.id, kind: "places", wide: added?.wide }, p);
    const work = added ? whole : { ...whole, thanks: `Thank you for improving ${made} here.`, told: `${c.user} improved ${made} in ${p.name} on OpenCities, the open-source 3D map.`, facts: whole.facts.filter(([k]) => k !== "Map") };
    c.places.push({ id: p.id, name: p.name, did: added ? `Added the ${p.kind}${made && ` and improved ${made}`}` : `Improved ${made}`, work });
  }
  const founder = people.get(FOUNDER);
  if (founder) founder.founder = { user: founder.user, path: `${founder.user}/founder`, title: "OpenCities", thanks: "Thank you for starting it.", told: `${founder.user} started OpenCities, the open-source 3D map.`, link: "/", open: "Open the map", facts: [["Places", String(places.length)], ["Find it at", SITE_NAME]], picture: places[0]?.picture ? { place: places[0].id } : null };
  // The newest contributor comes first, and the founder last.
  return [...people.values()].sort((a, b) => Number(Boolean(a.founder)) - Number(Boolean(b.founder)) || (b.pulls[0]?.number ?? 0) - (a.pulls[0]?.number ?? 0));
});

export const worksOf = (c: Contributor) => [...(c.founder ? [c.founder] : []), ...c.places.map((p) => p.work), ...c.pieces, ...c.pulls.map((p) => p.work)];
/** The contribution at an address, or nothing when nobody made it. So no one can make up a certificate. */
export const findWork = async (path: string) => { const k = path.toLowerCase(); return (await contributors()).flatMap(worksOf).find((w) => w.path.toLowerCase() === k); };
