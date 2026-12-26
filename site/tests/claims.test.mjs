import assert from "node:assert/strict";
import { test } from "node:test";
import { claimsFrom, placeClaimed } from "../src/lib/claims.ts";

const form = (name, who = "I am building it now") => `### Place, with its state or province\n\n${name}\n\n### Who will build it?\n\n${who}\n\n### Why does it belong on the map?\n\n_No response_\n`;
const older = (name) => form(name).replace("Place, with its state or province", "Place and country");
const now = Date.parse("2026-12-25T20:00:00Z");
const open = (number, body, more = {}) => ({ number, body, html_url: `https://github.com/x/y/issues/${number}`, created_at: "2026-12-25T19:00:00Z", updated_at: "2026-12-25T19:00:00Z", user: { login: `user${number}`, type: "User" }, ...more });

test("a claim made with the form names its place", () => {
  assert.equal(placeClaimed(form("San Diego, California, United States")), "San Diego, California, United States");
  assert.equal(placeClaimed(older("Oslo, Norway")), "Oslo, Norway");
  assert.equal(placeClaimed(form("Kraków, Poland").replaceAll("\n", "\r\n")), "Kraków, Poland");
});
test("a suggestion, another issue, a link or a long text isn't shown", () => {
  for (const body of [form("Oslo, Norway", "I'd like someone else to build it"), "The map is broken", null, form("https://example.com"), form("a".repeat(80)), form("<b>Oslo</b>")]) assert.equal(placeClaimed(body), null);
});
test("a claim lapses after a week, and a pull request takes its place", () => {
  assert.deepEqual(claimsFrom([open(1, form("Oslo, Norway"), { created_at: "2026-12-17T00:00:00Z" })], {}, now), []);
  const list = claimsFrom([open(3, "Adds it", { pull_request: {} }), open(2, form("San Diego, California")), open(4, form("Oslo, Norway")), open(5, form("oslo"), { created_at: "2026-12-25T19:30:00Z" })], { 3: ["us/san-diego"] }, now);
  assert.deepEqual(list.map((c) => [c.name, c.user]), [["San Diego", "user3"], ["Oslo", "user4"]]);
  // Search still finds it by its country.
  assert.match(list[1].full, /Norway/);
});
