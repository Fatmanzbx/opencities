import assert from "node:assert/strict";
import test from "node:test";
import { checked, questionFor } from "../src/lib/more.ts";

const asked = { name: "Elizabeth Tower (Big Ben)", address: "1 Bridge Street", city: "London", language: "zh" };
const reply = (text, page, url = "https://example.com/a") => ({ results: [{ url, text: page }], output: { content: { facts: [{ text }] }, grounding: [{ field: "facts[0].text", citations: [{ url }] }] } });
test("a fact needs a source that names the building, by either name or its address", () => {
  for (const page of ["The Elizabeth Tower reopened.", "Big Ben rang again.", "At 1 Bridge Street, work ended."]) assert.deepEqual(checked(reply("It reopened.", page), asked), [{ text: "It reopened.", url: "https://example.com/a" }]);
  assert.deepEqual(checked(reply("It reopened.", "Another tower in Leeds reopened."), asked), []);
  assert.deepEqual(checked({ ...reply("It reopened.", "Big Ben"), output: { content: { facts: [{ text: "It reopened." }] } } }, asked), []);
});
test("a year has to be in the source", () => {
  assert.equal(checked(reply("它于1859年落成。", "Big Ben was finished in 1859."), asked).length, 1);
  assert.equal(checked(reply("It was finished in 1924.", "Big Ben was finished in 1859."), asked).length, 0);
});
test("listings, reviews and odd links are never sources", () => {
  for (const url of ["https://www.rightmove.co.uk/1", "https://uk.linkedin.com/in/x", "javascript:alert(1)", "nonsense"]) assert.deepEqual(checked(reply("It reopened.", "Big Ben", url), asked), []);
  assert.deepEqual(checked({}, asked), []);
});
test("the question names the place and the language", () => {
  const q = questionFor(asked);
  assert.match(q.query, /Big Ben.*1 Bridge Street, London/);
  assert.match(q.systemPrompt, /Simplified Chinese/);
});
