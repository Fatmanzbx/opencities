"use client";
import { localeOf } from "@/lib/language";
import { useText } from "./text";

/** Seven buttons at most: the first page, the last, and the ones around the current. `null` is a gap. */
export function numbers(page: number, count: number): (number | null)[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i);
  const from = Math.max(1, Math.min(page - 1, count - 5)), to = Math.min(count - 2, Math.max(page + 1, 4));
  return [0, ...(from > 1 ? [null] : []), ...Array.from({ length: to - from + 1 }, (_, i) => from + i), ...(to < count - 2 ? [null] : []), count - 1];
}

export function Pages({ page, count, onPage }: { page: number; count: number; onPage: (page: number) => void }) {
  const { t, language } = useText(), number = new Intl.NumberFormat(localeOf(language));
  if (count < 2) return null;
  const box = "grid size-11 place-items-center rounded-lg border font-medium max-sm:size-10";
  const turn = (to: number, words: string, arrow: string) => <button disabled={to < 0 || to >= count} onClick={() => onPage(to)} aria-label={words} title={words} className={`${box} border-line enabled:hover:border-ink disabled:opacity-35`}><span aria-hidden className="inline-block rtl:-scale-x-100">{arrow}</span></button>;
  return (
    <nav className="mt-4 flex items-center justify-center gap-1.5">
      {turn(page - 1, t("pages.previous"), "←")}
      {numbers(page, count).map((n, i) => n === null ? <span key={`gap${i}`} aria-hidden className="text-muted">…</span>
        : <button key={n} aria-label={t("pages.page", { number: number.format(n + 1) })} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)} className={`${box} ${n === page ? "border-ink bg-ink text-page" : "border-line hover:border-ink"}`}>{number.format(n + 1)}</button>)}
      {turn(page + 1, t("pages.next"), "→")}
    </nav>
  );
}
