"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { roundedDown, stepsTo } from "@/lib/explorers";
import { localeOf } from "@/lib/language";
import { still } from "./confetti";
import { useHere } from "./here";
import { useText } from "./text";

let known: number | null = null, played = false;
/** How many people have explored OpenCities, on a board of flaps like an old station clock. Nothing shows until the number is there, or if it can't be reached. */
export function Explorers() {
  const { t, language } = useText(), { total } = useHere(), [people, setPeople] = useState(known), [run, setRun] = useState(played), board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (known !== null) return;
    let here = true;
    fetch("/api/explorers").then((r) => (r.ok ? r.json() : null)).then((a) => { known = roundedDown(a?.total); if (here) setPeople(known); }).catch(() => {});
    return () => { here = false; };
  }, []);
  // The flaps turn once, when the board is first in view.
  useEffect(() => {
    if (people === null || played || !board.current) return;
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { played = true; setRun(true); seen.disconnect(); } }, { threshold: 0.6 });
    seen.observe(board.current);
    return () => seen.disconnect();
  }, [people]);
  if (people === null) return null;
  const number = new Intl.NumberFormat(localeOf(language)), says = number.format(people), digits = Array.from({ length: 10 }, (_, n) => number.format(n));
  const online = total > 0 && ` (${t("home.online", { count: number.format(total) })})`;
  let place = 0;
  return (
    <div ref={board} className="relative flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-lg bg-[#f8dfc6] px-3 py-1.5 text-black">
      <p className="sr-only">{says}+ {t("home.explorers")}{online}</p>
      {/* Numbers read from left to right in every language. */}
      <div aria-hidden dir="ltr" className="flex items-center gap-0.5 tabular-nums text-base leading-none font-semibold">
        {[...says, "+"].map((c, i) => {
          const d = digits.indexOf(c);
          return d < 0 ? <span key={i} className={c === "+" ? "ms-0.5" : "self-end pb-[0.1em]"}>{c}</span> : <Flap key={i} digit={d} place={place++} digits={digits} run={run} />;
        })}
      </div>
      <p aria-hidden className="text-center text-sm leading-snug">{t("home.explorers")}{online}</p>
    </div>
  );
}

type Builders = { total: number; newest: string[] };
let builders: Builders | null = null;
/** How many people have contributed, with the faces of the newest ones. It leads to the page that thanks them all. Nothing shows until the number is there. */
export function Contributors() {
  const { count } = useText(), [people, setPeople] = useState(builders);
  useEffect(() => {
    if (builders) return;
    let here = true;
    fetch("/api/contributors").then((r) => (r.ok ? r.json() : null)).then((a: Builders | null) => { if (!a?.total) return; builders = a; if (here) setPeople(a); }).catch(() => {});
    return () => { here = false; };
  }, []);
  if (!people) return null;
  return (
    <Link href="/contributors" className="group flex min-h-12 items-center gap-3 rounded-lg bg-[#d5e6f4] px-3 py-1.5 text-start text-[15px] leading-tight text-black hover:brightness-105">
      <span className="flex shrink-0 -space-x-2.5 rtl:space-x-reverse">
        {people.newest.map((user, i) => <Image key={user} src={`https://github.com/${user}.png`} alt="" width={34} height={34} className={`size-8.5 rounded-full border-2 border-[#d5e6f4] bg-white object-cover ${i > 2 ? "max-sm:hidden" : ""}`} />)}
      </span>
      <span className="min-w-0 flex-1">{count("home.contributors", people.total).split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <b key={i} className="font-semibold">{part}</b> : part))}</span>
      <svg className="size-4.5 shrink-0 transition-transform group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1 motion-reduce:transition-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12h16M13.5 5.5 20 12l-6.5 6.5" /></svg>
    </Link>
  );
}

/** One digit. Each turn drops the top half of the old digit onto the bottom half of the new one. */
function Flap({ digit, place, digits, run }: { digit: number; place: number; digits: string[]; run: boolean }) {
  const [[old, now], setPair] = useState(() => (played ? [digit, digit] : [0, 0])), at = useRef(now), landed = useRef(played);
  useEffect(() => {
    if (!run) return;
    let timer = 0;
    const turn = (n: number) => { const was = at.current; at.current = n; setPair([was, n]); };
    // On a later visit to this page, the digits are already in place.
    if (landed.current) return;
    const steps = still() ? [digit] : stepsTo(at.current, digit, place);
    const next = (i: number) => {
      if (i >= steps.length) { landed.current = true; return; }
      // The last few turns slow down, as a real board does.
      timer = window.setTimeout(() => { turn(steps[i]); next(i + 1); }, (i ? 110 : 110 + place * 45) + Math.max(0, 4 - (steps.length - i)) * 55);
    };
    next(0);
    return () => clearTimeout(timer);
  }, [run, digit, place]);
  const half = (n: number, top: boolean, extra = "") => <span className={`absolute inset-x-0 h-1/2 overflow-hidden ${top ? "top-0 rounded-t-[3px] bg-white" : "bottom-0 rounded-b-[3px] bg-[#fffaf4]"} ${extra}`}><span className={`absolute inset-x-0 grid h-[200%] place-items-center ${top ? "top-0" : "bottom-0"}`}>{digits[n]}</span></span>;
  return (
    <span className="relative h-[1.5em] w-[1em] [perspective:6em]">
      {half(now, true)}{half(old, false)}
      {old !== now && <span key={now} className="contents">{half(old, true, "flap-top")}{half(now, false, "flap-bottom")}</span>}
      <span className="absolute inset-x-0 top-1/2 z-10 h-px bg-[#e3c3a3]" />
    </span>
  );
}
