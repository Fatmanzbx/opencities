// Run after site preparation. Test the files the public viewer actually receives.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const list = read("../public/places/index.json");
for (const file of readdirSync(new URL("../../regions/",import.meta.url)).filter(f => f.endsWith(".json"))) {
  const { cities } = read("../../regions/" + file);
  const ids = cities.map(city => list.find(place => place.id === city)?.roam);
  assert.ok(ids[0] && ids.every(id => id === ids[0]), "missing shared exploration map for " + file);
  const root = "../public/places/" + ids[0] + "/";
  const { squares, center, reach } = read(root + "place.json");
  assert.ok(squares.stream && squares.scenery);
  const folder = root + "squares/" + squares.made + "/";
  const verify = (name, digest) => {
    const bytes = readFileSync(new URL(folder + name + ".json", import.meta.url));
    assert.equal("sha256-" + createHash("sha256").update(bytes).digest("base64"), digest);
    return JSON.parse(bytes);
  };
  const base = verify("base", squares.baseIntegrity);
  assert.equal(base.buildings.length, 0);
  assert.equal(base.hills.steps.length, base.hills.across ** 2);
  assert.ok(base.coverage.length >= cities.length);
  const buildings = squares.spots.flatMap(s => verify(s.key,s.integrity).b);
  for (const city of cities) {
    const [lat,lon] = list.find(p => p.id === city).center;
    const x = (lon-center[1])*111320*Math.cos(center[0]*Math.PI/180), z=(center[0]-lat)*111320;
    assert.ok(Math.max(Math.abs(x),Math.abs(z)) < reach);
    assert.ok(buildings.some(b => Math.hypot(b[3]/2-x,-b[4]/2-z)<900), "missing downtown " + city);
  }
  console.log(ids[0], cities, buildings.length, "buildings in", squares.spots.length, "squares");
}

// A building picked after crossing must retain its contributor details.
for (const city of list.filter(p => p.roam)) {
  const edits = read("../public/places/" + city.id + "/edits.json");
  const combined = read("../public/places/" + city.roam + "/edits.json");
  for (const [id, edit] of Object.entries(edits.buildings)) {
    assert.equal(combined.buildings[id]?.name, edit.name, city.id + " " + id);
  }
}

// An overlap should never revert a contributed tower to a solid block on the other map.
for (const member of list.filter(p => p.roam)) {
  const folder = "../public/places/" + member.id + "/";
  const edits = read(folder + "edits.json"), scene = read(folder + "scene.json");
  const shared = read("../public/places/" + member.roam + "/edits.json");
  const ids = new Set([...scene.buildings.map(row => row[0]), ...(scene.parts ?? []).map(row => row[9])]);
  for (const id of Object.keys(shared.buildings)) {
    if (ids.has(id)) assert.ok(edits.buildings[id], member.id + " lacks shared edit " + id);
  }
}
