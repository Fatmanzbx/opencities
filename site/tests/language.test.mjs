import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { choose, EARLY, english, LANGUAGES, textIn } from "../src/lib/language.ts";

const read = (l) => JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), "utf8"));
const en = read("en"), marks = (s) => (s.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort();

test("every language has its own file", () => {
  assert.deepEqual(readdirSync(new URL("../src/i18n", import.meta.url)).sort(), Object.keys(LANGUAGES).map((l) => `${l}.json`).sort());
});
for (const l of Object.keys(LANGUAGES)) test(`${l} says everything English does, with the same gaps and links`, () => {
  const words = read(l);
  assert.deepEqual(Object.keys(words), Object.keys(en));
  for (const k in en) { assert.ok(words[k].trim(), k); assert.deepEqual(marks(words[k]), marks(en[k]), k); }
});
test("the first visit follows the browser, and falls back to English", () => {
  assert.equal(choose([null, "fr-CA", "en"]), "fr");
  assert.equal(choose([null, "de-DE", "ja"]), "ja");
  assert.equal(choose([null, "de", "pt-BR"]), "en");
  assert.equal(choose(["es", "zh-CN"]), "es");
  assert.equal(choose([]), "en");
});
test("the early script agrees with it", () => {
  for (const reads of [["fr-CA", "en"], ["zh-Hans-CN"], ["de", "ja-JP"], ["de"], ["en-US", "es"]]) {
    const d = { lang: "en", setAttribute() {}, removeAttribute() {} };
    new Function("document", "localStorage", "navigator", "setTimeout", EARLY)({ documentElement: d }, { getItem: () => null }, { languages: reads }, () => {});
    assert.equal(d.lang, choose(reads));
  }
});
test("counting and filling gaps", () => {
  assert.equal(english.count("bridges", 1), "1 bridge");
  assert.equal(english.count("bridges", 3), "3 bridges");
  assert.equal(textIn(read("zh"), "zh").count("places", 1), "1 个地点");
  assert.equal(english.t("back", { place: "Boston" }), "Back to Boston");
});
