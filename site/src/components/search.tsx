"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useText } from "./text";
import type { Facts, Sight } from "opencities/engine";
import { type Listed, plain, search, where } from "@/lib/brand";
import { claimed, taken, useClaims } from "./claims";

type Row = { key: string; name: string; note: string; go: () => void; build?: boolean };
type Props = { places: Listed[]; place: Listed; /** Named buildings of the city on screen. */ buildings: () => Record<string, Facts>; /** Peaks and waterfalls of the park on screen. */ sights: () => Record<string, Sight>; onPlace: (p: Listed) => void; onBuilding: (id: string) => void; onAdd: (name: string) => void; className?: string };

export function Search({ places, place, buildings, sights, onPlace, onBuilding, onAdd, className = "" }: Props) {
  const { t, language } = useText();
  const [query, setQuery] = useState(""), [open, setOpen] = useState(false), [at, setAt] = useState(0), input = useRef<HTMLInputElement>(null), list = useId(), claims = useClaims(places, open);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && input.current?.offsetParent) { e.preventDefault(); input.current.focus(); input.current.select(); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const rows = useMemo<Row[]>(() => {
    const q = plain(query);
    if (!q) return [];
    const found = search(places, q), title = query.trim().replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase());
    const near = Object.entries(buildings()).filter(([, f]) => f.name && ` ${plain(f.name)}`.includes(` ${q}`)).sort(([, a], [, b]) => Number(plain(b.name!).startsWith(q)) - Number(plain(a.name!).startsWith(q)) || (b.height ?? 0) - (a.height ?? 0));
    // By its own name, or by what the visitor's language calls it.
    const wild = Object.entries(sights()).filter(([, s]) => [s.name, s.names?.[language]].some((n) => n && ` ${plain(n)}`.includes(` ${q}`)));
    return [
      ...found.slice(0, 5).map((p) => ({ key: p.id, name: p.name, note: p.kind === "park" ? (where(p) ? t("search.park", { where: where(p) }) : t("search.park.only")) : where(p), go: () => onPlace(p) })),
      ...wild.slice(0, 4).map(([id, s]) => ({ key: id, name: s.name, note: t(`sight.${s.kind}`), go: () => onBuilding(id) })),
      ...near.slice(0, 4).map(([id, f]) => ({ key: id, name: f.name!, note: t("search.building", { place: place.name }), go: () => onBuilding(id) })),
      ...claimed(claims, q).slice(0, 3).map((c) => ({ key: c.url + c.name, name: c.name.split(",")[0], note: t("claims.by", { user: c.user }), go: () => { window.open(c.url, "_blank", "noopener"); } })),
      ...(taken(claims, q) || found.some((p) => [p.name, p.english ?? ""].some((n) => plain(n) === q) || plain(`${p.name} ${p.region}`) === q) || near.some(([, f]) => plain(f.name!) === q) || wild.some(([, s]) => plain(s.name) === q) || q.length < 3 ? [] : [{ key: "build", name: t("search.add", { name: title }), note: t("search.build"), go: () => onAdd(title), build: true }]),
    ];
  }, [t, language, query, places, place, buildings, sights, claims, onPlace, onBuilding, onAdd]);
  const choose = (r?: Row) => { if (!r) return; setQuery(""); setOpen(false); input.current?.blur(); r.go(); };
  const show = open && rows.length > 0;

  return (
    <div className={`ph-no-capture relative ${className}`} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <svg className="pointer-events-none absolute top-1/2 start-3.5 -translate-y-1/2 text-muted" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
      <input
        ref={input} type="text" role="combobox" aria-expanded={show} aria-controls={list} aria-activedescendant={show ? `${list}-${at}` : undefined} aria-label={t("search.all")} autoComplete="off" spellCheck={false}
        value={query} placeholder={t("search.hint")} onFocus={() => setOpen(true)}
        onChange={(e) => { setQuery(e.target.value); setAt(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((n) => (n + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % Math.max(1, rows.length)); }
          else if (e.key === "Enter") choose(rows[at]);
          else if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
        }}
        className="min-h-11 w-full rounded-lg border border-line bg-surface ps-11 pe-14 text-[17px] placeholder:text-muted focus:bg-page"
      />
      <kbd className="label pointer-events-none absolute top-1/2 end-3 -translate-y-1/2 text-muted max-md:hidden">⌘K</kbd>
      {show && (
        <ul id={list} role="listbox" className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-lg border border-line bg-page p-1.5 shadow-2xl">
          {rows.map((r, i) => (
            <li key={r.key} id={`${list}-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); choose(r); }} onPointerMove={() => setAt(i)}
              className={`flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-1.5 ${r.build ? "bg-ink text-page" : i === at ? "bg-surface" : ""}`}>
              <span className="min-w-0 truncate font-semibold">{r.name}</span>
              <span className={`shrink-0 ${r.build ? "font-semibold" : "label max-w-[65%] truncate text-muted"}`}>{r.note}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
