import { type Language, OTHERS } from "@/lib/language";
import { metaIn } from "@/lib/meta";
import { allPlaces } from "@/lib/places";

/** A place in another language, such as /zh/us/boston. The language comes first, then the country. */
export const dynamicParams = false;
export const generateStaticParams = async () => (await allPlaces()).flatMap((p) => { const [place, city] = p.id.split("/"); return OTHERS.map((country) => ({ country, place, city })); });
export async function generateMetadata({ params }: { params: Promise<{ country: string; place: string; city: string }> }) {
  const { country, place, city } = await params, id = `${place}/${city}`;
  return metaIn(country as Language, `/${id}`, (await allPlaces()).find((p) => p.id === id));
}
export { default } from "../../../page";
