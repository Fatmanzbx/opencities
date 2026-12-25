import assert from "node:assert/strict";
import test from "node:test";
import { plain, sizeOf, tell } from "../src/lib/pull.ts";

const places = [{ id: "ca/vancouver", name: "Vancouver" }, { id: "us/boston", name: "Boston" }];
const works = { "ca/vancouver/buildings/w1": { name: "Vancouver House", id: "w1", size: 9 }, "ca/vancouver/models/vh": { name: "Vancouver House", id: "w1", size: 50 }, "ca/vancouver/buildings/w2": { name: "The Stack", id: "w2", size: 3 }, "ca/vancouver/buildings/w3": { name: "Canada Place", id: "w3", size: 20 }, "ca/vancouver/bridges/lions-gate": { name: "Lions Gate Bridge", id: "lions-gate", size: 0 }, "us/boston/businesses/cafe": { name: "Example Cafe", id: "cafe", size: 0 } };
const say = (files, title = "A title") => { const t = tell("ana", title, files.map(([status, f]) => ({ status, filename: f })), works, places); return [t.title, t.made, t.place]; };
const v = (f) => `places/ca/vancouver/${f}.json`;

test("a new place is put on the map, with its most detailed building named", () => {
  assert.deepEqual(say([["added", v("place")], ["added", v("buildings/w2")], ["added", v("buildings/w3")], ["added", v("scene")]]), ["ana put Vancouver on the map", "Canada Place and 1 more, in 3D", "ca/vancouver"]);
});
test("one building is named, whether it is new or polished", () => {
  assert.deepEqual(say([["added", v("buildings/w1")], ["added", v("models/vh")]]), ["ana built Vancouver House", "Vancouver, in 3D", "ca/vancouver"]);
  assert.equal(say([["modified", v("buildings/w1")], ["modified", v("scene")]])[0], "ana polished Vancouver House");
  assert.equal(say([["added", "places/us/boston/businesses/cafe.json"]])[0], "ana added Example Cafe");
});
test("several are counted, and the first two named", () => {
  assert.deepEqual(say([["added", v("buildings/w1")], ["added", v("buildings/w2")], ["added", v("buildings/w3")]]), ["ana built 3 buildings in Vancouver", "Canada Place, Vancouver House and 1 more, in 3D", "ca/vancouver"]);
  assert.equal(say([["added", v("buildings/w1")], ["modified", v("bridges/lions-gate")]])[0], "ana improved 2 landmarks in Vancouver");
});
test("everything else says what the pull request was called", () => {
  assert.deepEqual(say([["modified", "packages/opencities/src/engine/build.ts"], ["modified", v("scene")]], "Add a night view"), ["ana improved OpenCities", "Add a night view", null]);
  assert.deepEqual(say([["modified", v("scene")]], "Raise the bridges"), ["ana improved Vancouver", "Raise the bridges", "ca/vancouver"]);
  assert.ok(say([], "word ".repeat(60))[1].length <= 85);
  assert.equal(say([["removed", v("buildings/w1")]])[0], "ana improved OpenCities");
});
test("long names get smaller letters on a certificate", () => {
  assert.equal(sizeOf("gdilla", "put Vancouver on the map"), 92);
  assert.equal(sizeOf("Grimnoth", "put Philadelphia on the map"), 78);
  assert.equal(sizeOf("gdilla", "built Vancouver House"), 78);
  assert.ok(sizeOf("ana", "built the Philadelphia Museum of Art and Rodin Sculpture Garden Pavilion") < 78);
  assert.ok(sizeOf("ana", `built ${"x".repeat(30)}`) < 62);
});
test("a title loses a programmer's prefix, and nothing else", () => {
  assert.equal(plain("fix(roam): keep bridge crossings on the road"), "Keep bridge crossings on the road");
  assert.equal(plain("feat!: add Oakland"), "Add Oakland");
  for (const title of ["Boston: add shops", "Fix the bridges", "Add a night view", "fix:"]) assert.equal(plain(title), title);
});
