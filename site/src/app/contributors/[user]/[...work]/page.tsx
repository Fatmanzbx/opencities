import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer, Header } from "@/components/header";
import { ShareCertificate } from "@/components/share";
import { NAME, SITE } from "@/lib/brand";
import { findWork } from "@/lib/contributors";

type Props = { params: Promise<{ user: string; work: string[] }> };
export const revalidate = 3600;
export const generateStaticParams = () => [];
const find = async ({ params }: Props) => { const { user, work } = await params; return (await findWork([user, ...work].map(decodeURIComponent).join("/"))) ?? notFound(); };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const w = await find(props), title = `${w.title}, by ${w.user}`, images = [{ url: `/certificates/${w.path}.jpg`, width: 2400, height: 1260, alt: `${w.title}. ${w.thanks} ${w.user}` }];
  return { title, description: w.told, alternates: { canonical: `/contributors/${w.path}` }, openGraph: { title, description: w.told, url: `/contributors/${w.path}`, siteName: NAME, type: "website", images }, twitter: { card: "summary_large_image", title, description: w.told, images } };
}

export default async function Certificate(props: Props) {
  const w = await find(props), out = w.link.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-5xl gap-6 px-5 py-6 text-lg sm:py-10">
        <Link href={`/contributors#${w.user}`} className="-my-1 -ml-2 flex min-h-11 items-center justify-self-start rounded-lg px-2 font-medium text-link">← All contributors</Link>
        <h1 className="sr-only">{w.title}, by {w.user}</h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/certificates/${w.path}.jpg`} alt={`Certificate for ${w.user}. ${w.title}. ${w.thanks}`} width={1200} height={630} className="h-auto w-full rounded-lg bg-[#eeeae1] shadow-[0_1px_2px_rgb(0_0_0/.12),0_18px_50px_-12px_rgb(0_0_0/.35)]" />
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-2.5 pt-2">
          <ShareCertificate page={`${SITE}/contributors/${w.path}`} image={`/certificates/${w.path}.jpg`} title={w.title} text={w.told} />
          <Link href={w.link} {...out} className="flex min-h-12 items-center justify-center rounded-lg border border-line px-5 font-semibold hover:border-ink max-sm:w-full">{w.open}</Link>
        </div>
        <Footer />
      </main>
    </>
  );
}
