import assert from "node:assert/strict";
import test from "node:test";
import { leaders } from "../src/lib/leaders.ts";

const who = (user, days, founder = false) => ({ user, founder, places: days.map((added) => ({ place: { added }, did: { added: 1 } })) });
const say = (people) => leaders(people).map((l) => `${l.rank} ${l.user} ${l.places.length}`);

test("the most places come first, and the founder is left out", () => {
  assert.deepEqual(say([who("ana", ["2026-12-01"]), who("boss", ["2026-01-01", "2026-01-02", "2026-01-03"], true), who("ben", ["2026-12-02", "2026-12-03"])]), ["1 ben 2", "2 ana 1"]);
});
test("a tie shares a rank, with whoever got there first on top", () => {
  assert.deepEqual(say([who("late", ["2026-12-09"]), who("top", ["2026-12-01", "2026-12-02"]), who("early", ["2026-12-03"]), who("last", ["2026-12-10"])]), ["1 top 2", "2 early 1", "2 late 1", "2 last 1"]);
});
test("improving a place is not adding one", () => {
  assert.deepEqual(leaders([{ user: "ana", founder: false, places: [{ place: { added: "2026-12-01" }, did: { buildings: 4 } }] }]), []);
});
