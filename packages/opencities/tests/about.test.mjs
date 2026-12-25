import assert from "node:assert/strict";
import { reads } from "../src/builder/languages.mjs";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fromMap, fromWikidata, insideOf, pieceOf, piecesOf, streetsNear } from "../src/builder/about.mjs";
import { checkAbout } from "../src/check.mjs";

const claim = (value, more = {}) => ({ rank: "normal", mainsnak: { datavalue: { value } }, ...more }), item = (id, more) => claim({ id }, more);

test("the map's own notes are kept, and people's homes have no address", () => {
  const at = { "addr:housenumber": "10", "addr:street": "Main Street" };
  assert.deepEqual(fromMap({ building: "yes", ...at, fee: "no", opening_hours: "24/7", "ref:GB:nhle": "1236752" }), { address: "10 Main Street", hours: "24/7", entry: "free", record: "https://historicengland.org.uk/listing/the-list/list-entry/1236752" });
  assert.deepEqual(fromMap({ building: "house", ...at }), {});
  assert.deepEqual(fromMap({ building: "house", name: "Keats House", ...at }), { address: "10 Main Street" });
  assert.deepEqual(fromMap({ building: "yes", "addr:street": "Main Street", "ref:nrhp": "about 1990" }), {});
});
test("architects, styles and kinds of protection are left out", () => {
  assert.deepEqual(fromWikidata({ claims: { P84: [item("Q1", { rank: "deprecated" }), item("Q2")], P1435: [item("Q3", { qualifiers: { P582: [{}] } }), item("Q4", { rank: "preferred" }), item("Q5")] } }), {});
});
const scene = { reach: 1000, buildings: [["w1", 30, 0, 0, 40, 0, 40, 40, 0, 40], ["w2", 30, 100, 0, 140, 0, 140, 40, 100, 40]] }, shop = (name, lon) => ({ id: `n${lon}`, name, kind: "cafe", at: [0.00009, lon] });
test("a shop belongs to the building it stands in", () => {
  const inside = insideOf(scene, [0, 0], [shop("In", 0.00009), shop("Next door", 0.00054), shop("On the street", 0.0003)]);
  assert.deepEqual([...inside].map(([id, l]) => [id, l.map((s) => s.name)]), [["w1", ["In"]], ["w2", ["Next door"]]]);
});
test("a named building without an address knows the streets around it", () => {
  const near = streetsNear(scene, { w1: { name: "Hall" }, w2: { name: "Shop" } }, { w2: { address: "10-14 Main Street" } });
  assert.deepEqual(near, { w1: ["Main Street"] });
});
test("each building's piece leaves out architects, and no shop is there twice", () => {
  const folder = mkdtempSync(join(tmpdir(), "about-")), put = (f, o) => writeFileSync(join(folder, f), JSON.stringify(o));
  put("place.json", { center: [0, 0] }); put("scene.json", scene); put("facts.json", { w1: { name: "Cafe One" } });
  put("street.json", { timeZone: "Europe/London", shops: [shop("Cafe One", 0.00009), shop("Books", 0.0001)] });
  const about = { license: "ODbL", read: "2026-12-24", names: { Q1: { en: "Ann", zh: "安" }, Q3: { en: "Cafe Royal" }, Q4: { en: "Stellantis" } }, buildings: { w1: { architect: ["Q1", "Q2"], named: ["Q3", "Q4"], hours: "24/7" } } };
  put("about.json", about);
  assert.deepEqual(checkAbout(about), []);
  assert.deepEqual(piecesOf(folder)[pieceOf("w1")].w1, { hours: "24/7", inside: [{ name: "Books", kind: "cafe" }], zone: "Europe/London" });
  assert.match(checkAbout({ ...about, buildings: { w1: { phone: "1" } } }).join(), /isn't a field/);
});
test("a name in the wrong alphabet isn't used", () => {
  assert.deepEqual([reads("富士山", "he"), reads("富士山", "ja"), reads("BC Place", "ru"), reads("Лондон", "ru"), reads("Лондон", "pl"), reads("Île-de-France", "ko"), reads(undefined, "he")], [false, true, true, true, false, true, true]);
});
