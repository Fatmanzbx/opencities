import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer, Header } from "@/components/header";
import { REPO, where } from "@/lib/brand";
import { allPlaces } from "@/lib/places";

export const metadata: Metadata = { title: "About" };
const a = "font-medium text-link underline";

// Thin-line icons on a 24 by 24 grid.
const ICONS = {
  open: "M12 13.5v7M9 21l1.2-6.2M15 21l-1.2-6.200M12 13.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8.5 19.300a8.5 8.5 0 1 1 7 0",
  free: "M20 12v8.500H4V12M2.5 7.500h19V12h-19ZM12 7.500v13M12 7.500S10.5 3 8 3a2.2 2.2 0 0 0 0 4.500ZM12 7.500S13.5 3 16 3a2.2 2.2 0 0 1 0 4.500Z",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.300a3.5 3.5 0 0 1 0 6.400M18 14.500c2.1.8 3.5 2.8 3.5 5.5",
  real: "M3.5 20.500V10l7-3.500v14M10.5 20.500V3.500l10 4v13M2 20.500h20M14 11h3M14 15h3M6.5 13.500h1M6.5 17h1",
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16M9 8.500h6M9 15.500h6",
  window: "M4.5 3.500h15v17h-15ZM12 3.500v17M4.5 12h15",
  checked: "M12 21.500a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19ZM7.5 12.300l3 3 6-6.3",
  place: "M12 21.500S5 15.3 5 9.800a7 7 0 0 1 14 0c0 5.5-7 11.7-7 11.700ZM12 12.300a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  shield: "M12 2.5 4.5 5.500v6c0 4.7 3.1 8.3 7.5 10 4.4-1.7 7.5-5.3 7.5-10v-6ZM8.5 12l2.5 2.5 4.5-5",
  license: "M6 2.500h8.500L19 7v14.500H6ZM14 2.500V7.500h5M9 12h7M9 16h7",
};
const LOGOS = {
  github: { box: "0 0 16 16", d: "M8 0a8 8 0 0 0-2.5 15.6c.4.1.5-.2.5-.4v-1.4c-2.2.5-2.7-1-2.7-1-.4-.9-.9-1.2-.9-1.2-.7-.5.1-.5.1-.5.8.1 1.2.8 1.2.8.7 1.2 1.9.9 2.3.7.1-.5.3-.9.5-1.1-1.8-.2-3.6-.9-3.6-4 0-.9.3-1.6.8-2.1-.1-.2-.4-1 .1-2.1 0 0 .7-.2 2.2.8a7.5 7.5 0 0 1 4 0c1.5-1 2.2-.8 2.2-.8.4 1.1.2 1.9.1 2.1.5.6.8 1.3.8 2.1 0 3.1-1.9 3.7-3.7 3.9.3.3.6.8.6 1.5v2.2c0 .2.1.5.6.4A8 8 0 0 0 8 0Z" },
  openstreetmap: { box: "0 0 24 24", d: "M2.672 23.969c-.352-.089-.534-.234-1.471-1.168C.085 21.688.014 21.579.018 20.999c0-.645-.196-.414 3.368-3.986 3.6-3.608 3.415-3.451 4.064-3.449.302 0 .378.016.62.14l.277.14 1.744-1.744-.218-.343c-.425-.662-.825-1.629-1.006-2.429a7.657 7.657 0 0 1 1.479-6.44c2.49-3.12 6.959-3.812 10.26-1.588 1.812 1.218 2.99 3.099 3.328 5.314.07.467.07 1.579 0 2.074a7.554 7.554 0 0 1-2.205 4.402 6.712 6.712 0 0 1-1.943 1.401c-.959.483-1.775.71-2.881.803-1.573.131-3.32-.305-4.656-1.163l-.343-.218-1.744 1.744.14.28c.125.241.14.316.14.617.003.651.156.467-3.426 4.049-2.761 2.756-3.186 3.164-3.398 3.261-.271.125-.69.171-.945.106zM17.485 13.95a6.425 6.425 0 0 0 4.603-3.51c1.391-2.899.455-6.306-2.227-8.108-.638-.43-1.529-.794-2.367-.962-.581-.117-1.809-.104-2.414.025a6.593 6.593 0 0 0-2.452 1.064c-.444.315-1.177 1.048-1.487 1.487a6.384 6.384 0 0 0 .38 7.907 6.406 6.406 0 0 0 3.901 2.136c.509.078 1.542.058 2.065-.037zm-3.738 7.376a80.97 80.97 0 0 1-2.196-.651c-.025-.028 1.207-4.396 1.257-4.449.023-.026 4.242 1.152 4.414 1.236.062.026-.003.288-.525 2.102a398.513 398.513 0 0 0-.635 2.236c-.025.087-.069.156-.097.156-.028-.003-1.028-.287-2.219-.631zm2.912.524c0-.053 1.227-4.333 1.246-4.347.047-.034 4.324-1.23 4.341-1.211.019.019-1.199 4.337-1.23 4.36-.02.019-4.126 1.191-4.259 1.218-.054.011-.098 0-.098-.019zm-7.105-1.911c.846-.852 1.599-1.627 1.674-1.728.171-.218.405-.732.472-1.015.026-.118.053-.352.058-.522l.011-.307.182-.051c.103-.028.193-.044.202-.034.023.025-1.207 4.321-1.246 4.36-.02.016-.677.213-1.464.436l-1.425.405 1.537-1.542zm8.289-3.06a1.371 1.371 0 0 1-.059-.187l-.044-.156.156-.028c1.339-.227 2.776-.856 3.908-1.713.16-.125.252-.171.265-.134.054.165.272.95.265.959-.034.034-4.48 1.282-4.492 1.261zm-15.083-1.3c-.05-.039-1.179-3.866-1.264-4.29-.016-.084.146-.044 2.174.536 2.121.604 2.192.629 2.222.74.028.098.011.129-.125.223-.084.059-.769.724-1.523 1.479a63.877 63.877 0 0 1-1.39 1.367c-.016 0-.056-.025-.093-.054zm.821-4.378c-1.188-.343-2.164-.623-2.167-.626-.016-.012 1.261-4.433 1.285-4.46.022-.022 4.422 1.211 4.469 1.252.009.009-.269 1.017-.618 2.239-.576 2.02-.643 2.224-.723 2.22-.05-.003-1.059-.285-2.247-.626zm2.959.538c.012-.031.212-.723.444-1.534l.42-1.476.056.321c.093.556.265 1.188.464 1.741.106.296.187.539.181.545-.008.006-.332.101-.719.212-.389.109-.741.21-.786.224-.058.016-.075.006-.059-.034zM4.905 6.112c-1.187-.339-2.167-.635-2.18-.654-.04-.062-1.246-4.321-1.23-4.338.026-.025 4.31 1.204 4.351 1.246.047.051 1.28 4.379 1.246 4.376L4.91 6.113zm2.148-1.713l-.519-1.806-.078-.28 1.693-.483c.934-.265 1.724-.495 1.76-.508.034-.016-.083.14-.26.336A8.729 8.729 0 0 0 7.69 5.23a4.348 4.348 0 0 0-.132.561c0 .293-.115-.025-.505-1.39z" },
};
type Mark = keyof typeof ICONS | keyof typeof LOGOS;
const Icon = ({ name, size }: { name: Mark; size: number }) => name in LOGOS
  ? <svg className="shrink-0" width={size} height={size} viewBox={LOGOS[name as keyof typeof LOGOS].box} fill="currentColor" aria-hidden><path d={LOGOS[name as keyof typeof LOGOS].d} /></svg>
  : <svg className="shrink-0" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[name as keyof typeof ICONS]} /></svg>;

// Colors come from the globe: ocean, land and city lights.
const TONES = { blue: "bg-[#0b5cad] text-white", green: "bg-[#1d6b4c] text-white", gold: "bg-[#f3c56b] text-black" };
const Part = ({ icon, tone, title, wide, children }: { icon: Mark; tone: keyof typeof TONES; title: string; wide?: boolean; children: React.ReactNode }) => (
  <section className={`grid content-start gap-4 rounded-lg border border-line p-6 sm:p-7 ${wide ? "md:col-span-2" : ""}`}>
    <span className={`grid size-13 place-items-center rounded-lg ${TONES[tone]}`}><Icon name={icon} size={28} /></span>
    <h2 className="text-[2rem] leading-tight">{title}</h2>
    {children}
  </section>
);
const Point = ({ icon, children }: { icon: Mark; children: React.ReactNode }) => <li className="flex gap-3.5"><span className="mt-0.5 text-muted"><Icon name={icon} size={24} /></span><span>{children}</span></li>;

export default async function About() {
  const places = (await allPlaces()).filter((p) => p.picture).slice(0, 4);
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-5xl gap-5 px-5 py-10 text-lg sm:py-14">
        <div className="grid items-center gap-8 pb-4 md:grid-cols-[1fr_auto] md:gap-12">
          <div className="grid gap-5">
            <h1 className="text-[clamp(2.75rem,6vw,4.25rem)] leading-none">An open-source 3D map that everyone can build</h1>
            <p className="max-w-2xl text-xl">The best 3D maps belong to companies, and developers can only rent them. OpenCities is open source, so you can download it, change it and use it in your own product. Anyone can improve it with the AI they already use.</p>
          </div>
          <Image src="/brand/logo.png" alt="The OpenCities beaver, in a hard hat, holding the earth" width={230} height={230} priority unoptimized className="max-md:-order-1 max-md:size-28" />
        </div>
        <ul className="grid grid-cols-2 gap-3 pb-3 md:grid-cols-4">
          {places.map((p) => (
            <li key={p.id}>
              <Link href={`/${p.id}`} aria-label={`${p.name}, ${where(p)}`} className="group relative block aspect-[8/5] overflow-hidden rounded-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/places/${p.id}/preview-small.webp`} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-3.5 pt-8 pb-2.5 leading-tight font-medium text-white">{p.name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="grid gap-5 md:grid-cols-2">
          <Part icon="open" tone="blue" title="What open source means here">
            <ul className="grid gap-3.5">
              <Point icon="github">All of the code and city data is public <a className={a} href={REPO} target="_blank" rel="noopener noreferrer">on GitHub</a>.</Point>
              <Point icon="free">It is free, including for commercial projects.</Point>
              <Point icon="people">Anyone can suggest a change, and every change is public.</Point>
            </ul>
          </Part>
          <Part icon="real" tone="green" title="What is real">
            <ul className="grid gap-3.5">
              <Point icon="openstreetmap">Building outlines, streets and water come from OpenStreetMap.</Point>
              <Point icon="scan">Many heights in the first four cities were measured by public laser scans. The rest come from the map or are estimated.</Point>
              <Point icon="window">Window patterns, and most wall colors, are typical of the place. They are not a record of each building.</Point>
              <Point icon="checked">Facts marked as checked have a source and a date from a contributor.</Point>
            </ul>
          </Part>
          <Part icon="place" tone="gold" title="Which places belong here">
            <p>Towns of 5,000 people or more, college towns, and national or major protected parks, in any country.</p>
          </Part>
          <Part icon="shield" tone="blue" title="Who checks the work">
            <p>Every contribution passes automatic checks for its format, position, size and sources. Then a person reviews it on GitHub. New places stay marked as drafts until that review.</p>
          </Part>
          <Part wide icon="license" tone="green" title="Licenses">
            <p className="max-w-3xl">The code is MIT. City data built from OpenStreetMap is ODbL. Some places include data under other open licenses, and <a className={a} href={`${REPO}/blob/main/DATA-LICENSE.md`} target="_blank" rel="noopener noreferrer">the data license page</a> lists all of them. The globe uses NASA's Blue Marble pictures and Natural Earth borders, both public domain.</p>
          </Part>
        </div>
        <Footer credit />
      </main>
    </>
  );
}
