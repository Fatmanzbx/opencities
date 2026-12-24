import assert from "node:assert/strict";
import test from "node:test";
import { checked, questionFor } from "../src/lib/more.ts";

const asked = { name: "Elizabeth Tower (Big Ben)", address: "1 Bridge Street", city: "London", language: "zh", known: "It is a clock tower." }, A = "https://example.com/a";
const reply = (content, page, url = A) => ({ results: [{ url, text: page }], output: { content, grounding: ["surprise", "story.text", "inside[0].text", "inside[1].text"].map((field) => ({ field, citations: [{ url }] })) } });
const one = (surprise, page, url) => checked(reply({ surprise }, page, url), asked).surprise;
test("a surprise needs a source that names the building, by either name or its address", () => {
  for (const page of ["The Elizabeth Tower reopened.", "Big Ben rang again.", "At 1 Bridge Street, work ended."]) assert.deepEqual(one("It reopened.", page), { text: "It reopened.", url: A });
  assert.equal(one("It reopened.", "Another tower in Leeds reopened."), undefined);
  assert.deepEqual(checked({ ...reply({}, "Big Ben"), output: { content: { surprise: "It reopened." } } }, asked), { inside: [] });
});
test("every number has to be in the source, however it is written", () => {
  assert.ok(one("它于1859年落成。", "Big Ben was finished in 1859."));
  assert.ok(one("Pesa 13.700 kilos.", "Big Ben weighs 13,700 kg."));
  assert.equal(one("It was finished in 1924.", "Big Ben was finished in 1859."), undefined);
  assert.equal(one("It has 33 steps.", "Big Ben has 334 steps."), undefined);
});
test("a story and what is inside are checked one by one", () => {
  const got = checked(reply({ story: { title: "A crack", text: "The bell cracked in 1859." }, inside: [{ name: "The bell", text: "It weighs 99 tons." }, { name: "The clock", text: "Its hands are 14 feet long." }] }, "Big Ben cracked in 1859. Its hands are 14 feet long."), asked);
  assert.deepEqual(got, { story: { title: "A crack", text: "The bell cracked in 1859.", url: A }, inside: [{ name: "The clock", text: "Its hands are 14 feet long.", url: A }] });
});
test("listings, reviews and odd links are never sources", () => {
  for (const url of ["https://www.rightmove.co.uk/1", "https://uk.linkedin.com/in/x", "javascript:alert(1)", "nonsense"]) assert.equal(one("It reopened.", "Big Ben", url), undefined);
  assert.deepEqual(checked({}, asked), { inside: [] });
});
test("the question names the place, the language and what is already said", () => {
  const q = questionFor(asked);
  assert.match(q.query, /Big Ben.*1 Bridge Street, London/);
  assert.match(q.systemPrompt, /already knows this.*clock tower.*Simplified Chinese/);
});
