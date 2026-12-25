"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { type Listed, placeIn, where } from "@/lib/brand";
import { addressIn, choose, dirOf, english, fill, KEY, localeOf, readAddress, type Key, type Language, type Text, textIn, type Values, type Words } from "@/lib/language";

const FILES: Record<Exclude<Language, "en">, () => Promise<{ default: Words }>> = {
  zh: () => import("@/i18n/zh.json"), es: () => import("@/i18n/es.json"), fr: () => import("@/i18n/fr.json"), ja: () => import("@/i18n/ja.json"),
  de: () => import("@/i18n/de.json"), pt: () => import("@/i18n/pt.json"), it: () => import("@/i18n/it.json"), ko: () => import("@/i18n/ko.json"), hi: () => import("@/i18n/hi.json"),
  pl: () => import("@/i18n/pl.json"), ru: () => import("@/i18n/ru.json"), he: () => import("@/i18n/he.json"),
  fi: () => import("@/i18n/fi.json"), ar: () => import("@/i18n/ar.json"), id: () => import("@/i18n/id.json"), tr: () => import("@/i18n/tr.json"), vi: () => import("@/i18n/vi.json"), ne: () => import("@/i18n/ne.json"),
};
let now: Text = english, asked: Language = "en";
const listeners = new Set<() => void>();
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

async function load(language: Language) {
  asked = language;
  let next = english;
  // Without its file, the page stays in English.
  if (language !== "en") try { next = textIn((await FILES[language]()).default, language); } catch { /* offline */ }
  if (asked !== language) return;
  now = next;
  document.documentElement.lang = next.language;
  document.documentElement.dir = dirOf(next.language);
  listeners.forEach((f) => f());
}
export function setLanguage(language: Language) {
  try { localStorage.setItem(KEY, language); sessionStorage.setItem(KEY, language); } catch { /* storage is blocked */ }
  void load(language);
  // The address follows, so it can be shared as it is. The map stays where it was.
  const at = readAddress(location.pathname);
  if (at) history.replaceState(null, "", addressIn(language, at.rest) + location.search);
}
export const useText = () => useSyncExternalStore(listen, () => now, () => english);

/** Loads the visitor's language, then shows the page. */
export function LanguageLoader() {
  useEffect(() => {
    const show = () => requestAnimationFrame(() => document.documentElement.removeAttribute("data-wait"));
    const at = readAddress(location.pathname);
    let saved: string | null = null, last: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
      if (at?.language) sessionStorage.setItem(KEY, at.language); else if (at) sessionStorage.removeItem(KEY); else last = sessionStorage.getItem(KEY);
    } catch { /* storage is blocked */ }
    if (now === english) void load(choose([at?.language ?? last, saved, ...navigator.languages])).then(show); else show();
  }, []);
  return null;
}

/** An arrow back, which points the other way where people read from right to left. */
export const Back = () => <span aria-hidden className="inline-block rtl:-scale-x-100">←</span>;

const a = "font-medium text-link underline";
/** A sentence with links in it. `<a>words</a>` in the language file leads to `links.a`. */
export function T({ k, values, links = {}, className = a }: { k: Key; values?: Values; links?: Record<string, string>; className?: string }) {
  const { t } = useText();
  return t(k).split(/(<\w+>.*?<\/\w+>)/).map((part, i) => {
    const [, name, words] = part.match(/^<(\w+)>(.*)<\/\w+>$/) ?? [], says = fill(words ?? part, values);
    if (!name || !links[name]) return <Fragment key={i}>{says}</Fragment>;
    return links[name].startsWith("/") ? <Link key={i} className={className} href={links[name]}>{says}</Link> : <a key={i} className={className} href={links[name]} target="_blank" rel="noopener noreferrer">{says}</a>;
  });
}

/** Every place, named in the visitor's language where we know it. */
export function usePlaces(places: Listed[]) { const { language } = useText(); return useMemo(() => places.map((p) => placeIn(p, language)), [places, language]); }

/** Names a place's country in the visitor's language. */
export function useWhere() {
  const { language } = useText();
  const names = useMemo(() => (language === "en" ? null : new Intl.DisplayNames(localeOf(language), { type: "region" })), [language]);
  const country = useCallback((p: Listed) => {
    try {
      const code = p.id.split("/")[0].toUpperCase();
      // Browsers call this region just "Hong Kong", which would repeat the city's name.
      return names?.of(code === "HK" ? "CN" : code) ?? p.country;
    } catch { return p.country; }
  }, [names]);
  return { country, where: useCallback((p: Listed) => (where(p) === p.country ? country(p) : where(p)), [country]) };
}
