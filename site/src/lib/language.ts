import en from "../i18n/en.json" with { type: "json" };

/** Every language, in its own name. To add one, add its file to `src/i18n` and a line here and in `FILES`. */
export const LANGUAGES = { en: "English", zh: "简体中文", es: "Español", fr: "Français", ja: "日本語" } as const;
export type Language = keyof typeof LANGUAGES;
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
/** Runs before the page is painted. It hides the English for a moment when another language is on its way, and never for long. */
export const EARLY = `(function(){var d=document.documentElement,s=null;try{s=localStorage.getItem("${KEY}")}catch(e){}var r=[s].concat(navigator.languages||[]),l="en";for(var i=0;i<r.length;i++){var c=(r[i]||"").toLowerCase().split("-")[0];if(${JSON.stringify(Object.keys(LANGUAGES))}.indexOf(c)>=0){l=c;break}}if(l!="en"){d.lang=l;d.setAttribute("data-wait","");setTimeout(function(){d.removeAttribute("data-wait")},2500)}})()`;

/** Puts values into the `{gaps}` of a sentence. */
export const fill = (text: string, values: Values = {}) => text.replace(/\{(\w+)\}/g, (all, k: string) => String(values[k] ?? all));
export const textIn = (words: Words, language: Language) => {
  const t = (key: Key, values?: Values) => fill(words[key] ?? en[key], values);
  /** The same for a number of things, such as "1 bridge" or "2 bridges". */
  const count = (key: Counted<Key>, n: number) => t(`${key}_${new Intl.PluralRules(language).select(n) === "one" ? "one" : "other"}` as Key, { count: new Intl.NumberFormat(language).format(n) });
  return { t, count, language };
};
export type Text = ReturnType<typeof textIn>;
export const english = textIn(en, "en");
