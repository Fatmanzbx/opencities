import type { Metadata } from "next";
import { fullName, NAME, TAGLINE } from "@/lib/brand";
import { type Language, OTHERS, pathOf } from "@/lib/language";
import { inEvery, metaIn } from "@/lib/meta";
import { allPlaces } from "@/lib/places";

type Props = { params: Promise<{ place: string }> };
/** Every place, such as /boston, and the home page in other languages, such as /zh. */
export const dynamicParams = false;
export const generateStaticParams = async () => [...(await allPlaces()).map((p) => ({ place: pathOf(p.id).slice(1) })), ...OTHERS.map((place) => ({ place }))];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { place } = await params, url = `/${place}`, p = (await allPlaces()).find((q) => pathOf(q.id) === url);
  if (!p) return metaIn(place as Language, "/");
  const title = `${fullName(p)} in 3D`, images = p.picture ? [{ url: `/places/${p.id}/preview.jpg`, width: 1200, height: 630, alt: title }] : undefined;
  return { title, description: TAGLINE, alternates: inEvery(url), openGraph: { title, description: TAGLINE, url, siteName: NAME, type: "website", ...(images && { images }) }, twitter: { card: "summary_large_image", title, description: TAGLINE, ...(images && { images }) } };
}
export { default } from "../page";
