import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeOf, earned, keeper, landmarkIn, nextOf, parse, readBadge, seenOf, stopOf, TOUR, visit } from "../src/lib/tour.ts";

const STOPS = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase(), ...(id === "b" && { also: ["b2"], names: { ja: "ビー" } }) }));
const go = (p, id, flew = false) => visit(p, "x/y", STOPS, id, flew);
const box = (text = null) => ({ text, getItem() { return this.text; }, setItem(_, t) { this.text = t; } });

test("A visit checks off a landmark once", () => {
  const one = go({}, "a");
  assert.equal(one.fresh, true);
  assert.equal(go(one.progress, "a").fresh, false);
  assert.deepEqual(seenOf(one.progress, "x/y", STOPS), ["a"]);
  assert.equal(go({}, "nowhere"), null);
});
test("Another building of the same landmark counts as it", () => {
  assert.equal(go({}, "b2").stop, "b");
  assert.equal(stopOf(STOPS, "b2").id, "b");
});
test("Coming back by air adds the stamp, and walking back keeps it", () => {
  const foot = go({}, "a"), air = go(foot.progress, "a", true), again = go(air.progress, "a");
  assert.deepEqual([foot.stamped, air.fresh, air.stamped, again.stamped], [false, false, true, false]);
  assert.deepEqual(again.progress["x/y"].seen.a, { flew: true });
});
test("A tour finishes once, with the fifth landmark", () => {
  let p = {}; const done = [];
  for (const id of ["a", "b", "c", "d", "d", "e", "e"]) { const v = go(p, id); p = v.progress; done.push(v.finished); }
  assert.deepEqual(done, [false, false, false, false, false, true, false]);
  assert.equal(go(p, "a", true).finished, false);
});
test("The next stop goes on from the last one, then comes round", () => {
  const p = go(go({}, "e").progress, "a").progress;
  assert.equal(nextOf(p, "x/y", STOPS, "e").id, "b");
  assert.equal(nextOf(p, "x/y", STOPS, "c").id, "d");
});
test("Two tabs never erase each other's visits", () => {
  const store = box(), one = keeper(() => store), two = keeper(() => store);
  one.visit("x/y", STOPS, "a", false); two.visit("x/y", STOPS, "b", false); one.visit("x/y", STOPS, "c", false);
  assert.deepEqual(Object.keys(JSON.parse(store.text)["x/y"].seen), ["a", "b", "c"]);
});
test("Blocked storage still counts until the page closes", () => {
  const k = keeper(() => { throw new Error("blocked"); });
  k.visit("x/y", STOPS, "a", false); k.visit("x/y", STOPS, "b", false);
  assert.deepEqual(seenOf(k.read(), "x/y", STOPS), ["a", "b"]);
});
test("Damaged progress is left out", () => {
  for (const t of [null, "", "{", "[]", "4", '{"x/y":3}', '{"x/y":{"seen":[]}}']) assert.deepEqual(parse(t), {}, t);
  assert.equal(TOUR, "opencities-tour");
});
test("A landmark without a translation keeps its name on the map", () => {
  assert.equal(landmarkIn(STOPS[1], "ja"), "ビー");
  assert.equal(landmarkIn(STOPS[0], "ja"), "A");
});
test("The address of a badge gives its place and language back", () => {
  for (const l of ["en", "ja"]) assert.deepEqual(readBadge(badgeOf(l, "jp/tokyo").page.split("/").slice(2), ["en", "ja"]), { language: l, id: "jp/tokyo" });
  for (const bad of ["en/jp/tokyo", "xx/jp/tokyo", "tokyo", "a/b/c/d"]) assert.equal(readBadge(bad.split("/"), ["en", "ja"]), null, bad);
});
test("Setting off is counted once in each place, and a visit counts as setting off", () => {
  const store = box(), k = keeper(() => store);
  assert.deepEqual([k.begin("x/y"), k.begin("x/y"), k.begin("x/z")], [true, false, true]);
  k.visit("x/y", STOPS, "a", false);
  assert.deepEqual(seenOf(keeper(() => store).read(), "x/y", STOPS), ["a"]);
  const empty = box(), other = keeper(() => empty);
  other.visit("x/y", STOPS, "a", false);
  assert.equal(other.begin("x/y"), false);
});
test("Starting a tour again keeps an earned stamp, and clearing forgets everything", () => {
  const store = box(), k = keeper(() => store);
  k.visit("x/z", STOPS, "a", false);
  for (const { id } of STOPS) k.visit("x/y", STOPS, id, false);
  k.again("x/y", STOPS); k.again("x/z", STOPS);
  assert.deepEqual([seenOf(k.read(), "x/y", STOPS), earned(k.read(), "x/y", STOPS), earned(k.read(), "x/z", STOPS)], [[], true, false]);
  assert.deepEqual([k.visit("x/y", STOPS, "a", false).fresh, earned(keeper(() => store).read(), "x/y", STOPS)], [true, true]);
  k.clear();
  assert.deepEqual([JSON.parse(store.text), earned(k.read(), "x/y", STOPS)], [{}, false]);
});
