import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer, Header } from "@/components/header";
import { SeePlace } from "@/components/did";
import { ShareCertificate } from "@/components/share";
import { Back, T } from "@/components/text";
import { NAME, SITE } from "@/lib/brand";
import { findCertificate } from "@/lib/contributors";

type Props = { params: Promise<{ path: string[] }> };
export const revalidate = 3600;
export const generateStaticParams = () => [];
const find = async ({ params }: Props) => { return (await findCertificate((await params).path.join("/"))) ?? notFound(); };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const w = await find(props), title = w.title, images = [{ url: `/certificates/${w.path}.jpg`, width: 2400, height: 1260, alt: `${w.title}. ${w.made}.` }];
  return { title, description: w.told, alternates: { canonical: `/contributors/${w.path}` }, openGraph: { title, description: w.told, url: `/contributors/${w.path}`, siteName: NAME, type: "website", images }, twitter: { card: "summary_large_image", title, description: w.told, images } };
}

export default async function Certificate(props: Props) {
  const w = await find(props), out = w.link.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-5xl gap-6 px-5 py-6 text-lg sm:py-10">
        <Link href={`/contributors#${w.user}`} className="-my-1 -ms-2 flex min-h-11 items-center justify-self-start rounded-lg px-2 font-medium text-link"><Back /> <T k="people.all" /></Link>
        <h1 className="sr-only">{w.title}</h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/certificates/${w.path}.jpg`} alt={`Certificate for ${w.user}. ${w.title}. ${w.made}.`} width={1200} height={630} className="h-auto w-full rounded-lg bg-[#faf7f0] shadow-[0_1px_2px_rgb(0_0_0/.12),0_18px_50px_-12px_rgb(0_0_0/.35)]" />
        <div className="pt-2">
          <ShareCertificate page={`${SITE}/contributors/${w.path}`} image={`/certificates/${w.path}.jpg`} title={w.title} text={w.told}>
            <Link href={w.link} {...out} className="flex min-h-14 items-center justify-center gap-2.5 rounded-lg bg-[#f3c56b] px-6 py-2 text-center text-xl font-semibold text-black hover:brightness-105 max-sm:col-span-2">{w.place ? <SeePlace place={w.place} /> : <T k="openmap" />}<span aria-hidden className="rtl:-scale-x-100">→</span></Link>
          </ShareCertificate>
        </div>
        <Footer />
      </main>
    </>
  );
}
