import type { Metadata } from "next";
import { NAME, TAGLINE, where } from "@/lib/brand";
import { allPlaces } from "@/lib/places";

type Props = { params: Promise<{ country: string; place: string }> };
export const dynamicParams = false;
export const generateStaticParams = async () => (await allPlaces()).map((p) => { const [country, place] = p.id.split("/"); return { country, place }; });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { country, place } = await params, p = (await allPlaces()).find((q) => q.id === `${country}/${place}`)!;
  const title = `${p.name}, ${where(p)} in 3D`, images = p.picture ? [{ url: `/places/${p.id}/preview.jpg`, width: 1200, height: 630, alt: title }] : undefined;
  return { title, description: TAGLINE, alternates: { canonical: `/${p.id}` }, openGraph: { title, description: TAGLINE, url: `/${p.id}`, siteName: NAME, type: "website", ...(images && { images }) }, twitter: { card: "summary_large_image", title, description: TAGLINE, ...(images && { images }) } };
}
export { default } from "../../page";
