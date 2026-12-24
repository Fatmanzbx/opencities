import Image from "next/image";
import Link from "next/link";
import { BUILDERS, NAME, REPO } from "@/lib/brand";

export const Header = ({ middle }: { middle?: React.ReactNode }) => (
  <header className="flex h-16 shrink-0 items-center gap-4 max-sm:gap-2 border-b border-line bg-page px-4 sm:px-5">
    <Link href="/" className="flex shrink-0 items-center gap-2.5">
      <Image src="/brand/logo.png" alt="" width={36} height={36} priority unoptimized />
      <span className="text-xl font-semibold tracking-tight">{NAME}</span>
    </Link>
    {middle}
    <div className="ml-auto flex shrink-0 items-center">
      <a href={REPO} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 max-sm:px-3 font-medium hover:bg-surface">
        <svg width="22" height="22" viewBox="0 0 16 16" fill="currentColor" aria-hidden><path d="M8 0a8 8 0 0 0-2.5 15.6c.4.1.5-.2.5-.4v-1.4c-2.2.5-2.7-1-2.7-1-.4-.9-.9-1.2-.9-1.2-.7-.5.1-.5.1-.5.8.1 1.2.8 1.2.8.7 1.2 1.9.9 2.3.7.1-.5.3-.9.5-1.1-1.8-.2-3.6-.9-3.6-4 0-.9.3-1.6.8-2.1-.1-.2-.4-1 .1-2.1 0 0 .7-.2 2.2.8a7.5 7.5 0 0 1 4 0c1.5-1 2.2-.8 2.2-.8.4 1.1.2 1.9.1 2.1.5.6.8 1.3.8 2.1 0 3.1-1.9 3.7-3.7 3.9.3.3.6.8.6 1.5v2.2c0 .2.1.5.6.4A8 8 0 0 0 8 0Z" /></svg>
        <span>Open source<span className="max-xl:sr-only"> on GitHub</span></span>
      </a>
    </div>
  </header>
);

/** The About and Privacy pages also say who built it. */
export const Footer = ({ credit }: { credit?: boolean }) => (
  <footer className="flex flex-wrap gap-x-5 text-base text-muted [&_a]:py-2 [&_a]:hover:underline">
    <Link href="/about">About</Link>
    <Link href="/contributors">Contributors</Link>
    <Link href="/privacy">Privacy</Link>
    {credit && <p className="py-2 [&_a]:underline">Built by <a href={BUILDERS[0].linkedin} target="_blank" rel="noopener noreferrer">{BUILDERS[0].name}</a> and <a href={BUILDERS[1].linkedin} target="_blank" rel="noopener noreferrer">{BUILDERS[1].name}</a></p>}
  </footer>
);
