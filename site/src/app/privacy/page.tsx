import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { REPO } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-2xl gap-5 px-5 py-10 text-lg">
        <h1 className="text-5xl">Privacy</h1>
        <p>OpenCities has no accounts, no cookies, no ads and no analytics. What you search for stays in your browser, which also remembers how wide you made the side panel and whether you closed the challenge banner.</p>
        <p>The site is hosted by Vercel, which handles basic request details such as your IP address to deliver pages and keep them secure.</p>
        <p>Contributions happen on GitHub. Your username and what you submit are public there, and your username appears beside your work on the map. The contributors page and the certificate made for each contributor also show your GitHub picture.</p>
        <p>To correct or remove something, <a className="font-medium text-link underline" href={`${REPO}/issues`} target="_blank" rel="noopener noreferrer">open an issue on GitHub</a>.</p>
        <Footer credit />
      </main>
    </>
  );
}
