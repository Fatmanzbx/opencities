import { Passport } from "@/components/passport";
import { pageMeta } from "@/lib/meta";
import { allPlaces, landmarksOf } from "@/lib/places";

export const metadata = pageMeta("/passport", "My passport", "Every city and park whose top five landmarks you have visited, in one place.");

/** The same page for everyone. Which places are stamped is known only in the visitor's browser. */
export default async function Page() {
  const places = await allPlaces();
  return <Passport places={places} stops={Object.fromEntries(await Promise.all(places.map(async (p) => [p.id, (await landmarksOf(p.id)).map((l) => ({ id: l.id }))])))} />;
}
