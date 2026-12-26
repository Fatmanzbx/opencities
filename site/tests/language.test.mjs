import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { addressIn, choose, dirOf, EARLY, english, LANGUAGES, readAddress, textIn } from "../src/lib/language.ts";

const read = (l) => JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), "utf8"));
const en = read("en"), marks = (s) => (s.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort();

test("every language has its own file", () => {
  assert.deepEqual(readdirSync(new URL("../src/i18n", import.meta.url)).sort(), Object.keys(LANGUAGES).map((l) => `${l}.json`).sort());
});
test("every language has its own picture for shared links", () => {
  for (const l of Object.keys(LANGUAGES)) if (l !== "en") assert.ok(existsSync(new URL(`../public/share/${l}.jpg`, import.meta.url)), `Run node site/scripts/share.mjs ${l}`);
});
for (const l of Object.keys(LANGUAGES)) test(`${l} says everything English does, with the same gaps and links`, () => {
  const words = read(l);
  // Some languages count in more ways than one and many, such as "2 mosty" and "5 mostów" in Polish.
  const more = new Intl.PluralRules(l).resolvedOptions().pluralCategories.filter((c) => ["pl", "ru", "he", "ar"].includes(l) && !["one", "other"].includes(c));
  assert.deepEqual(Object.keys(words).sort(), [...Object.keys(en), ...Object.keys(en).filter((k) => k.endsWith("_one")).flatMap((k) => more.map((c) => k.replace(/one$/, c)))].sort());
  for (const k in words) {
    assert.ok(words[k].trim(), k);
    // "One place" and "two places" can be words, without the number.
    if (/_(zero|one|two)$/.test(k) && ["he", "ar"].includes(l)) continue;
    assert.deepEqual(marks(words[k]), marks(en[k] ?? en[k.replace(/_\w+$/, "_other")]), k);
  }
});
test("every language has 100 different names for avatars", () => {
  for (const l of Object.keys(LANGUAGES)) assert.equal(new Set(read(l)["walk.names"].split("|").map((x) => x.trim()).filter((x) => x && x.length <= 24)).size, 100, l);
});
test("the first visit follows the browser, and falls back to English", () => {
  assert.equal(choose([null, "fr-CA", "en"]), "fr");
  assert.equal(choose([null, "nl-NL", "ja"]), "ja");
  assert.equal(choose([null, "nl", "sv"]), "en");
  assert.equal(choose(["pt-BR"]), "pt");
  assert.equal(choose(["es", "zh-CN"]), "es");
  assert.equal(choose([]), "en");
});
const early = (d, pathname, languages, saved = {}, last = {}) => new Function("document", "location", "self", "navigator", "setTimeout", EARLY)({ documentElement: d }, { pathname }, { localStorage: { getItem: (k) => saved[k] ?? null }, sessionStorage: { getItem: (k) => last[k] ?? null } }, { languages }, () => {});
test("the early script agrees with it", () => {
  for (const reads of [["fr-CA", "en"], ["zh-Hans-CN"], ["pl", "ja-JP"], ["pl"], ["pt-BR"], ["ko-KR"], ["hi-IN"], ["he-IL"], ["nl"], ["en-US", "es"]]) {
    const d = { lang: "en", setAttribute() {}, removeAttribute() {} };
    early(d, "/", reads);
    assert.equal(d.lang, choose(reads));
    assert.equal(d.dir ?? "ltr", dirOf(choose(reads)));
  }
});
test("counting and filling gaps", () => {
  assert.equal(english.count("bridges", 1), "1 bridge");
  assert.equal(english.count("bridges", 3), "3 bridges");
  assert.equal(textIn(read("zh"), "zh").count("places", 1), "1 个地点");
  const says = (l, ...n) => n.map((x) => textIn(read(l), l).count("bridges", x));
  assert.deepEqual(says("pl", 1, 3, 5, 22), ["1 most", "3 mosty", "5 mostów", "22 mosty"]);
  assert.deepEqual(says("ru", 1, 3, 5, 21), ["1 мост", "3 моста", "5 мостов", "21 мост"]);
  assert.deepEqual(says("he", 1, 2, 5), ["גשר אחד", "שני גשרים", "5 גשרים"]);
  assert.deepEqual(says("ar", 1, 2, 5, 11).map((s) => s.replace(/^\S*\d\S* |^[٠-٩]+ /, "")), ["جسر واحد", "جسران", "جسور", "جسرًا"]);
  assert.deepEqual(says("fi", 1, 5), ["1 silta", "5 siltaa"]);
  assert.deepEqual(says("ne", 1, 1300), ["१ पुल", "१,३०० पुल"]);
  assert.equal(textIn(read("ne"), "ne").t("tour.short", { seen: 3, all: 5 }), "भ्रमण ३/५");
  const ne = textIn(read("ne"), "ne");
  assert.equal(ne.t("walk.in", { place: "इटहरी" }), "इटहरीमा घुम्नुहोस्");
  assert.equal(ne.t("walk.in", { place: "Boston" }), "Boston मा घुम्नुहोस्");
  assert.equal(ne.t("tour.toured", { place: "पेरिस" }), "मैले पेरिस माथि उडान भरेँ");
  assert.equal(english.t("tour.short", { seen: 3, all: 5 }), "Tour 3/5");
  assert.equal(english.t("back", { place: "Boston" }), "Back to Boston");
});
test("the address decides the language first", () => {
  const says = (...a) => { const d = { lang: "en", setAttribute() {}, removeAttribute() {} }; early(d, ...a); return d.lang; }, k = "opencities-language";
  assert.equal(says("/zh", ["en-US"], { [k]: "fr" }), "zh");
  assert.equal(says("/boston/zh", ["en-US"]), "zh");
  assert.equal(says("/", ["en-US"], {}, { [k]: "zh" }), "en");
  assert.equal(says("/about", ["en-US"], {}, { [k]: "zh" }), "zh");
  assert.equal(says("/madrid", ["en-US"], {}, { [k]: "zh" }), "en");
});
test("addresses keep their page in every language", () => {
  for (const [path, language, rest] of [["/", null, "/"], ["/zh", "zh", "/"], ["/zh/", "zh", "/"], ["/fr/use", "fr", "/use"], ["/new-york/ja", "ja", "/new-york"], ["/madrid", null, "/madrid"], ["/madrid/es", "es", "/madrid"], ["/ar", "ar", "/"]]) assert.deepEqual(readAddress(path), { language, rest }, path);
  for (const path of ["/about", "/contributors", "/contributors/someone/boston", "/tours/tokyo", "/fr/paris"]) assert.equal(readAddress(path), null, path);
  assert.equal(addressIn("zh", "/"), "/zh");
  assert.equal(addressIn("zh", "/use?place=boston"), "/zh/use?place=boston");
  assert.equal(addressIn("en", "/boston"), "/boston");
  assert.equal(addressIn("fr", "/paris?building=w1"), "/paris/fr?building=w1");
});
