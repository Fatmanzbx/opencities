import assert from "node:assert/strict";
import test from "node:test";
import { EACH, pageAddress, pageAsked, pagesIn } from "../src/lib/paging.ts";

test("twelve people fit on a page", () => {
  assert.equal(EACH, 12);
  assert.deepEqual([0, 1, 12, 13, 24, 25].map(pagesIn), [0, 1, 1, 2, 2, 3]);
});
test("an address opens its page, and a wrong one opens the nearest", () => {
  assert.deepEqual([null, "", "1", "2", "3", "9", "0", "-1", "2.5", "two"].map((p) => pageAsked(p, 30)), [0, 0, 0, 1, 2, 2, 0, 0, 0, 0]);
  assert.equal(pageAsked("2", 0), 0);
});
test("the first page keeps the short address", () => {
  assert.equal(pageAddress("/contributors", 0), "/contributors");
  assert.equal(pageAddress("/contributors/leaderboard", 1), "/contributors/leaderboard?page=2");
});
