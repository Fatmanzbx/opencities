import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { split } from "../src/builder/detail.mjs";
import { match, readBuilding } from "../src/builder/france.mjs";
import { area, boxOf, project } from "../src/builder/geo.mjs";
import { cut, piecesOf, roofRow, sharedWalls } from "../src/builder/mansard.mjs";
import { levels } from "../src/builder/roads.mjs";
import { bridgesIn } from "../src/builder/scene.mjs";
import { deckGeometry } from "../src/engine/hills.ts";
import { landmarkGeometry } from "../src/engine/landmarks.ts";
import { modelGeometry } from "../src/engine/models.ts";
import { partGeometry, setBack } from "../src/engine/parts.ts";

const square = (x, y, w, h = w) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const house = (ring, eaves, roof) => ({ ring, box: boxOf(ring), size: area(ring), typical: true, how: 2, height: eaves, official: { eaves, roof } });

test("a courtyard stays open, and its slit is not a sloping side", () => {
  const yard = square(20, 20, 40), ring = cut(square(0, 0, 80), [[...yard]]);
  assert.ok(ring.length > 8);
  assert.ok(Math.abs(area(ring) - (area(square(0, 0, 80)) - area(yard))) < 1);
  assert.equal(cut(square(0, 0, 80), [square(20, 20, 4)]).length, 4, "a light well is too small to keep");
});
test("houses in a row slope only toward the street and the yard", () => {
  const row = [0, 40, 80].map((x) => house(square(x, 0, 40), 18, "zinc")), joined = sharedWalls(row), sides = (n) => n.toString(2).replace(/0/g, "").length;
  assert.deepEqual(row.map((b) => sides(joined(b))), [1, 2, 1]);
  const [top, base, kind, rise] = roofRow(row[0], joined, 0.5);
  assert.equal(kind, 5);
  assert.ok(base === 0 && Math.abs(top - rise - 36) <= 1, "the recorded height is the gutter's");
});
test("a national record gives a building its height, and a palace its pieces", () => {
  const to = (x, y) => [x, y], record = (x, w, h) => readBuilding({ geometry: { type: "Polygon", coordinates: [[...square(x, 0, w, 60), [x, 0]]] }, properties: { hauteur: h, materiaux_de_la_toiture: "30" } }, to);
  const palace = { ring: square(0, 0, 240, 120), box: [0, 0, 240, 120], geometry: [...square(0, 0, 120, 60), [0, 0]].map(([lon, lat]) => ({ lon, lat })) };
  assert.equal(match([palace], [record(0, 60, 20), record(60, 60, 34)], to), 1);
  assert.deepEqual(piecesOf(palace).map((p) => p.official.eaves).sort(), [20, 34]);
});
test("a roof sets back only on its free sides", () => {
  const ring = square(0, 0, 10).map((p) => new THREE.Vector2(...p)), deck = setBack(ring, [true, false, false, false], 2);
  assert.deepEqual(deck.map((p) => [Math.round(p.x), Math.round(p.y)]), [[0, 2], [10, 2], [10, 10], [0, 10]]);
});
test("an inland bridge rises from its own river, not from the sea", () => {
  const p = project([48.86, 2.32]), way = (id, tags, ...xs) => ({ id, tags: { highway: "primary", ...tags }, nodes: xs, geometry: xs.map((x) => p.from([x * 2, 0])) });
  const r = levels([way(1, {}, -300, -60), way(2, { bridge: "yes" }, -60, 60), way(3, {}, 60, 300)], { to: (q) => p.to(q).map((v) => v / 2), ground: () => 26, wet: ([x]) => Math.abs(x) < 50 });
  const top = Math.max(...r.h);
  assert.ok(top > 26.5 && top < 31, `${top}`);
});
test("a bridge closed to cars is one deck, as wide as its outline", () => {
  const p = project([48.86, 2.32]), line = (...q) => q.map(([x, y]) => p.from([x * 2, y * 2])), way = (id, tags, ...q) => ({ id, type: "way", tags: { name: "Pont", ...tags }, geometry: line(...q) });
  const ways = [way(1, { highway: "service", bridge: "yes" }, [-60, 9], [60, 9]), way(2, { highway: "footway", bridge: "yes" }, [-60, 1], [60, 1]), way(3, { man_made: "bridge" }, ...square(-60, -15, 120, 30), [-60, -15])];
  const decks = bridgesIn(ways, "city", p);
  assert.equal(decks.length, 1);
  assert.equal(decks[0].id, 2);
  assert.ok(Math.abs(decks[0].tags.across - 30) <= 1, String(decks[0].tags.across));
  assert.equal(bridgesIn([...ways, way(4, { highway: "primary", bridge: "yes" }, [-60, 0], [60, 0])], "city", p).length, 1, "a path beside a road belongs to its bridge");
});
test("a bridge closed to cars comes down to the street at both ends", () => {
  const p = project([48.86, 2.32]), way = (id, tags, ...q) => ({ id, tags: { highway: "primary", ...tags }, nodes: q.map((_, i) => `${id}.${i}`), geometry: q.map(([x, y]) => p.from([x * 2, y * 2])) });
  const r = levels([way(1, { bridge: "yes", loose: true, highway: "pedestrian" }, [-60, 0], [60, 0]), way(2, {}, [-52, -200], [-52, 200])], { to: (q) => p.to(q).map((v) => v / 2), ground: () => 26, wet: ([x]) => Math.abs(x) < 45 });
  r.V.forEach((v, i) => { if (Math.abs(Math.abs(v.x) - 60) < 0.5 && Math.abs(v.y) < 0.5) assert.ok(r.h[i] < 26.5, `${r.h[i]}`); });
  assert.ok(Math.max(...r.h) > 26.5);
});
test("large faces are split without gaps", () => {
  const corner = (x, y) => ({ q: [x, y, 0], n: [0, 0, 31], uv: [0, 0], c: 0, kind: 0 }), m = { step: 1, corners: [corner(0, 0), corner(20, 0), corner(20, 20), corner(0, 20)], triangles: [0, 1, 2, 0, 2, 3] }, s = split(m, 5);
  const at = (i) => s.corners[s.triangles[i]].q;
  let all = 0;
  for (let i = 0; i < s.triangles.length; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)]; all += ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; for (const [p, q] of [[a, b], [b, c], [c, a]]) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 7.5); }
  assert.equal(all, 400);
});

test("walls and roofs share their corners, so big cities fit in memory", () => {
  for (const roof of [0, 1, 3, 5]) {
    const g = partGeometry([[30, 0, roof, roof ? 6 : 0, 0, 4, "#d9ccb0", "#5f6870", 1, "w1", ...square(0, 0, 40, 24).flat()]], () => 0, () => 0);
    assert.ok(g.index, "corners are shared through an index");
    assert.ok(g.attributes.position.count <= g.index.count * 0.8, `roof ${roof}: ${g.attributes.position.count} corners for ${g.index.count / 3} triangles`);
    assert.ok(g.index.array.every((i) => i < g.attributes.position.count));
  }
});

test("bridges, measured towers and light landmarks share their corners too", () => {
  const box = { foot: 0, corners: [0, 0, 0, 100, 0, 0, 0, 100, 0, -100, 0, 0], faces: [["#d9ccb0", "plain", 0, 1, 2, 0, 2, 3]] };
  const shapes = {
    bridge: deckGeometry([[12, 0, 0, 20, 200, 0, 20, 400, 40, 20]], "#777777"),
    tower: landmarkGeometry([{ color: "#cccccc", levels: [[0, ...square(0, 0, 40).flat()], [200, ...square(10, 10, 20).flat()]] }], [["#cccccc", 1, 0, 0, 0, 0, 0, 90]], () => 0),
    landmark: modelGeometry([box], () => 0),
  };
  for (const [name, g] of Object.entries(shapes)) assert.ok(g.index && g.attributes.position.count < g.index.count, name);
});
