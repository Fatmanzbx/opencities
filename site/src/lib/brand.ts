export const NAME = "OpenCities";
export const TAGLINE = "Build your city in 3D, together.";
export const SITE = "https://opencities.dev";
export const REPO = "https://github.com/william-wei-zhu/opencities";
export type Listed = { id: string; name: string; region: string | null; country: string; kind: "city" | "park"; status: "draft" | "reviewed"; center: [number, number]; buildings: number | null; edits: number; picture?: boolean; };
/** The newest contribution. */
export type Latest = { place: string; id: string; name: string; by: string; date: string };
export const where = (p: Listed) => (p.country === "United States" && p.region ? p.region : p.country);
/** Letters only, without accents, so "sao paulo" finds São Paulo. */
export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = new WeakMap<Listed, string>();
const textOf = (p: Listed) => { let t = words.get(p); if (!t) words.set(p, (t = plain(`${p.name} ${p.region ?? ""} ${p.country} ${p.kind === "park" ? "park" : ""}`))); return t; };
/** Places that match what was typed, names that start with it first. */
export const search = (places: Listed[], query: string) => {
  const q = plain(query);
  if (!q) return places;
  return places.filter((p) => q.split(" ").every((w) => ` ${textOf(p)}`.includes(` ${w}`))).sort((a, b) => Number(plain(b.name).startsWith(q)) - Number(plain(a.name).startsWith(q)));
};
