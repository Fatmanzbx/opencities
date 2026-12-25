import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Footer, Header } from "@/components/header";
import { ShareCertificate } from "@/components/share";
import { PassportLink, TakeTour } from "@/components/take";
import { findBadge } from "@/lib/badge";
import { NAME, SITE } from "@/lib/brand";
import { badgeOf } from "@/lib/tour";
import { dirOf } from "@/lib/language";

type Props = { params: Promise<{ path: string[] }> };
export const dynamic = "force-static";
export const generateStaticParams = () => [];
const find = async ({ params }: Props) => (await findBadge((await params).path)) ?? notFound();

export async function generateMetadata(props: Props): Promise<Metadata> {
  const b = await find(props), { page, image } = badgeOf(b.language, b.place.id), images = [{ url: image, width: 2400, height: 1260, alt: `${b.title}. ${b.landmarks.join(", ")}.` }];
  return { title: b.title, description: b.told, alternates: { canonical: page }, openGraph: { title: b.title, description: b.told, url: page, siteName: NAME, type: "website", images }, twitter: { card: "summary_large_image", title: b.title, description: b.told, images } };
}

/** What a shared badge opens. Its main button starts the same tour for whoever followed the link. */
export default async function Badge(props: Props) {
  const b = await find(props), { page, image } = badgeOf(b.language, b.place.id);
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-5xl gap-6 px-5 py-6 text-lg sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <h1 lang={b.language} dir={dirOf(b.language)} className="min-w-0 flex-1 basis-96 text-[clamp(1.9rem,5.2vw,3.2rem)] leading-[1.08]">{b.dare}</h1>
          <TakeTour place={b.place.id} />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img lang={b.language} src={image} alt={`${b.title}. ${b.five}: ${b.landmarks.join(", ")}.`} width={1200} height={630} className="h-auto w-full rounded-lg bg-[#faf7f0] shadow-[0_1px_2px_rgb(0_0_0/.12),0_18px_50px_-12px_rgb(0_0_0/.35)]" />
        <div className="pt-2">
          <ShareCertificate page={`${SITE}${page}`} image={image} title={b.title} text={b.told}><PassportLink /></ShareCertificate>
        </div>
        <Footer />
      </main>
    </>
  );
}
