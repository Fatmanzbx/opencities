import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer, Header } from "@/components/header";
import { REPO } from "@/lib/brand";
import { contributors, type Work } from "@/lib/contributors";
import { pageMeta } from "@/lib/meta";

export const metadata: Metadata = pageMeta("/contributors", "Contributors", "The people who have built OpenCities, and what they added.");
export const revalidate = 3600;
const a = "font-medium text-link underline";

/** One contribution, with the way to its certificate. */
const Line = ({ work, children }: { work: Work; children: React.ReactNode }) => (
  <li className="flex items-center justify-between gap-4 py-1.5">
    <span className="min-w-0 break-words">{children}</span>
    <Link href={`/contributors/${work.path}`} prefetch={false} aria-label={`Certificate for ${work.title}`} className="flex min-h-11 shrink-0 items-center rounded-lg border border-line px-3.5 text-base font-medium hover:border-ink">Certificate</Link>
  </li>
);

export default async function Contributors() {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-3xl gap-6 px-5 py-10 text-lg sm:py-14">
        <h1 className="text-[clamp(2.75rem,6vw,4.25rem)] leading-none">Contributors</h1>
        <p className="text-xl">Thank you to everyone who has helped build OpenCities. Each contribution has a certificate to share. <Link className={a} href="/contribute">Add your name</Link>.</p>
        <ul className="border-t border-line">
          {(await contributors()).map((c) => (
            <li key={c.user} id={c.user} className="flex scroll-mt-4 gap-4 border-b border-line py-6 max-sm:flex-col sm:gap-5">
              <Image src={`https://github.com/${c.user}.png`} alt="" width={56} height={56} className="size-14 shrink-0 rounded-full bg-surface" />
              <div className="grid min-w-0 flex-1 gap-2">
                <h2 className="font-sans text-2xl font-semibold break-words"><a className="hover:underline" href={`https://github.com/${c.user}`} target="_blank" rel="noopener noreferrer">{c.user}</a></h2>
                <ul>
                  {c.founder && <Line work={c.founder}>Started OpenCities</Line>}
                  {c.places.map((p) => <Line key={p.id} work={p.work}><Link className={a} href={`/${p.id}`}>{p.name}</Link>: {p.did}</Line>)}
                  {c.pulls.map((p) => <Line key={p.number} work={p.work}><span className="text-muted">Pull request <a className={a} href={`${REPO}/pull/${p.number}`} target="_blank" rel="noopener noreferrer">#{p.number}</a>: {p.title}</span></Line>)}
                </ul>
                {c.pieces.length > 0 && (
                  <div className="grid gap-2.5 pt-2">
                    <h3 className="font-semibold">Buildings and landmarks</h3>
                    {/* Pictures load only as they scroll into view. */}
                    <ul className="flex snap-x gap-3 overflow-x-auto pb-3 [scrollbar-width:thin]">
                      {c.pieces.map((w) => (
                        <li key={w.path} className="w-64 shrink-0 snap-start">
                          <Link href={`/contributors/${w.path}`} prefetch={false} className="group grid gap-1.5">
                            <Image src={`/certificates/${w.path}.jpg`} alt="" width={256} height={134} className="h-auto w-full rounded-md bg-[#eeeae1] transition-[filter] group-hover:brightness-95" />
                            <span className="truncate text-base font-medium group-hover:underline">{w.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <Footer />
      </main>
    </>
  );
}
