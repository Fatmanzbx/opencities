type Person<P> = { user: string; founder: boolean; places: { place: P; did: { added?: number } }[] };
export type Leader<P> = { user: string; rank: number; places: P[] };

/** Contributors by how many places they added, without the founder. People with the same number share a rank, and whoever got there first is listed first. */
export function leaders<P extends { added?: string | null }>(people: Person<P>[]): Leader<P>[] {
  const day = (p?: P) => p?.added ?? "9999";
  const all = people.filter((c) => !c.founder).map((c) => ({ user: c.user, places: c.places.filter((p) => p.did.added).map((p) => p.place).sort((a, b) => day(a).localeCompare(day(b))) })).filter((c) => c.places.length);
  all.sort((a, b) => b.places.length - a.places.length || day(a.places.at(-1)).localeCompare(day(b.places.at(-1))) || a.user.localeCompare(b.user));
  return all.map((c) => ({ ...c, rank: 1 + all.filter((x) => x.places.length > c.places.length).length }));
}
