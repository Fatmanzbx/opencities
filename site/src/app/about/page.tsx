import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { REPO } from "@/lib/brand";

export const metadata: Metadata = { title: "About" };
const a = "font-medium text-link underline";

export default function About() {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-2xl gap-6 px-5 py-10 text-lg [&_h2]:mt-4 [&_h2]:text-3xl [&_li]:ml-5 [&_li]:list-disc [&_ul]:grid [&_ul]:gap-1.5">
        <h1 className="text-5xl leading-[1.05]">An open-source 3D map that everyone can build</h1>
        <p>The best 3D maps belong to companies, and developers can only rent them. OpenCities is open source, so you can download it, change it and use it in your own product. Anyone can improve it with the AI they already use.</p>
        <h2>What open source means here</h2>
        <ul>
          <li>All of the code and city data is public <a className={a} href={REPO} target="_blank" rel="noopener noreferrer">on GitHub</a>.</li>
          <li>It is free, including for commercial projects.</li>
          <li>Anyone can suggest a change, and every change is public.</li>
        </ul>
        <h2>What is real</h2>
        <ul>
          <li>Building outlines, streets and water come from OpenStreetMap.</li>
          <li>Many heights in the first four cities were measured by public laser scans. The rest come from the map or are estimated.</li>
          <li>Window patterns, and most wall colors, are typical of the place. They are not a record of each building.</li>
          <li>Facts marked as checked have a source and a date from a contributor.</li>
        </ul>
        <h2>Which places belong here</h2>
        <p>Towns of 5,000 people or more, college towns, and national or major protected parks, in any country.</p>
        <h2>Who checks the work</h2>
        <p>Every contribution passes automatic checks for its format, position, size and sources. Then a person reviews it on GitHub. New places stay marked as drafts until that review.</p>
        <h2>Licenses</h2>
        <p>The code is MIT. City data built from OpenStreetMap is ODbL. Some places include data under other open licenses, and <a className={a} href={`${REPO}/blob/main/DATA-LICENSE.md`} target="_blank" rel="noopener noreferrer">the data license page</a> lists all of them. The globe uses NASA's Blue Marble pictures and Natural Earth borders, both public domain.</p>
        <Footer credit />
      </main>
    </>
  );
}
