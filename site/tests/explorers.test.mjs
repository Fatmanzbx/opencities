import assert from "node:assert/strict";
import test from "node:test";
import { beenHere, isNew, roundedDown, stepsTo, totalFrom } from "../src/lib/explorers.ts";

const storeOf = (saved = {}) => { const m = new Map(Object.entries(saved)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
const visit = (s) => { const before = beenHere(() => s); return isNew(() => s, before); };

test("a browser counts once, however often it comes back", () => {
  const s = storeOf({ "another-site": "x" });
  assert.deepEqual([visit(s), visit(s), visit(s)], [true, false, false]);
});
test("the note is the same for everyone", () => {
  const a = storeOf(), b = storeOf();
  visit(a); visit(b);
  assert.equal(a.length, 1);
  assert.equal(a.getItem(a.key(0)), b.getItem(b.key(0)));
});
test("someone who was here before counting began isn't counted again", () => {
  const s = storeOf({ "opencities-avatar": "i+hoodie" });
  assert.deepEqual([visit(s), visit(s)], [false, false]);
});
test("what a new explorer saves during the first visit doesn't matter", () => {
  const s = storeOf(), before = beenHere(() => s);
  s.setItem("opencities-avatar", "a");
  assert.equal(isNew(() => s, before), true);
});
test("nobody is counted when storage is blocked", () => {
  const blocked = () => { throw new Error("blocked"); };
  assert.equal(beenHere(blocked), false);
  assert.equal(isNew(blocked, false), false);
});
test("the home page shows whole hundreds, never more than there are", () => {
  assert.equal(totalFrom({ results: [[1249]] }), 1249);
  assert.deepEqual([1249, 1200, 100].map(roundedDown), [1200, 1200, 100]);
});
test("a strange answer shows nothing", () => {
  for (const a of [null, {}, { results: [] }, { results: [["1249"]] }, { results: [[0]] }, { detail: "no" }]) assert.equal(totalFrom(a), null);
  for (const n of [null, undefined, 0, 99, "1249"]) assert.equal(roundedDown(n), null);
});
test("every flap lands on its digit, and all but the first go around once", () => {
  for (let d = 0; d < 10; d++) for (const place of [0, 1, 4]) {
    const steps = stepsTo(0, d, place);
    assert.equal(steps.length, d + (place ? 10 : 0));
    if (steps.length) assert.equal(steps.at(-1), d);
  }
});
