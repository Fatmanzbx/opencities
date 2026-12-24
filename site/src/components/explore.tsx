"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { type Listed, plain, search } from "@/lib/brand";
import { PlaceCard } from "./card";
import { Globe } from "./globe";

const KINDS = [["all", "All"], ["city", "Cities"], ["park", "Parks"], ["draft", "Needs help"]] as const;

/** Every place, on a globe and as pictures. */
export function Explore({ places, current, onPick, onAdd, onClose }: { places: Listed[]; current: Listed; onPick: (p: Listed) => void; onAdd: (name: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState(""), [kind, setKind] = useState<(typeof KINDS)[number][0]>("all"), [country, setCountry] = useState(""), [hover, setHover] = useState<string | null>(null), [dive, setDive] = useState<Listed | null>(null);
  const typed = useDeferredValue(query), box = useRef<HTMLDivElement>(null);
  const countries = useMemo(() => [...new Set(places.map((p) => p.country))].sort(), [places]);
  const shown = useMemo(() => search(places, typed).filter((p) => (kind === "all" || (kind === "draft" ? p.status === "draft" : p.kind === kind)) && (!country || p.country === country)), [places, typed, kind, country]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    if (matchMedia("(pointer: fine)").matches) box.current?.querySelector("input")?.focus();
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  const missing = Boolean(typed.trim()) && !shown.some((p) => plain(p.name) === plain(typed));
  const pick = (p: Listed) => (p.id === current.id ? onClose() : setDive(p));

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Explore every place" className="fixed inset-0 z-50 flex flex-col bg-page lg:flex-row-reverse">
      <div className="relative h-[40dvh] shrink-0 bg-[radial-gradient(circle_at_50%_45%,#101418,#000_70%)] lg:h-auto lg:flex-1">
        <Globe places={places} shown={shown} start={current.center} hover={hover} onHover={setHover} onPick={pick} dive={dive} onArrive={() => dive && onPick(dive)} />
        <button onClick={onClose} className="absolute top-3 left-3 z-10 min-h-11 glass rounded-lg px-4 font-medium lg:hidden">← Back to {current.name}</button>
        <div className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-500 ${dive ? "opacity-70 delay-500" : "opacity-0"}`} />
      </div>
      <section className="flex min-h-0 flex-1 flex-col lg:w-[560px] lg:flex-none">
        <div className="grid gap-3 border-b border-line p-4 sm:p-5">
          <button onClick={onClose} className="-my-1 -ml-2 min-h-11 justify-self-start rounded-lg px-2 font-medium text-link max-lg:hidden">← Back to {current.name}</button>
          <h2 className="text-[2.75rem] leading-none max-lg:hidden">Explore {places.length} places</h2>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Is your city here?" aria-label="Search places" className="min-h-12 w-full rounded-lg border border-line bg-surface px-4 placeholder:text-muted" />
          <div className="flex flex-wrap items-center gap-2">
            {KINDS.map(([id, name]) => <button key={id} aria-pressed={kind === id} onClick={() => setKind(id)} className={`min-h-10 rounded-lg border px-3 font-medium ${kind === id ? "border-ink bg-ink text-page" : "border-line hover:border-ink"}`}>{name}</button>)}
            {countries.length > 1 && (
              <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country" className="min-h-10 w-40 rounded-lg border border-line bg-page px-3 font-medium">
                <option value="">Every country</option>
                {countries.map((c) => <option key={c}>{c}</option>)}
              </select>
            )}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 [scrollbar-width:thin] sm:p-5">
          {missing && <Missing name={typed.trim()} onAdd={onAdd} />}
          <p className={shown.length === places.length || !shown.length ? "sr-only" : "label mb-3 text-muted"} role="status">{shown.length} {shown.length === 1 ? "place" : "places"}</p>
          <div className="grid grid-cols-2 gap-3">{shown.map((p) => <PlaceCard key={p.id} place={p} current={p.id === current.id} lit={p.id === hover} onPick={pick} onHover={setHover} />)}</div>
        </div>
        {/* A search with no match offers the same thing at the top, with the name filled in. */}
        {!missing && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line p-4 sm:px-5">
            <p className="text-lg leading-tight font-semibold">Is your city missing?</p>
            <button onClick={() => onAdd("")} className="min-h-12 shrink-0 rounded-lg bg-[#0b5cad] px-5 text-lg font-semibold text-white hover:brightness-110">Add your city</button>
          </div>
        )}
      </section>
    </div>
  );
}

/** A failed search is an invitation. */
export const Missing = ({ name, onAdd }: { name: string; onAdd: (name: string) => void }) => (
  <button onClick={() => onAdd(name.replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase()))} className="mb-3 flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-[#0b5cad] px-5 py-2.5 text-left font-semibold text-white hover:brightness-110">
    <span className="min-w-0 truncate text-lg first-letter:uppercase">Add {name.replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase())} to the map</span>
    <span className="shrink-0">Build it</span>
  </button>
);
