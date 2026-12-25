import assert from "node:assert/strict";
import { test } from "node:test";
import { adviseOn, checkContribution, swellAt } from "../src/changed.mjs";

const height = { value: 20, source: "https://example.org/a", checked: "2026-12-25" }, year = { ...height, value: 1931 };
const b = { id: "w1", name: "Hall", by: "someone", facts: { height }, shapeSources: ["https://commons.wikimedia.org/wiki/File:Hall.jpg"] };
const said = (x, old, who) => checkContribution(x, old, who).join("; ");

test("new facts are left to Exa, unless they correct it", () => {
  assert.equal(said(b), "");
  assert.match(said({ ...b, facts: { height, year } }), /leave out year/);
  assert.equal(said({ ...b, facts: { height, year: { ...year, corrects: "Exa said 1913" } } }), "");
  assert.match(said({ ...b, facts: { height, year: { ...year, corrects: " " } } }), /leave out year/);
});

test("facts from before the rule stay, and a changed one counts as new", () => {
  const old = { ...b, facts: { height, year } };
  assert.equal(said({ ...old, name: "Town Hall" }, old), "");
  assert.match(said({ ...old, facts: { height, year: { ...year, value: 1932 } } }, old), /leave out year/);
});

test("Wikipedia and Wikidata are no source, and Commons photos are", () => {
  const wiki = "https://en.wikipedia.org/wiki/Hall";
  assert.match(said({ ...b, facts: { height: { ...height, source: wiki } } }), /source for height can't be Wikipedia/);
  assert.match(said({ ...b, shapeSources: [wiki] }), /shape's source/);
  assert.equal(said({ ...b, shapeSources: [wiki], name: "Town Hall" }, { ...b, shapeSources: [wiki] }), "");
  assert.match(said({ by: "someone", source: "https://www.wikidata.org/wiki/Q1" }), /shape's source/);
  assert.equal(said({ ...b, facts: { height: { ...height, source: "https://notwikipedia.org/a" } } }), "");
});

test("the author gets the credit", () => {
  assert.equal(said(b, null, { author: "Someone" }), "");
  assert.match(said(b, null, { author: "other" }), /"by" is someone, but other/);
  assert.equal(said(b, null, { author: "other", maintainers: ["other", "someone"] }), "");
  assert.equal(said({ ...b, by: "william-wei-zhu" }, null, { author: "other" }), "");
  assert.equal(said(b, b, { author: "other" }), "");
});

test("a false hill is seen, and a slope isn't", () => {
  const across = 41, half = 1000, grid = (f) => { let last = 0; return { half, across, steps: Array.from({ length: across * across }, (_, k) => { const h = Math.round(f(k % across, Math.floor(k / across)) * 10), d = h - last; last = h; return d; }) }; };
  assert.equal(Math.round(swellAt(grid((i, j) => (Math.hypot(i - 20, j - 20) < 3 ? 30 : 0)), [0, 0])), 30);
  assert.ok(swellAt(grid((i) => i * 5), [0, 0]) <= 0);
});

test("a landmark without its own shape is only an idea", () => {
  const landmarks = ["w1", "w2", "w3"].map((id) => ({ id, name: id, wikidata: "Q1", names: { es: id } })), square = (x) => [[[x, 0], [x + 20, 0], [x + 20, 20], [x, 20]]];
  const { look, ideas } = adviseOn({ kind: "city", center: [40, -75], landmarks }, {}, { outlines: new Map([["w1", square(0)], ["w2", square(100)], ["w3", square(5000)]]), shaped: new Set(["w1"]) });
  assert.deepEqual(ideas, ["w2", "w3"]);
  assert.equal(look.length, 1);
  assert.match(look[0], /w1 and w2 are 50 m apart/);
});
