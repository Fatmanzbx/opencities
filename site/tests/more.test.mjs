import assert from "node:assert/strict";
import test from "node:test";
import { askAgain, canTell, checked, questionFor } from "../src/lib/more.ts";

const asked = { name: "Elizabeth Tower (Big Ben)", address: "1 Bridge Street", known: true, city: "London", language: "en" }, A = "https://example.com/a";
const reply = (content, page, url = A) => ({ results: [{ url, text: page }], output: { content, grounding: ["about", "surprise", "story.text", "inside[0].text", "inside[1].text"].map((field) => ({ field, citations: [{ url }] })) } });
const one = (surprise, page, url) => checked(reply({ surprise }, page, url), asked).surprise;
test("a surprise needs a source that names the building, by either name or its address", () => {
  for (const page of ["The Elizabeth Tower in London reopened.", "London: Big Ben rang again.", "At 1 Bridge St., London, work ended."]) assert.deepEqual(one("It reopened.", page), { text: "It reopened.", url: A });
  assert.equal(one("It reopened.", "Another tower in Leeds reopened."), undefined);
  assert.deepEqual(checked({ ...reply({}, "Big Ben"), output: { content: { surprise: "It reopened." } } }, asked), { inside: [] });
});
test("every number has to be in the source, however it is written", () => {
  assert.ok(one("它于1859年落成。", "Big Ben, London, was finished in 1859."));
  assert.ok(one("Pesa 13.700 kilos.", "London's Big Ben. London. Big Ben weighs 13,700 kg."));
  assert.equal(one("It was finished in 1924.", "Big Ben, London, was finished in 1859."), undefined);
  assert.equal(one("It has 33 steps.", "London: Big Ben has 334 steps."), undefined);
});
test("numbers in Nepali, Hindi and Arabic digits are checked too", () => {
  const says = (surprise, language, page = "London: Big Ben, of 13,700 kg, was finished in 1859.") => checked(reply({ surprise }, page), { ...asked, language }).surprise;
  assert.ok(says("यो १८५९ मा बन्यो र १३,७०० किलोको छ।", "ne"));
  assert.equal(says("यो १९२४ मा बन्यो।", "ne"), undefined);
  assert.ok(says("اكتمل عام ١٨٥٩ ووزنه ١٣٬٧٠٠ كغ.", "ar"));
  assert.equal(says("اكتمل عام ١٩٢٤.", "ar"), undefined);
  assert.ok(says("It was finished in 1859.", "en", "लन्डन, London: Big Ben १८५९ मा बन्यो।"));
});
test("without an address, the source has to name a street nearby", () => {
  const diamond = { name: "Irene Diamond Building", near: ["West 65th Street", "Broadway"], city: "New York, NY", language: "en" }, says = (page) => checked(reply({ surprise: "It has a glass studio." }, page), diamond).surprise;
  assert.ok(says("Juilliard's Irene Diamond Building, on W. 65th St, was enlarged."));
  assert.equal(says("The Irene Diamond Building in New York, on Fifth Avenue."), undefined);
  assert.match(questionFor(diamond).query, /Irene Diamond Building, near West 65th Street and Broadway, New York/);
});
test("a building with only an address is found by any of its numbers", () => {
  const plainOne = { address: "10-14 Main Street", city: "Boston, MA", language: "en" }, says = (page) => checked(reply({ surprise: "It was a bakery." }, page), plainOne).surprise;
  assert.ok(says("The bakery at 14 Main St in Boston closed."));
  for (const page of ["The bakery at 114 Main St in Boston.", "The bakery at 14 Main St in Salem."]) assert.equal(says(page), undefined);
});
test("a story and what is inside are checked one by one", () => {
  const got = checked(reply({ story: { title: "A crack", text: "The bell cracked in 1859." }, inside: [{ name: "The bell", text: "It weighs 99 tons." }, { name: "The clock", text: "Its hands are 14 feet long." }] }, "London: Big Ben cracked in 1859. Its hands are 14 feet long."), asked);
  assert.deepEqual(got, { story: { title: "A crack", text: "The bell cracked in 1859.", url: A }, inside: [{ name: "The clock", text: "Its hands are 14 feet long.", url: A }] });
});
test("listings, reviews and odd links are never sources", () => {
  for (const url of ["https://www.rightmove.co.uk/1", "https://uk.linkedin.com/in/x", "https://agent.com/properties/12-main-street", "https://agent.com/office-for-rent/1", "javascript:alert(1)", "nonsense"]) assert.equal(one("It reopened.", "Big Ben, London", url), undefined);
  assert.ok(one("It reopened.", "Big Ben, London", "https://historicengland.org.uk/listing/the-list/list-entry/1402283"));
  assert.deepEqual(checked({}, asked), { inside: [] });
});
test("the question names the place, the language and a sentence on what the building is", () => {
  const q = questionFor({ ...asked, language: "zh" });
  assert.match(q.query, /Big Ben.*1 Bridge Street, London/);
  assert.match(q.systemPrompt, /Simplified Chinese/);
  assert.ok(q.outputSchema.required.includes("about"));
  assert.deepEqual(checked(reply({ about: "A clock tower." }, "Big Ben, London"), asked).about, { text: "A clock tower.", url: A });
});

test("a waterfall isn't asked about as a building", () => {
  const q = questionFor({ name: "Vernal Fall", city: "Yosemite, California, United States", language: "hi", sight: "fall" });
  assert.match(q.systemPrompt, /waterfall "Vernal Fall" \(Yosemite, California.*Write everything in Hindi/);
  assert.doesNotMatch(JSON.stringify(q), /building/);
});

test("a Japanese page counts, though it has no spaces and writes the city its own way", () => {
  const hall = { name: "東京国際フォーラム", known: true, city: "Tokyo, Japan", town: "東京", language: "ja" }, says = (page) => checked(reply({ about: "ガラスの建物です。" }, page), hall).about;
  assert.ok(says("有楽町にある東京国際フォーラムは、東京の会議場です。"));
  assert.equal(says("大阪国際会議場は大阪にあります。"), undefined);
});
test("agents' pages and inspection records are never sources, wherever they are", () => {
  for (const page of ["Big Ben, London. Guide price on request.", "Big Ben, London. Book a viewing today.", "Big Ben, London: 3 HPD violations."]) assert.equal(one("It reopened.", page), undefined);
  assert.equal(one("It reopened.", "Big Ben, London", "https://agent.com/sales/big-ben"), undefined);
  assert.ok(one("It reopened.", "Big Ben, London", "https://en.wikipedia.org/wiki/Big_Ben"));
});
test("the second question uses every name and the country's language", () => {
  const kirk = { name: "Church of Scotland", also: ["Scots Kirk"], city: "Paris, France", language: "fr" }, q = askAgain(kirk, "fr");
  assert.match(q.query, /Church of Scotland Scots Kirk Paris, France histoire/);
  assert.ok(checked(reply({ about: "Une église." }, "The Scots Kirk in Paris."), kirk).about);
});

test("a name alone doesn't tell one small block from another", () => {
  const flats = { name: "高橋アパート", city: "Tokyo, Japan", town: "東京", language: "ja" };
  assert.equal(canTell(flats), false);
  assert.equal(checked(reply({ about: "都営住宅です。" }, "東京の都営高橋アパート。"), flats).about, undefined);
  assert.ok(canTell({ ...flats, near: ["Some Street"] }));
});
test("an answer in the wrong language is dropped", () => {
  const says = (about, language) => checked(reply({ about }, "London: Big Ben."), { ...asked, language }).about;
  for (const language of ["ja", "ko", "hi", "zh", "de", "pl", "ru", "he", "fi", "ar", "id", "tr", "vi", "ne"]) assert.equal(says("This is the clock tower of the palace and its bell.", language), undefined);
  assert.ok(says("Das ist der Uhrturm des Palastes.", "de"));
});

test("the same street in another city isn't this building", () => {
  const house = { address: "39 Cardigan Street", city: "London, United Kingdom", language: "en" }, far = " word".repeat(100), says = (page) => checked(reply({ about: "A brick house." }, page), house).about;
  assert.equal(says(`39 Cardigan Street, Oxford.${far} Trains to London.`), undefined);
  assert.ok(says("39 Cardigan Street, Kennington, London."));
  assert.ok(says(`London news. London schools.${far} It stands at 39 Cardigan Street.${far} More from London.`));
});

test("two buildings with one name are told apart by their street", () => {
  const flats = { name: "Palmetto Gardens", address: "1706 Palmetto Street", city: "New York, NY", language: "en" }, says = (page) => checked(reply({ about: "Brick homes." }, page), flats).about;
  assert.equal(says("Palmetto Gardens is a development on Gates Avenue in Bushwick, New York."), undefined);
  assert.ok(says("Palmetto Gardens, on Palmetto St in Ridgewood."));
});

test("where streets have no names, the neighborhood tells namesakes apart", () => {
  const flats = { name: "高橋アパート", area: ["中目黒", "Nakameguro"], city: "Tokyo, Japan", town: "東京", language: "ja" }, says = (page) => checked(reply({ about: "古いアパートです。" }, page), flats).about;
  assert.equal(says("東京都江東区森下の都営高橋アパート。"), undefined);
  assert.ok(says("東京都目黒区中目黒にある高橋アパート。"));
  assert.match(questionFor(flats).query, /高橋アパート, in 中目黒 \/ Nakameguro, Tokyo/);
});

test("a Japanese rental ad is not a source, even when it is about the right building", () => {
  const flats = { name: "高橋アパート", area: ["中目黒", "Nakameguro"], city: "Tokyo, Japan", town: "東京", language: "ja" }, page = "東京都目黒区中目黒にある高橋アパート。";
  assert.ok(checked(reply({ about: "古いアパートです。" }, page), flats).about);
  assert.equal(checked(reply({ about: "古いアパートです。" }, `${page}専有面積 20平米、仲介手数料 1か月。`), flats).about, undefined);
});
test("a place with two names is known by either", () => {
  const camp = { name: "Everest Base Camp", known: true, city: "Sagarmatha (Everest), Koshi Province, Nepal", language: "en", sight: "camp" }, says = (page) => checked(reply({ about: "Climbers rest here." }, page), camp).about;
  assert.ok(says("Everest Base Camp sits beside the Khumbu Glacier on Mount Everest."));
  assert.ok(says("Everest Base Camp is in Sagarmatha National Park."));
  assert.equal(says("A camp in the Alps."), undefined);
});
test("a camp is asked about as a camp", () => assert.match(questionFor({ name: "Camp 2", city: "Sagarmatha (Everest), Nepal", language: "en", sight: "camp" }).systemPrompt, /mountaineering camp "Camp 2"/));
