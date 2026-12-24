import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer, Header } from "@/components/header";
import { T } from "@/components/text";
import { Leaderboard } from "@/components/leaderboard";
import { DidFor, ShareName } from "@/components/did";
import { REPO } from "@/lib/brand";
import { contributors, generalOf } from "@/lib/contributors";
import { leaders } from "@/lib/leaders";

export const metadata: Metadata = { title: "Contributors", description: "The people who have built OpenCities, and what they added." };
export const revalidate = 3600;

const BUTTON = "flex min-h-11 shrink-0 items-center rounded-lg bg-[#f3c56b] px-4 font-semibold text-black hover:brightness-105";

export default async function Contributors() {
  const people = await Promise.all((await contributors()).map(async (c) => ({ ...c, general: await generalOf(c) })));
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-3xl gap-6 px-5 py-10 text-lg sm:py-14">
        <h1 className="text-[clamp(2.75rem,6vw,4.25rem)] leading-none"><T k="contributors" /></h1>
        <p className="text-xl"><T k="people.thanks" links={{ a: "/contribute" }} /></p>
        <Leaderboard leaders={leaders(people)} />
        <ul className="border-t border-line">
          {people.map((c) => (
            <li key={c.user} id={c.user} className="flex scroll-mt-20 gap-4 border-b border-line py-6 sm:gap-5">
              <Image src={`https://github.com/${c.user}.png`} alt="" width={56} height={56} className="size-14 shrink-0 rounded-full bg-surface" />
              <div className="grid min-w-0 flex-1 gap-2">
                <h2 className="font-sans text-2xl font-semibold break-words"><a className="hover:underline" href={`https://github.com/${c.user}`} target="_blank" rel="noopener noreferrer">{c.user}</a></h2>
                <ul className="grid gap-1.5">
                  {c.founder && (
                    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <T k="people.started" />
                      <Link href={`/contributors/${c.user}`} className={BUTTON}><ShareName /></Link>
                    </li>
                  )}
                  {c.places.map((p) => <li key={p.place.id}><DidFor {...p} /></li>)}
                  {c.pulls.map((p) => (
                    <li key={p.number} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-1.5">
                      <span className="min-w-0 flex-1 basis-72 break-words text-muted"><T k="people.pull" values={{ number: p.number, title: p.title }} links={{ a: `${REPO}/pull/${p.number}` }} /></span>
                      <Link href={`/contributors/${c.user}/${p.number}`} className={BUTTON}><ShareName /></Link>
                    </li>
                  ))}
                </ul>
                {!c.founder && c.general.length > 0 && <div className="mt-1.5 flex flex-wrap gap-2.5">
                  {c.general.map((w) => <Link key={w.path} href={`/contributors/${w.path}`} className={BUTTON}><ShareName place={c.general.length > 1 || c.pulls.length ? w.place : undefined} /></Link>)}
                </div>}
              </div>
            </li>
          ))}
        </ul>
        <Footer />
      </main>
    </>
  );
}
