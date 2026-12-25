"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { type Listed, plain, search } from "@/lib/brand";
import { addressIn } from "@/lib/language";
import { LanguagePicker } from "./language";
import { Back, useText, useWhere } from "./text";
import { PlaceCard } from "./card";
import { claimed, Claims, taken, useClaims } from "./claims";
import { Globe } from "./globe";
import { Pages } from "./pages";
import { NearButton, type OnNear } from "./near";
import { Handle, type Height, heights } from "./sheet";

const KINDS = ["all", "city", "park"] as const;
/** Four full rows of two. */
const PAGE = 8;
/** A little taller than on the map, so a whole row of places shows under the search. */
const MIDDLE: [number, number] = [26, 0.6], HEIGHTS = heights(MIDDLE);
const PassportIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f3c56b" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4.500" y="2.500" width="15" height="19" rx="2.200" /><circle cx="12" cy="10" r="4" /><path d="M8 10h8M12 6c-2 2.400-2 5.600 0 8M12 6c2 2.400 2 5.600 0 8M9 18h6" /></svg>;

/** Every place, on a globe and as pictures. On a phone the pictures are in a panel that pulls up over the globe. */
export function Explore({ places, current, onPick, onNear, onAdd, onClose }: { places: Listed[]; current: Listed; onPick: (p: Listed) => void; onNear: OnNear; onAdd: (name: string) => void; onClose: () => void }) {
  const { t, count, language } = useText(), { country: named } = useWhere();
  const [query, setQuery] = useState(""), [kind, setKind] = useState<(typeof KINDS)[number]>("all"), [country, setCountry] = useState(""), [hover, setHover] = useState<string | null>(null), [dive, setDive] = useState<Listed | null>(null), [lost, setLost] = useState(false), [height, setHeight] = useState<Height>("open");
  const typed = useDeferredValue(query), box = useRef<HTMLDivElement>(null), claims = useClaims(places);
  const countries = useMemo(() => [...new Map(places.map((p) => [p.country, named(p)]))].sort((a, b) => a[1].localeCompare(b[1], language)), [places, named, language]);
  const shown = useMemo(() => search(places, typed).filter((p) => (kind === "all" || p.kind === kind) && (!country || p.country === country)), [places, typed, kind, country]);
  // A new search or filter starts at its first page.
  const looked = `${typed}|${kind}|${country}`, [turned, setTurned] = useState({ looked, page: 0 }), page = turned.looked === looked ? turned.page : 0, list = useRef<HTMLDivElement>(null);
  const turn = (to: number) => { setTurned({ looked, page: to }); list.current?.scrollTo(0, 0); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    if (matchMedia("(pointer: fine)").matches) box.current?.querySelector("input")?.focus();
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  const missing = Boolean(typed.trim()) && !taken(claims, typed) && !shown.some((p) => [p.name, p.english ?? ""].some((n) => plain(n) === plain(typed)));
  const pick = (p: Listed) => { if (p.id === current.id) return onClose(); setHeight("closed"); /* so a phone shows the dive */ setDive(p); };
  const hidden = height === "closed" ? "max-lg:invisible" : "";
  const back = <><Back /> {t("back", { place: current.name })}</>, title = count("explore.title", places.length);
  const add = <><p className="text-lg leading-tight font-semibold">{t("missing")}</p><button onClick={() => onAdd("")} className="min-h-12 shrink-0 rounded-lg bg-[#0b5cad] px-5 text-lg font-semibold text-white hover:brightness-110">{t("missing.add")}</button></>;

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={t("explore.label")} style={{ "--panel": HEIGHTS[height], "--under": HEIGHTS[height === "tall" ? "open" : height] } as React.CSSProperties} className="fixed inset-0 z-50 flex bg-black lg:flex-row-reverse rtl:lg:flex-row lg:bg-page">
      <div className="bg-[radial-gradient(circle_at_50%_45%,#101418,#000_70%)] max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:h-[calc(100%-var(--under))] max-lg:transition-[height] max-lg:duration-250 motion-reduce:transition-none lg:relative lg:flex-1">
        <Globe places={places} shown={shown} start={current.center} hover={hover} onHover={setHover} onPick={pick} dive={dive} onArrive={() => dive && onPick(dive)} />
        <div className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-500 ${dive ? "opacity-70 delay-500" : "opacity-0"}`} />
      </div>
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start gap-2 *:pointer-events-auto lg:hidden">
        <button onClick={onClose} className="min-h-11 min-w-0 truncate glass rounded-lg px-4 font-medium">{back}</button>
        <Link href={addressIn(language, "/passport")} aria-label={t("passport")} title={t("passport")} className="ms-auto grid size-11 shrink-0 place-items-center rounded-lg bg-[#1d6b4c] hover:brightness-110"><PassportIcon /></Link>
        <LanguagePicker />
      </div>
      <section className="flex min-h-0 flex-col bg-page max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-10 max-lg:h-(--panel) max-lg:rounded-t-2xl max-lg:transition-[height] max-lg:duration-250 motion-reduce:transition-none lg:w-[560px]">
        <Handle title={title} height={height} onHeight={setHeight} middle={MIDDLE} />
        <div className={`grid gap-2.5 border-b border-line px-4 pt-1 pb-3 lg:gap-3 lg:p-5 landscape:max-lg:grid-cols-2 ${hidden}`}>
          <div className="flex items-center justify-between gap-3 max-lg:hidden"><button onClick={onClose} className="-ms-2 min-h-11 rounded-lg px-2 text-start font-medium text-link">{back}</button><LanguagePicker /></div>
          <div className="flex items-end justify-between gap-3 max-lg:hidden">
            <h2 className="text-[2.75rem] leading-none">{title}</h2>
            <Link href={addressIn(language, "/passport")} className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[#1d6b4c] px-4 font-semibold text-white hover:brightness-110"><PassportIcon />{t("passport")}</Link>
          </div>
          <div className="flex gap-2">
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setHeight("tall"); }} onClick={() => setHeight("tall")} placeholder={t("search.hint")} aria-label={t("search")} className="min-h-12 w-full min-w-0 rounded-lg border border-line bg-surface px-4 placeholder:text-muted" />
          <NearButton short="phone" places={places} onFound={(p, spot) => { setLost(!p); onNear(p, spot); if (p) pick(p); }} />
          </div>
          {lost && <p role="alert" className="text-base landscape:max-lg:col-span-2">{t("near.failed")}</p>}
          <div className="flex items-center gap-2 max-lg:gap-1.5 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 max-lg:[scrollbar-width:none] lg:flex-wrap">
            {KINDS.map((id) => <button key={id} aria-pressed={kind === id} onClick={() => setKind(id)} className={`min-h-10 shrink-0 rounded-lg border px-3 font-medium max-lg:px-2.5 ${kind === id ? "border-ink bg-ink text-page" : "border-line hover:border-ink"}`}>{t(`kind.${id}`)}</button>)}
            {countries.length > 1 && (
              <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label={t("country")} className="min-h-10 w-40 rounded-lg border border-line bg-page px-3 font-medium max-lg:min-w-32 max-lg:flex-1 max-lg:px-2">
                <option value="">{t("country.all")}</option>
                {countries.map((c) => <option key={c[0]} value={c[0]}>{c[1]}</option>)}
              </select>
            )}
          </div>
        </div>
        <div ref={list} onScroll={(e) => { if (height === "open" && e.currentTarget.scrollTop > 8) setHeight("tall"); }} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 [scrollbar-width:thin] sm:p-5 ${hidden}`}>
          {page === 0 && kind === "all" && !country && <div className="mb-4 empty:hidden"><Claims claims={typed.trim() ? claimed(claims, typed) : claims} /></div>}
          {missing && <Missing name={typed.trim()} onAdd={onAdd} />}
          <p className={shown.length === places.length || !shown.length ? "sr-only" : "label mb-3 text-muted"} role="status">{count("places", shown.length)}</p>
          <div className="grid grid-cols-2 gap-3 sm:max-lg:grid-cols-3">{shown.slice(page * PAGE, (page + 1) * PAGE).map((p) => <PlaceCard key={p.id} place={p} current={p.id === current.id} lit={p.id === hover} onPick={pick} onHover={setHover} />)}</div>
          <Pages page={page} count={Math.ceil(shown.length / PAGE)} onPage={turn} />
          {!missing && <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4 lg:hidden">{add}</div>}
        </div>
        {/* A search with no match offers the same thing at the top, with the name filled in. */}
        {!missing && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line p-4 max-lg:hidden sm:px-5">{add}</div>
        )}
      </section>
    </div>
  );
}

/** A failed search is an invitation. */
export const Missing = ({ name, onAdd }: { name: string; onAdd: (name: string) => void }) => {
  const { t } = useText(), title = name.replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase());
  return (
  <button onClick={() => onAdd(title)} className="ph-no-capture mb-3 flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-[#0b5cad] px-5 py-2.5 text-start font-semibold text-white hover:brightness-110">
    <span className="min-w-0 truncate text-lg first-letter:uppercase">{t("search.add", { name: title })}</span>
    <span className="shrink-0">{t("search.build")}</span>
  </button>
  );
};
