import assert from "node:assert/strict";
import test from "node:test";
import { closed, onlyBuildings } from "../scripts/buildings-lane.mjs";

const line = (path, status = "A", mode = "100644") => `:000000 ${mode} 0000 1111 ${status}\0${path}\0`, one = "places/us/seattle/buildings/w37056442.json";

test("new and changed buildings take the fast lane", () => {
  assert.deepEqual(onlyBuildings(line(one) + line("places/br/recife/buildings/r13030022.json", "M")), [{ file: one, place: "us/seattle" }, { file: "places/br/recife/buildings/r13030022.json", place: "br/recife" }]);
});
test("anything else needs the full review", () => {
  for (const path of ["packages/opencities/src/check.mjs", "places/us/seattle/place.json", "places/us/seattle/scene.json", "places/us/seattle/models/x.json", "places/us/seattle/buildings/w1.mjs", "places/us/seattle/buildings/../../../w1.json", "AGENTS.md"]) assert.equal(onlyBuildings(line(one) + line(path)), null, path);
  assert.equal(onlyBuildings(line(one, "D")), null);
  assert.equal(onlyBuildings(line(one, "A", "120000")), null);
  assert.equal(onlyBuildings(line(one, "A", "100755")), null);
  assert.equal(onlyBuildings(""), null);
});
test("links to closed maps are found, and open ones are not", () => {
  assert.deepEqual(closed('{"a":"https://www.google.com/maps/x","b":"https://maps.app.goo.gl/y","c":"https://commons.wikimedia.org/z","d":"https://notgoogle.example/q"}'), ["https://www.google.com/maps/x", "https://maps.app.goo.gl/y"]);
});
