"use client";
import { useEffect, useRef, useState } from "react";
import { roundedDown, stepsTo } from "@/lib/explorers";
import { localeOf } from "@/lib/language";
import { still } from "./confetti";
import { useText } from "./text";

let known: number | null = null, played = false;
/** How many people have explored OpenCities, on a board of flaps like an old station clock. Nothing shows until the number is there, or if it can't be reached. */
export function Explorers() {
  const { t, language } = useText(), [people, setPeople] = useState(known), [run, setRun] = useState(played), board = useRef<HTMLDivElement>(null);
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
  let place = 0;
  return (
    <div ref={board} className="relative flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-lg bg-[#f8dfc6] px-3 py-1.5 text-black">
      <p className="sr-only">{says}+ {t("home.explorers")}</p>
      {/* Numbers read from left to right in every language. */}
      <div aria-hidden dir="ltr" className="flex items-center gap-0.5 tabular-nums text-base leading-none font-semibold">
        {[...says, "+"].map((c, i) => {
          const d = digits.indexOf(c);
          return d < 0 ? <span key={i} className={c === "+" ? "ms-0.5" : "self-end pb-[0.1em]"}>{c}</span> : <Flap key={i} digit={d} place={place++} digits={digits} run={run} />;
        })}
      </div>
      <p aria-hidden className="text-center text-sm leading-snug">{t("home.explorers")}</p>
    </div>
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
