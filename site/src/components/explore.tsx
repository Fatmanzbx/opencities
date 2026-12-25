"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { type Listed, plain, search } from "@/lib/brand";
import { addressIn } from "@/lib/language";
import { LanguagePicker } from "./language";
import { useText, useWhere } from "./text";
import { PlaceCard } from "./card";
import { Globe } from "./globe";
import { NearButton, type OnNear } from "./near";

const KINDS = ["all", "city", "park"] as const;

/** Every place, on a globe and as pictures. */
export function Explore({ places, current, onPick, onNear, onAdd, onClose }: { places: Listed[]; current: Listed; onPick: (p: Listed) => void; onNear: OnNear; onAdd: (name: string) => void; onClose: () => void }) {
  const { t, count, language } = useText(), { country: named } = useWhere();
  const [query, setQuery] = useState(""), [kind, setKind] = useState<(typeof KINDS)[number]>("all"), [country, setCountry] = useState(""), [hover, setHover] = useState<string | null>(null), [dive, setDive] = useState<Listed | null>(null), [lost, setLost] = useState(false);
  const typed = useDeferredValue(query), box = useRef<HTMLDivElement>(null);
  const countries = useMemo(() => [...new Map(places.map((p) => [p.country, named(p)]))].sort((a, b) => a[1].localeCompare(b[1], language)), [places, named, language]);
  const shown = useMemo(() => search(places, typed).filter((p) => (kind === "all" || p.kind === kind) && (!country || p.country === country)), [places, typed, kind, country]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    if (matchMedia("(pointer: fine)").matches) box.current?.querySelector("input")?.focus();
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  const missing = Boolean(typed.trim()) && !shown.some((p) => [p.name, p.english ?? ""].some((n) => plain(n) === plain(typed)));
  const pick = (p: Listed) => (p.id === current.id ? onClose() : setDive(p));

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={t("explore.label")} className="fixed inset-0 z-50 flex flex-col bg-page lg:flex-row-reverse">
      <div className="relative h-[40dvh] shrink-0 bg-[radial-gradient(circle_at_50%_45%,#101418,#000_70%)] lg:h-auto lg:flex-1">
        <Globe places={places} shown={shown} start={current.center} hover={hover} onHover={setHover} onPick={pick} dive={dive} onArrive={() => dive && onPick(dive)} />
        <button onClick={onClose} className="absolute top-3 left-3 z-10 min-h-11 glass rounded-lg px-4 font-medium lg:hidden">← {t("back", { place: current.name })}</button>
        <div className="absolute top-3 right-3 z-10 lg:hidden"><LanguagePicker /></div>
        <div className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-500 ${dive ? "opacity-70 delay-500" : "opacity-0"}`} />
      </div>
      <section className="flex min-h-0 flex-1 flex-col lg:w-[560px] lg:flex-none">
        <div className="grid gap-3 border-b border-line p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 max-lg:hidden"><button onClick={onClose} className="-ml-2 min-h-11 rounded-lg px-2 text-left font-medium text-link">← {t("back", { place: current.name })}</button><LanguagePicker /></div>
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-[2.75rem] leading-none max-lg:hidden">{count("explore.title", places.length)}</h2>
            <Link href={addressIn(language, "/passport")} className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[#1d6b4c] px-4 font-semibold text-white hover:brightness-110 max-lg:w-full max-lg:justify-center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f3c56b" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4.500" y="2.500" width="15" height="19" rx="2.200" /><circle cx="12" cy="10" r="4" /><path d="M8 10h8M12 6c-2 2.400-2 5.600 0 8M12 6c2 2.400 2 5.600 0 8M9 18h6" /></svg>{t("passport")}</Link>
          </div>
          <div className="flex gap-2">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search.hint")} aria-label={t("search")} className="min-h-12 w-full min-w-0 rounded-lg border border-line bg-surface px-4 placeholder:text-muted" />
          <NearButton places={places} onFound={(p, spot) => { setLost(!p); onNear(p, spot); if (p) pick(p); }} />
          </div>
          {lost && <p role="alert" className="text-base">{t("near.failed")}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {KINDS.map((id) => <button key={id} aria-pressed={kind === id} onClick={() => setKind(id)} className={`min-h-10 rounded-lg border px-3 font-medium ${kind === id ? "border-ink bg-ink text-page" : "border-line hover:border-ink"}`}>{t(`kind.${id}`)}</button>)}
            {countries.length > 1 && (
              <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label={t("country")} className="min-h-10 w-40 rounded-lg border border-line bg-page px-3 font-medium">
                <option value="">{t("country.all")}</option>
                {countries.map((c) => <option key={c[0]} value={c[0]}>{c[1]}</option>)}
              </select>
            )}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 [scrollbar-width:thin] sm:p-5">
          {missing && <Missing name={typed.trim()} onAdd={onAdd} />}
          <p className={shown.length === places.length || !shown.length ? "sr-only" : "label mb-3 text-muted"} role="status">{count("places", shown.length)}</p>
          <div className="grid grid-cols-2 gap-3">{shown.map((p) => <PlaceCard key={p.id} place={p} current={p.id === current.id} lit={p.id === hover} onPick={pick} onHover={setHover} />)}</div>
        </div>
        {/* A search with no match offers the same thing at the top, with the name filled in. */}
        {!missing && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line p-4 sm:px-5">
            <p className="text-lg leading-tight font-semibold">{t("missing")}</p>
            <button onClick={() => onAdd("")} className="min-h-12 shrink-0 rounded-lg bg-[#0b5cad] px-5 text-lg font-semibold text-white hover:brightness-110">{t("missing.add")}</button>
          </div>
        )}
      </section>
    </div>
  );
}

/** A failed search is an invitation. */
export const Missing = ({ name, onAdd }: { name: string; onAdd: (name: string) => void }) => {
  const { t } = useText(), title = name.replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase());
  return (
  <button onClick={() => onAdd(title)} className="ph-no-capture mb-3 flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-[#0b5cad] px-5 py-2.5 text-left font-semibold text-white hover:brightness-110">
    <span className="min-w-0 truncate text-lg first-letter:uppercase">{t("search.add", { name: title })}</span>
    <span className="shrink-0">{t("search.build")}</span>
  </button>
  );
};
