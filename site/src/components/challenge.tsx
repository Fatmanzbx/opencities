"use client";
import { useEffect, useState } from "react";
import { useText } from "./text";
import type { Listed } from "@/lib/brand";
import { CHALLENGE, dayOf, progress } from "@/lib/challenge";

const KEY = "opencities-challenge";

/** The monthly challenge: a slim strip on the map. Once closed it stays a small chip, until the next challenge. */
export function Banner({ places, onAdd }: { places: Listed[]; onAdd: () => void }) {
  // The day and the saved choice are only known in the browser, so nothing shows until then.
  const { t, language } = useText();
  const [open, setOpen] = useState<boolean | null>(null), [today, setToday] = useState("");
  useEffect(() => {
    let closed = false;
    try { closed = localStorage.getItem(KEY) === CHALLENGE.id; } catch { /* storage is blocked */ }
    setToday(dayOf(new Date()));
    setOpen(!closed);
  }, []);
  const now = today ? progress(places, today) : null;
  if (open === null || !now) return null;
  const numbers = { built: now.built, goal: now.goal, left: now.left };
  const change = (to: boolean) => { setOpen(to); try { if (to) localStorage.removeItem(KEY); else localStorage.setItem(KEY, CHALLENGE.id); } catch { /* storage is blocked */ } };
  const spot = "absolute left-3 z-10 glass rounded-lg max-lg:top-14 lg:bottom-12";
  const short = t("challenge.short", numbers);
  if (!open) return <button onClick={() => change(true)} aria-label={`${short}. ${t("challenge.open")}`} className={`${spot} min-h-9 px-3 text-[15px] font-medium`}>{short}</button>;
  const [y, m, d] = CHALLENGE.end.split("-").map(Number), end = new Date(y, m - 1, d).toLocaleDateString(language, { month: "long", day: "numeric" });
  return (
    <section aria-label={t("challenge")} className={`${spot} flex items-center gap-4 py-1 pr-1 pl-4 max-lg:right-[4.75rem] max-lg:gap-2 max-lg:pl-3 lg:max-w-[calc(100%-5.5rem)] short:right-[7.5rem]`}>
      <div className="grid min-w-0 flex-1 gap-1.5 py-1.5">
        <p className="text-[15px] leading-tight font-medium"><span className="max-lg:hidden">{now.done ? t("challenge.met") : t("challenge.goal", { goal: now.goal, date: end })} </span>{now.done ? t("challenge.built", numbers) : <><span className="max-lg:hidden">{t("challenge.now", numbers)}</span><span className="lg:hidden">{short}</span></>}</p>
        <div role="progressbar" aria-label={short} aria-valuemin={0} aria-valuemax={now.goal} aria-valuenow={Math.min(now.built, now.goal)} className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#f3c56b]" style={{ width: `${Math.min(100, (now.built / now.goal) * 100)}%` }} /></div>
      </div>
      <button onClick={onAdd} className="min-h-9 shrink-0 rounded-md bg-[#f3c56b]! px-3.5 text-[15px] font-semibold text-black hover:brightness-105 max-lg:px-2.5">{t("challenge.add")}</button>
      <button onClick={() => change(false)} aria-label={t("challenge.close")} className="grid size-11 shrink-0 place-items-center rounded-md max-lg:-ml-2 max-lg:size-9"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </section>
  );
}
