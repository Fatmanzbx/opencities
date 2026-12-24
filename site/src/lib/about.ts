import { type Place } from "opencities/engine";

type Names = { en: string } & Record<string, string>;
/** What is known about a building beyond the map's own facts. `npm run about` gathers it. */
export type About = {
  address?: string; hours?: string; zone?: string; entry?: "free" | "ticket"; record?: string; material?: string; website?: string;
  year?: string; architect?: Names[]; style?: Names[]; heritage?: Names[]; named?: Names[];
  /** Streets around it, when it has a name but no address. */
  near?: string[];
  /** The neighborhood it is in, as its people write it and in English, where streets have no names. */
  area?: string[];
  /** The map's year probably isn't when the building went up, so it isn't shown. */
  doubt?: true;
  inside?: { name: string; kind: string; website?: string }[];
};
/** The piece a building is in, as `piecesOf` in the builder cuts them. */
export const pieceOf = (id: string) => Number(id.slice(-6).replace(/\D/g, "")) % 64;

const pieces = new Map<string, Promise<Record<string, About>>>();
export function aboutBuilding(place: Place["id"], id: string): Promise<About> {
  const url = `/places/${place}/about/${pieceOf(id)}.json`;
  if (!pieces.has(url)) pieces.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); }).catch(() => { pieces.delete(url); return {}; }));
  return pieces.get(url)!.then((all) => all[id] ?? {});
}
