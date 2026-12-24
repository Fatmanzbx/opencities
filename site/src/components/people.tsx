import Link from "next/link";
import { Footer, Header } from "./header";
import { T } from "./text";

const TABS = [["people.recent", "/contributors"], ["leaders", "/contributors/leaderboard"]] as const;

/** The contributors page around its two tabs. Each tab is a page of its own, so its address can be shared. */
export function People({ tab, children }: { tab: (typeof TABS)[number][1]; children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-3xl gap-6 px-5 py-10 text-lg sm:py-14">
        <h1 className="text-[clamp(2.75rem,6vw,4.25rem)] leading-none"><T k="contributors" /></h1>
        <p className="text-xl"><T k="people.thanks" links={{ a: "/contribute" }} /></p>
        <div>
          <nav className="flex gap-6 border-b border-line">
            {TABS.map(([k, href]) => <Link key={href} href={href} scroll={false} aria-current={href === tab ? "page" : undefined} className={`-mb-px flex min-h-12 items-center border-b-3 text-xl font-semibold ${href === tab ? "border-[#f3c56b]" : "border-transparent text-muted hover:border-line"}`}><T k={k} /></Link>)}
          </nav>
          {children}
        </div>
        <Footer />
      </main>
    </>
  );
}
