import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildingGeometry } from "../src/engine/build.ts";
import { compact } from "../src/engine/corners.ts";
import { applyEdits, howKnown } from "../src/engine/data.ts";
import { decksOf, groundOf } from "../src/engine/hills.ts";
import { modelGeometry } from "../src/engine/models.ts";
import { partGeometry } from "../src/engine/parts.ts";
import { cut } from "../src/engine/squares.ts";
import { STYLES } from "../src/engine/styles.ts";
import { weightOfPlace } from "../src/weight.mjs";

const folder = new URL("../../../places/us/philadelphia/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, folder), "utf8"));
const originals = read("scene.json"), place = read("place.json"), look = STYLES[place.style];
const buildings = readdirSync(new URL("buildings/", folder)).filter((name) => name.endsWith(".json"))
  .map((name) => read(`buildings/${name}`));
const edits = { buildings: Object.fromEntries(buildings.map((building) => [building.id, building])), businesses: [] };
const scene = applyEdits(originals, edits, place.center), facts = read("facts.json");
const known = (id) => howKnown(id, facts, edits);

test("Philadelphia streams small squares without changing building numbers, sections, or raised roads", () => {
  const { base, spots, rows, details } = cut(scene, place.center, look.tiles, known, true);
  const ordinary = cut(scene, place.center, look.tiles, known);
  // Three requests per round. Leave room for up to 22 round trips when someone asks for the whole city.
  assert.ok(spots.length <= 66, `Philadelphia needs ${spots.length} square requests`);
  assert.ok(spots.length > ordinary.spots.length, "split the dense squares further for streaming");
  assert.ok(ordinary.spots.every((spot) => spot.bytes === undefined), "keep existing square manifests unchanged");
  assert.deepEqual(base, ordinary.base);
  const knownIn = (files) => Object.assign({}, ...Array.from(files.values(), (r) => r.k));
  assert.deepEqual(knownIn(rows), knownIn(ordinary.rows));
  assert.ok(Object.keys(knownIn(rows)).length, "preserve building facts in the squares");
  assert.deepEqual([...rows.values()].flatMap(({ b }) => b).sort(([a], [b]) => a - b),
    originals.buildings.map((row, index) => [index, ...row]).filter(([, id]) => !edits.buildings[id]?.sections?.length));
  const groups = new Set(), parts = [];
  for (const { p, t, x = [] } of rows.values()) {
    assert.equal(t.length, 0, "Philadelphia keeps its flat roofs");
    for (const group of new Set(p.map((part) => part[8]))) {
      assert.ok(!groups.has(group), `sections in group ${group} share one square`);
      groups.add(group);
    }
    // The heaviest buildings are here in their simple version, with every section in a file of their own.
    const heavy = new Set(x.map(([group]) => group));
    parts.push(...p.filter((part) => !heavy.has(part[8])), ...x.flatMap(([, id]) => details.get(id)));
  }
  const sort = (list) => list.map((row) => JSON.stringify(row)).sort();
  assert.deepEqual(sort(parts), sort(scene.parts));
  assert.deepEqual(spots.flatMap(({ d }) => d ?? []).sort((a, b) => a - b), scene.decks.map((_, i) => i));
  assert.deepEqual(spots.flatMap(({ o }) => o ?? []).sort((a, b) => a - b), scene.posts.map((_, i) => i));
});

test("Philadelphia square estimates cover their compact graphics data", () => {
  const { base, spots, rows } = cut(scene, place.center, look.tiles, known, true);
  const ground = groundOf(base.hills);
  const roads = decksOf(base.decks, look.road, base.deckColors, { ground, banks: base.banks ?? [], posts: base.posts });
  const bytes = (geometry) => {
    const g = compact(geometry);
    return [...Object.values(g.attributes), g.index].reduce((n, a) => n + a.array.byteLength, 0);
  };
  let total = 0;
  for (const spot of spots) {
    const { b, p, t, m = [] } = rows.get(spot.key);
    const blocks = { ...base, stadiums: [], buildings: b.map(([, ...row]) => row) };
    const actual = bytes(buildingGeometry(blocks, ground, known, look.glass, b.map(([n]) => n), true))
      + bytes(partGeometry([...p, ...t], known, ground, look.glass))
      + bytes(roads(spot.d ?? [], spot.o ?? []))
      + m.reduce((n, [index, model]) => n + bytes(modelGeometry([model], known, [index])), 0);
    total += actual;
    assert.ok(spot.bytes >= actual, `${spot.key} estimates ${spot.bytes} but needs ${actual} bytes`);
    assert.ok(actual <= 2_100_000, `${spot.key} has ${actual} bytes of geometry to build`);
  }
  assert.equal(weightOfPlace(fileURLToPath(folder)), total, "the checker counts the geometry drawn by the streamed viewer");
});
