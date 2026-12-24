import assert from "node:assert/strict";
import test from "node:test";
import { CHALLENGE, dayOf, progress } from "../src/lib/challenge.ts";

const c = { id: "x", start: "2026-12-23", end: "2027-01-21", goal: 3 };
const added = (...days) => days.map((d) => ({ added: d }));

test("only places added during the challenge count", () => {
  assert.deepEqual(progress([...added("2026-12-22", "2026-12-23", "2027-01-21", "2027-01-22"), {}], "2026-12-24", c), { built: 2, goal: 3, left: 1, done: false });
});
test("it shows only while it runs, first and last day included", () => {
  assert.equal(progress([], "2026-12-22", c), null);
  assert.equal(progress([], "2027-01-22", c), null);
  assert.ok(progress([], "2026-12-23", c));
  assert.ok(progress([], "2027-01-21", c));
});
test("it can be met, and passed", () => {
  const now = progress(added("2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"), "2026-12-26", c);
  assert.deepEqual([now.built, now.left, now.done], [4, 0, true]);
});
test("the current challenge runs for 30 days", () => {
  assert.equal((Date.parse(CHALLENGE.end) - Date.parse(CHALLENGE.start)) / 864e5 + 1, 30);
  assert.equal(dayOf(new Date(2027, 0, 5)), "2027-01-05");
});
