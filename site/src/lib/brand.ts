export const NAME = "OpenCities";
/** The people who built it, named equally in the Feedback section of the About page. */
export const BUILDERS = [{ name: "William Zhu", linkedin: "https://www.linkedin.com/in/william-wei-zhu/" }, { name: "Boxuan Zhou", linkedin: "https://www.linkedin.com/in/boxuan-zhou" }];
export const TAGLINE = "Build our cities in 3D, together.";
export const SITE = "https://opencities.dev";
export const REPO = "https://github.com/william-wei-zhu/opencities";
export type Listed = { id: string; roam?: string; reach?: number; survey?: { order: number; bounds: [number, number, number, number] }; name: string; region: string | null; country: string; kind: "city" | "park"; center: [number, number]; buildings: number | null; edits: number; picture?: boolean; /** The day it joined the map. Older places have none. */ added?: string; /** What other languages call it. */ names?: Record<string, { name: string; region?: string | null }>; /** Its usual name, when `name` is in another language. */ english?: string };
/** The place with its name and region in a language, or as they are on the map. */
export const placeIn = (p: Listed, language: string): Listed => { const n = p.names?.[language]; return n ? { ...p, name: n.name, region: n.region ?? p.region, english: p.name } : p; };
export const where = (p: Listed) => (p.country === "United States" && p.region ? p.region : p.country);
/** Letters only, without accents, so "sao paulo" finds São Paulo. */
export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = new WeakMap<Listed, string>();
const textOf = (p: Listed) => { let t = words.get(p); if (!t) words.set(p, (t = plain(`${p.name} ${p.english ?? ""} ${p.region ?? ""} ${p.country} ${p.kind === "park" ? "park" : ""} ${Object.values(p.names ?? {}).map((n) => `${n.name} ${n.region ?? ""}`).join(" ")}`))); return t; };
/** Places that match what was typed, names that start with it first. */
export const search = (places: Listed[], query: string) => {
  const q = plain(query);
  if (!q) return places;
  return places.filter((p) => q.split(" ").every((w) => ` ${textOf(p)}`.includes(` ${w}`))).sort((a, b) => Number(plain(b.name).startsWith(q)) - Number(plain(a.name).startsWith(q)));
};
