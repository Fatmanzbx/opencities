import { countryNames } from "./countries.ts";

export const NAME = "OpenCities";
/** The people who built it, named equally in the Feedback section of the About page. */
export const BUILDERS = [{ name: "William Zhu", linkedin: "https://www.linkedin.com/in/william-wei-zhu/" }, { name: "Boxuan Zhou", linkedin: "https://www.linkedin.com/in/boxuan-zhou" }];
export const TAGLINE = "Build our cities in 3D, together.";
export const SITE = "https://opencities.dev";
export const REPO = "https://github.com/william-wei-zhu/opencities";
export type Listed = { id: string; name: string; region: string | null; /** Only for finding it. Never shown. */ country: string; kind: "city" | "park"; center: [number, number]; buildings: number | null; edits: number; picture?: boolean; /** The day it joined the map. Older places have none. */ added?: string; /** What other languages call it. */ names?: Record<string, { name: string; region?: string | null }>; /** Its usual name, when `name` is in another language. */ english?: string; /** Its region on the map, when `region` is in another language. */ state?: string | null };
/** The place with its name and region in a language, or as they are on the map. */
export const placeIn = (p: Listed, language: string): Listed => { const n = p.names?.[language]; return n ? { ...p, name: n.name, region: n.region ?? p.region, english: p.name, state: p.region } : p; };
/** Countries of their own to many people, though the map files them as regions. */
const NATIONS = ["England", "Scotland", "Wales", "Northern Ireland"];
/** A place's state or province, or nothing when it has none or shares its name. Never its country, so the map takes no side on whose a place is. */
export const where = (p: Listed) => { const state = p.state ?? p.region; return !p.region || !state || state === p.country || NATIONS.includes(state) || state === (p.english ?? p.name) || p.region === p.name ? "" : p.region; };
/** "Boston, Massachusetts", or "Hong Kong" alone. */
export const fullName = (p: Listed) => [p.name, where(p)].filter(Boolean).join(", ");
/** Letters only, without accents, so "sao paulo" finds São Paulo. */
export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = new WeakMap<Listed, string>();
/** The country behind a place, in every language. Hong Kong is found by both of its names. */
const countryOf = (p: Listed) => { const code = p.id.split("/")[0]; return [p.country, ...countryNames(code), ...(code === "hk" ? countryNames("cn") : [])].join(" "); };
const textOf = (p: Listed) => { let t = words.get(p); if (!t) words.set(p, (t = plain(`${p.name} ${p.english ?? ""} ${p.region ?? ""} ${p.state ?? ""} ${countryOf(p)} ${p.kind === "park" ? "park" : ""} ${Object.values(p.names ?? {}).map((n) => `${n.name} ${n.region ?? ""}`).join(" ")}`))); return t; };
/** Places that match what was typed, names that start with it first. */
export const search = (places: Listed[], query: string) => {
  const q = plain(query);
  if (!q) return places;
  return places.filter((p) => q.split(" ").every((w) => ` ${textOf(p)}`.includes(` ${w}`))).sort((a, b) => Number(plain(b.name).startsWith(q)) - Number(plain(a.name).startsWith(q)));
};
