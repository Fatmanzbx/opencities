import en from "../i18n/en.json" with { type: "json" };

/** Every language, in its own name. To add one, add its file to `src/i18n` and a line here and in `FILES`. */
export const LANGUAGES = { en: "English", zh: "简体中文", es: "Español", fr: "Français", ja: "日本語", de: "Deutsch", pt: "Português (Brasil)", it: "Italiano", ko: "한국어", hi: "हिन्दी", pl: "Polski", ru: "Русский", he: "עברית", fi: "Suomi", ar: "العربية", id: "Bahasa Indonesia", tr: "Türkçe", vi: "Tiếng Việt", ne: "नेपाली" } as const;
export type Language = keyof typeof LANGUAGES;
/** Languages that read from right to left. */
const RTL: readonly Language[] = ["he", "ar"];
export const dirOf = (language: Language) => (RTL.includes(language) ? "rtl" : "ltr");
/** Meters and kilometers, where they aren't written m and km. */
const UNITS: Partial<Record<Language, [m: string, km: string]>> = { ru: ["м", "км"], he: ["מ׳", "ק״מ"], ar: ["م", "كم"], ne: ["मि", "किमी"] };
/** What to ask the browser for when writing numbers, dates and countries. Chrome knows no Nepali, so it borrows Hindi, with the digits both share. */
export const localeOf = (language: string) => (language === "ne" ? ["ne", "hi-u-nu-deva"] : [language]);
export const unitsOf = (language: Language) => UNITS[language] ?? ["m", "km"];
export type Key = keyof typeof en;
export type Words = Record<Key, string>;
type Counted<K> = K extends `${infer Base}_one` ? Base : never;
export type Values = Record<string, string | number>;
export const KEY = "opencities-language";

/** The first language we have among those someone reads, or English. */
export const choose = (reads: readonly (string | null | undefined)[]): Language => {
  for (const r of reads) { const l = (r ?? "").toLowerCase().split("-")[0]; if (l in LANGUAGES) return l as Language; }
  return "en";
};
/** The pages that open beside the map. */
export const MAPS = ["contribute", "use", "explore"] as const;
/** Pages with an address in every language. So do the home page and each place. */
export const PAGES = [...MAPS, "passport"] as const;
export const OTHERS = (Object.keys(LANGUAGES) as Language[]).filter((l) => l !== "en");
// Spain and France share their letters with Spanish and French, so /es/madrid is a place and /es/us/boston is Boston in Spanish.
const ADDRESS = `^(?:/(${OTHERS.join("|")}))?(/|/(?:${PAGES.join("|")})|/[a-z]{2}/[^/]+)?/?$`;
/** Splits an address such as /zh/us/boston into its language and the rest. Pages without an address in each language give nothing. */
export const readAddress = (path: string): { language: Language | null; rest: string } | null => {
  const m = path.match(ADDRESS);
  return m && { language: (m[1] as Language) ?? null, rest: m[2] ?? "/" };
};
/** The address of a page in a language. English has the short one. */
export const addressIn = (language: Language, rest: string) => (language === "en" ? rest : rest.startsWith("/?") ? `/${language}${rest.slice(1)}` : `/${language}${rest === "/" ? "" : rest}`);
/** What a page asks for first: the address, then what someone chose, then their browser. A page without its own address keeps the language of the last one. */
export const EARLY = `(function(){var d=document.documentElement,g=function(s,k){try{return self[s].getItem(k)}catch(e){return null}},m=location.pathname.match(new RegExp(${JSON.stringify(ADDRESS)})),r=[m?m[1]:g("sessionStorage","${KEY}"),g("localStorage","${KEY}")].concat(navigator.languages||[]),l="en";for(var i=0;i<r.length;i++){var c=(r[i]||"").toLowerCase().split("-")[0];if(${JSON.stringify(Object.keys(LANGUAGES))}.indexOf(c)>=0){l=c;break}}if(l!="en"){d.lang=l;d.dir=${JSON.stringify(RTL)}.indexOf(l)<0?"ltr":"rtl";d.setAttribute("data-wait","");setTimeout(function(){d.removeAttribute("data-wait")},2500)}})()`;

/** Puts values into the `{gaps}` of a sentence. */
export const fill = (text: string, values: Values = {}) => text.replace(/\{(\w+)\}/g, (all, k: string) => String(values[k] ?? all));
/** Nepali joins a word such as "in" to the name before it: इटहरीमा, but Boston मा. */
const joined = (text: string, values: Values) => text.replace(/\{(\w+)\} (?=(?:मा|को|का|लाई|ले)(?![\p{L}\p{M}]))/gu, (all, k: string) => (/[\u0900-\u0963]$/.test(String(values[k] ?? "")) ? `{${k}}` : all));
export const textIn = (words: Words, language: Language) => {
  // Nepali has its own digits, so every number is written in the ones of the language.
  const own = new Intl.NumberFormat(localeOf(language), { useGrouping: false }), said = (key: Key, values: Values) => (language === "ne" ? joined(words[key] ?? en[key], values) : words[key] ?? en[key]);
  const t = (key: Key, values: Values = {}) => fill(said(key, values), Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === "number" ? own.format(v) : v])));
  /** The same for a number of things, such as "1 bridge" or "2 bridges". Some languages have more forms, such as `bridges_few` in Polish. */
  const count = (key: Counted<Key>, n: number) => {
    const form = `${key}_${new Intl.PluralRules(localeOf(language)).select(n)}`;
    return t((form in words ? form : `${key}_other`) as Key, { count: new Intl.NumberFormat(localeOf(language)).format(n) });
  };
  return { t, count, language };
};
export type Text = ReturnType<typeof textIn>;
export const english = textIn(en, "en");
