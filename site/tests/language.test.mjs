import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { addressIn, choose, EARLY, english, LANGUAGES, readAddress, textIn } from "../src/lib/language.ts";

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
  assert.deepEqual(Object.keys(words), Object.keys(en));
  for (const k in en) { assert.ok(words[k].trim(), k); assert.deepEqual(marks(words[k]), marks(en[k]), k); }
});
test("the first visit follows the browser, and falls back to English", () => {
  assert.equal(choose([null, "fr-CA", "en"]), "fr");
  assert.equal(choose([null, "pl-PL", "ja"]), "ja");
  assert.equal(choose([null, "pl", "sv"]), "en");
  assert.equal(choose(["pt-BR"]), "pt");
  assert.equal(choose(["es", "zh-CN"]), "es");
  assert.equal(choose([]), "en");
});
const early = (d, pathname, languages, saved = {}, last = {}) => new Function("document", "location", "self", "navigator", "setTimeout", EARLY)({ documentElement: d }, { pathname }, { localStorage: { getItem: (k) => saved[k] ?? null }, sessionStorage: { getItem: (k) => last[k] ?? null } }, { languages }, () => {});
test("the early script agrees with it", () => {
  for (const reads of [["fr-CA", "en"], ["zh-Hans-CN"], ["pl", "ja-JP"], ["pl"], ["pt-BR"], ["ko-KR"], ["hi-IN"], ["en-US", "es"]]) {
    const d = { lang: "en", setAttribute() {}, removeAttribute() {} };
    early(d, "/", reads);
    assert.equal(d.lang, choose(reads));
  }
});
test("counting and filling gaps", () => {
  assert.equal(english.count("bridges", 1), "1 bridge");
  assert.equal(english.count("bridges", 3), "3 bridges");
  assert.equal(textIn(read("zh"), "zh").count("places", 1), "1 个地点");
  assert.equal(english.t("back", { place: "Boston" }), "Back to Boston");
});
test("the address decides the language first", () => {
  const says = (...a) => { const d = { lang: "en", setAttribute() {}, removeAttribute() {} }; early(d, ...a); return d.lang; }, k = "opencities-language";
  assert.equal(says("/zh", ["en-US"], { [k]: "fr" }), "zh");
  assert.equal(says("/zh/us/boston", ["en-US"]), "zh");
  assert.equal(says("/", ["en-US"], {}, { [k]: "zh" }), "en");
  assert.equal(says("/about", ["en-US"], {}, { [k]: "zh" }), "zh");
  assert.equal(says("/es/madrid", ["en-US"]), "en");
});
test("addresses keep their page in every language", () => {
  for (const [path, language, rest] of [["/", null, "/"], ["/zh", "zh", "/"], ["/zh/", "zh", "/"], ["/fr/use", "fr", "/use"], ["/ja/us/new-york", "ja", "/us/new-york"], ["/es/madrid", null, "/es/madrid"], ["/es/es/madrid", "es", "/es/madrid"]]) assert.deepEqual(readAddress(path), { language, rest }, path);
  for (const path of ["/about", "/contributors", "/contributors/someone/us/boston"]) assert.equal(readAddress(path), null, path);
  assert.equal(addressIn("zh", "/"), "/zh");
  assert.equal(addressIn("zh", "/use?place=us/boston"), "/zh/use?place=us/boston");
  assert.equal(addressIn("en", "/us/boston"), "/us/boston");
});
