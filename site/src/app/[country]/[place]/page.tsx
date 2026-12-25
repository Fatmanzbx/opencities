import type { Metadata } from "next";
import Map from "../../page";
import Passport from "../../passport/page";
import { NAME, TAGLINE, where } from "@/lib/brand";
import { type Language, OTHERS, PAGES } from "@/lib/language";
import { inEvery, metaIn } from "@/lib/meta";
import { allPlaces } from "@/lib/places";

type Props = { params: Promise<{ country: string; place: string }> };
export const dynamicParams = false;
/** Every place, such as /us/boston, and the map's pages in other languages, such as /zh/use. */
export const generateStaticParams = async () => [...(await allPlaces()).map((p) => { const [country, place] = p.id.split("/"); return { country, place }; }), ...OTHERS.flatMap((country) => PAGES.map((place) => ({ country, place })))];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country, place } = await params, p = (await allPlaces()).find((q) => q.id === `${country}/${place}`);
  if (!p) return metaIn(country as Language, `/${place}`);
  const title = `${p.name}, ${where(p)} in 3D`, images = p.picture ? [{ url: `/places/${p.id}/preview.jpg`, width: 1200, height: 630, alt: title }] : undefined;
  return { title, description: TAGLINE, alternates: inEvery(`/${p.id}`), openGraph: { title, description: TAGLINE, url: `/${p.id}`, siteName: NAME, type: "website", ...(images && { images }) }, twitter: { card: "summary_large_image", title, description: TAGLINE, ...(images && { images }) } };
}
/** The passport stands on its own. The other pages open beside the map. */
export default async function Page({ params }: Props) { return (await params).place === "passport" ? <Passport /> : <Map />; }
