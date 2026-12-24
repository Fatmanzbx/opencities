"use client";
import { useEffect, useRef, useState } from "react";
import { REPO } from "@/lib/brand";
import { type Language, LANGUAGES } from "@/lib/language";
import { setLanguage, useText } from "./text";

/** Changes the language of the site. The first visit follows the browser. */
export function LanguagePicker() {
  const { t, language } = useText(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  return (
    <div ref={box} className="relative shrink-0" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); close(); } }}>
      <button ref={button} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${t("language")}: ${LANGUAGES[language]}`} title={t("language")} className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-line bg-page px-3 font-medium text-ink hover:bg-surface max-sm:px-2">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 5.500h11M8.500 3v2.500M12 5.500c-1 4.200-4 7.500-8 9.500M5.500 8.500c1.300 2.800 3.700 5 6.500 6.200M12 21l4.500-10L21 21M13.600 17.500h5.800" /></svg>
        <span className="max-lg:hidden">{LANGUAGES[language]}</span>
      </button>
      {open && (
        <div role="group" aria-label={t("language")} className="absolute top-full right-0 z-50 mt-2 grid max-h-[calc(100dvh-5.5rem)] min-w-52 overflow-y-auto overscroll-contain rounded-lg border border-line bg-page p-1.5 text-ink shadow-2xl">
          {(Object.keys(LANGUAGES) as Language[]).map((l) => (
            <button key={l} lang={l} onClick={() => { setLanguage(l); close(); }} aria-pressed={l === language} className={`min-h-11 rounded-md px-3 text-left font-medium ${l === language ? "bg-ink text-page" : "hover:bg-surface"}`}>{LANGUAGES[l]}</button>
          ))}
          <a href={`${REPO}/tree/main/site/src/i18n`} target="_blank" rel="noopener noreferrer" className="mt-1.5 border-t border-line px-3 pt-3 pb-1.5 text-base text-muted hover:underline">{t("language.fix")}</a>
        </div>
      )}
    </div>
  );
}
