"use client";
import { useEffect, useId, useMemo, useState } from "react";
import { type Listed, plain, search } from "@/lib/brand";
import type { Claim } from "@/lib/claims";
import { useText } from "./text";

let asked: Promise<Claim[]> | null = null;
const ask = () => (asked ??= fetch("/api/claims").then((r) => (r.ok ? r.json() : [])).catch(() => []));
/** The places being built now that aren't on the map yet. Asked for once, when `wanted`. */
export function useClaims(places: Listed[], wanted = true): Claim[] {
  const [claims, setClaims] = useState<Claim[]>([]);
  useEffect(() => {
    if (!wanted) return;
    let here = true;
    ask().then((a) => { if (here) setClaims(a); });
    return () => { here = false; };
  }, [wanted]);
  return useMemo(() => claims.filter((c) => !search(places, c.name).length), [claims, places]);
}
/** The claims that match what was typed. */
export const claimed = (claims: Claim[], typed: string) => { const q = plain(typed); return q.length < 3 ? [] : claims.filter((c) => ` ${plain(`${c.name} ${c.full}`)}`.includes(` ${q}`)); };
/** Whether someone typed the whole name of a claimed place, with or without its country. */
export const taken = (claims: Claim[], typed: string) => claims.some((c) => [c.name, c.full, c.name.split(",")[0]].some((n) => plain(n) === plain(typed)));

/** Closed at first, so a long list doesn't push the places on the map down. */
export function Claims({ claims }: { claims: Claim[] }) {
  const { t } = useText(), [open, setOpen] = useState(false), list = useId();
  if (!claims.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-2">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={list} className="flex min-h-11 w-full items-center justify-between gap-3 text-start">
        <span className="font-semibold">{t("claims.title")}</span><span className="shrink-0 font-medium text-link underline">{t(open ? "panel.collapse" : "panel.expand")}</span>
      </button>
      <ul id={list} hidden={!open} className="max-h-44 overflow-y-auto [scrollbar-width:thin]">
        {claims.map((c) => (
          <li key={c.url + c.name}>
            <a href={c.url} target="_blank" rel="noreferrer" aria-label={`${c.name}. ${t("claims.by", { user: c.user })}`} className="flex min-h-11 items-center justify-between gap-3 text-base">
              <span className="min-w-0 truncate" dir="auto">{c.name}</span><span className="max-w-[50%] shrink-0 truncate text-link underline">{c.user}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
