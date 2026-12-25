"use client";
import Link from "next/link";
import type { Landmark } from "opencities/engine";
import type { Listed } from "@/lib/brand";
import { addressIn } from "@/lib/language";
import { badgeOf, seenOf } from "@/lib/tour";
import { Footer, Header } from "./header";
import { usePlaces, useText, useWhere } from "./text";
import { useProgress } from "./tour";

/** Every place as a page to stamp. The finished ones come first, then those someone has started. */
export function Passport({ places: all, stops }: { places: Listed[]; stops: Record<string, Pick<Landmark, "id">[]> }) {
  const { t, language } = useText(), { where } = useWhere(), told = useProgress();
  const pages = usePlaces(all).filter((p) => stops[p.id]?.length).map((place) => { const of = stops[place.id].length, seen = seenOf(told, place.id, stops[place.id]).length; return { place, of, seen, done: seen === of }; }).sort((a, b) => b.seen / b.of - a.seen / a.of);
  const done = pages.filter((p) => p.done).length;
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-6xl gap-6 px-5 py-6 text-lg sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="max-w-2xl"><h1 className="text-[clamp(2.4rem,7vw,4rem)] leading-none">{t("passport")}</h1><p className="pt-3 text-muted">{t("passport.text")}</p></div>
          <div className="min-w-56 flex-1 sm:max-w-80">
            <p className="pb-2 text-2xl font-semibold tracking-tight">{t("passport.count", { seen: done, all: pages.length })}</p>
            <div aria-hidden className="h-3 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-[#1d6b4c]" style={{ width: `${(done / pages.length) * 100}%` }} /></div>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {pages.map(({ place, of, seen, done }) => (
            <li key={place.id}>
              <Link href={done ? badgeOf(language, place.id).page : addressIn(language, `/${place.id}?tour=1`)} prefetch={false} className={`group relative block aspect-[4/5] overflow-hidden rounded-xl border-4 bg-[#102638] text-white ${done ? "border-[#f3c56b]" : seen ? "border-[#7fb2dc]" : "border-line"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {place.picture && <img src={`/places/${place.id}/preview-small.webp`} alt="" loading="lazy" className={`absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none ${seen ? "" : "opacity-55 grayscale group-hover:opacity-100 group-hover:grayscale-0"}`} />}
                {seen > 0 && <Stamp done={done}>{done ? "✓" : `${seen}/${of}`}</Stamp>}
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 via-black/55 to-transparent px-3 pt-10 pb-3">
                  <span className="block text-xl leading-tight font-semibold wrap-anywhere">{place.name}</span>
                  <span className="block truncate text-[15px] leading-tight">{where(place)}</span>
                  <span className="sr-only">. {t("tour.count", { seen, all: of })}.</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Footer />
      </main>
    </>
  );
}

/** A round ink stamp, a little crooked like a real one. */
const Stamp = ({ done, children }: { done: boolean; children: React.ReactNode }) => (
  <span aria-hidden className={`absolute top-2.5 right-2.5 grid size-16 -rotate-12 place-items-center rounded-full font-bold shadow-lg outline-2 -outline-offset-6 sm:size-18 ${done ? "bg-[#1d6b4c] text-3xl outline-white/80 outline-dashed" : "bg-[#0b5cad] text-xl outline-white/50 outline-dashed"}`}>{children}</span>
);
