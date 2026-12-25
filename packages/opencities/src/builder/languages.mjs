/** Languages the site speaks besides English. The site has a file for each in `site/src/i18n`. */
export const LANGUAGES = ["zh", "es", "fr", "ja", "de", "pt", "it", "ko", "hi", "pl", "ru", "he", "fi", "ar", "id", "tr", "vi", "ne"];

const HAN = /\p{Script=Han}/u, OWN = { zh: HAN, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/u, ko: /[\p{Script=Hangul}\p{Script=Han}]/u, hi: /\p{Script=Devanagari}/u, ne: /\p{Script=Devanagari}/u, ru: /\p{Script=Cyrillic}/u, he: /\p{Script=Hebrew}/u, ar: /[\p{Script=Arabic}ـ]/u };
/** Whether people who read this language can read a name. Latin letters always pass. A name in another alphabet doesn't, so the site shows the English one. */
export const reads = (name, language) => [...(name ?? "").matchAll(/\p{L}/gu)].every(([c]) => /\p{Script=Latin}/u.test(c) || c === "ʻ" || c === "ʼ" || Boolean(OWN[language]?.test(c)));
