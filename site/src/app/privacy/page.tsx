import type { Metadata } from "next";
import Image from "next/image";
import { Footer, Header } from "@/components/header";
import { Part, Point } from "@/components/part";
import { T } from "@/components/text";
import { REPO } from "@/lib/brand";
import { LIVE } from "@/lib/live";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-5xl gap-5 px-5 py-10 text-lg sm:py-14">
        <div className="grid items-center gap-8 pb-4 md:grid-cols-[1fr_auto] md:gap-12">
          <div className="grid gap-5">
            <h1 className="text-[clamp(2.75rem,6vw,4.25rem)] leading-none"><T k="privacy" /></h1>
            <p className="max-w-2xl text-xl"><T k="privacy.none" /></p>
          </div>
          <Image src="/brand/logo-large.webp" alt="" width={230} height={230} priority unoptimized className="max-md:-order-1 max-md:size-28" />
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <Part icon="browser" tone="blue" title="privacy.stays">
            <ul className="grid gap-3.5">
              <Point icon="search"><T k="privacy.stays.search" /></Point>
              <Point icon="memory"><T k="privacy.stays.remember" /></Point>
              <Point icon="people"><T k="privacy.stays.name" /></Point>
            </ul>
          </Part>
          <Part icon="place" tone="gold" title="privacy.near">
            <ul className="grid gap-3.5">
              <Point icon="ask"><T k="privacy.near.ask" /></Point>
              <Point icon="pin"><T k="privacy.near.use" /></Point>
              <Point icon="memory"><T k="privacy.near.keep" /></Point>
              <Point icon="forget"><T k="privacy.near.forget" /></Point>
            </ul>
          </Part>
          <Part wide icon="chart" tone="green" title="privacy.count">
            <ul className="grid gap-x-12 gap-y-3.5 md:grid-cols-2">
              <Point icon="chart"><T k="privacy.count.posthog" links={{ a: "https://posthog.com/privacy" }} /></Point>
              <Point icon="press"><T k="privacy.count.receives" /></Point>
              <Point icon="flag"><T k="privacy.count.tours" /></Point>
              <Point icon="music"><T k="privacy.count.music" /></Point>
              <Point icon="day"><T k="privacy.count.ip" /></Point>
              <Point icon="never"><T k="privacy.count.never" /></Point>
              <Point icon="people"><T k="privacy.count.once" /></Point>
            </ul>
          </Part>
          {LIVE && <Part wide icon="people" tone="blue" title="privacy.live">
            <ul className="grid gap-x-12 gap-y-3.5 md:grid-cols-2">
              <Point icon="people"><T k="privacy.live.see" /></Point>
              <Point icon="never"><T k="privacy.live.never" /></Point>
              <Point icon="flag"><T k="privacy.live.far" /></Point>
              <Point icon="chart"><T k="privacy.live.count" /></Point>
              <Point icon="forget"><T k="privacy.live.keep" /></Point>
              <Point icon="server"><T k="privacy.live.host" /></Point>
              <Point icon="forget"><T k="privacy.live.device" /></Point>
              <Point icon="press"><T k="privacy.live.off" /></Point>
            </ul>
          </Part>}
          <Part icon="server" tone="gold" title="privacy.services">
            <ul className="grid gap-3.5">
              <Point icon="shield"><T k="privacy.services.host" /></Point>
              <Point icon="search"><T k="privacy.services.exa" links={{ a: "https://exa.ai/privacy-policy" }} /></Point>
            </ul>
          </Part>
          <Part icon="github" tone="blue" title="privacy.github">
            <ul className="grid gap-3.5">
              <Point icon="open"><T k="privacy.github.public" /></Point>
              <Point icon="license"><T k="privacy.github.shown" /></Point>
            </ul>
          </Part>
          <Part wide icon="fix" tone="green" title="privacy.fix">
            <p><T k="privacy.fix.text" links={{ a: `${REPO}/issues` }} /></p>
          </Part>
        </div>
        <Footer />
      </main>
    </>
  );
}
