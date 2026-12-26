import type { Metadata } from "next";
import Map from "../../page";
import Passport from "../../passport/page";
import { type Language, OTHERS, PAGES, pathOf } from "@/lib/language";
import { metaIn } from "@/lib/meta";
import { allPlaces } from "@/lib/places";

type Props = { params: Promise<{ place: string; language: string }> };
export const dynamicParams = false;
/** Every place in another language, such as /boston/zh, and the map's pages in other languages, such as /zh/use. There the language comes first. */
export const generateStaticParams = async () => { const places = await allPlaces(); return OTHERS.flatMap((l) => [...places.map((p) => ({ place: pathOf(p.id).slice(1), language: l as string })), ...PAGES.map((page) => ({ place: l as string, language: page as string }))]); };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { place, language } = await params, p = (await allPlaces()).find((q) => pathOf(q.id) === `/${place}`);
  return p ? metaIn(language as Language, pathOf(p.id), p) : metaIn(place as Language, `/${language}`);
}
/** The passport stands on its own. The other pages open beside the map. */
export default async function Page({ params }: Props) { return (await params).language === "passport" ? <Passport /> : <Map />; }
