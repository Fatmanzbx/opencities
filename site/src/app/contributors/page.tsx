import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer, Header } from "@/components/header";
import { REPO } from "@/lib/brand";
import { contributors } from "@/lib/contributors";

export const metadata: Metadata = { title: "Contributors", description: "The people who have built OpenCities, and what they added." };
export const revalidate = 3600;
const a = "font-medium text-link underline";

export default async function Contributors() {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-3xl gap-6 px-5 py-10 text-lg sm:py-14">
        <h1 className="text-[clamp(2.75rem,6vw,4.25rem)] leading-none">Contributors</h1>
        <p className="text-xl">Thank you to everyone who has helped build OpenCities. <Link className={a} href="/contribute">Add your name</Link>.</p>
        <ul className="border-t border-line">
          {(await contributors()).map((c) => (
            <li key={c.user} id={c.user} className="flex gap-4 border-b border-line py-6 sm:gap-5">
              <Image src={`https://github.com/${c.user}.png`} alt="" width={56} height={56} className="size-14 shrink-0 rounded-full bg-surface" />
              <div className="grid min-w-0 flex-1 gap-2">
                <h2 className="font-sans text-2xl font-semibold break-words"><a className="hover:underline" href={`https://github.com/${c.user}`} target="_blank" rel="noopener noreferrer">{c.user}</a></h2>
                <ul className="grid gap-1.5">
                  {c.founder && <li>Started OpenCities</li>}
                  {c.places.map((p) => <li key={p.id}><Link className={a} href={`/${p.id}`}>{p.name}</Link>: {p.did}</li>)}
                  {c.pulls.map((p) => <li key={p.number} className="break-words text-muted">Pull request <a className={a} href={`${REPO}/pull/${p.number}`} target="_blank" rel="noopener noreferrer">#{p.number}</a>: {p.title}</li>)}
                </ul>
                <div className="mt-1.5 flex flex-wrap gap-2.5">
                  {c.certificates.map((w) => <Link key={w.path} href={`/contributors/${w.path}`} className="flex min-h-11 items-center rounded-lg bg-[#f3c56b] px-4 font-semibold text-black hover:brightness-105">Share {c.certificates.length > 1 && `${w.name} `}certificate</Link>)}
                </div>
              </div>
            </li>
          ))}
        </ul>
        <Footer />
      </main>
    </>
  );
}
