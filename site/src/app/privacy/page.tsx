import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { T } from "@/components/text";
import { REPO } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-2xl gap-5 px-5 py-10 text-lg">
        <h1 className="text-5xl"><T k="privacy" /></h1>
        <p><T k="privacy.none" /></p>
        <p><T k="privacy.posthog" links={{ a: "https://posthog.com/privacy" }} /></p>
        <p><T k="privacy.count" /></p>
        <p><T k="privacy.near" /></p>
        <p><T k="privacy.host" /></p>
        <p><T k="privacy.exa" links={{ a: "https://exa.ai/privacy-policy" }} /></p>
        <p><T k="privacy.github" /></p>
        <p><T k="privacy.fix" links={{ a: `${REPO}/issues` }} /></p>
        <Footer />
      </main>
    </>
  );
}
