import assert from "node:assert/strict";
import { test } from "node:test";
import { addRoofs, filesFor, readHouses, roofOf } from "../src/builder/bavaria.mjs";

const house = (m) => `<bldg:Building gml:id="a"><bldg:measuredHeight uom="urn:adv:uom:m">${m}</bldg:measuredHeight><bldg:boundedBy><bldg:WallSurface gml:id="w"><gml:exterior><gml:LinearRing><gml:posList>1 1 1 2 2 2 3 3 3 1 1 1</gml:posList></gml:LinearRing></gml:exterior></bldg:WallSurface></bldg:boundedBy><bldg:boundedBy><bldg:GroundSurface gml:id="g"><gml:exterior>\n<gml:LinearRing><gml:posList>692000 5394000 386 692010 5394000 386 692010 5394010 386 692000 5394000 386</gml:posList></gml:LinearRing></gml:exterior></bldg:GroundSurface></bldg:boundedBy></bldg:Building>`;

test("a house gives its height, and the outline of its floor, not of a wall", () => {
  const [b, ...rest] = readHouses(house(11.77) + house(0.4));
  assert.equal(rest.length, 0);
  assert.equal(b.m, 11.77);
  assert.equal(b.ring.length, 3);
  // Compared with PROJ, from EPSG:25832 to EPSG:4258.
  assert.ok(Math.abs(b.ring[0][0] - 11.60791593) < 2e-7 && Math.abs(b.ring[0][1] - 48.66950916) < 2e-7, `${b.ring[0]}`);
});

test("a box finds the files that cover it", () => {
  assert.deepEqual(filesFor([48.684, 11.613, 48.6845, 11.614]), ["692_5394"]);
});

test("a roof gives its shape, height and direction", () => {
  // 10 m from west to east and 20 m from south to north, with eaves at 5 m and a top at 9 m.
  const floor = [[0, 0, 0], [10, 0, 0], [10, 20, 0], [0, 20, 0]];
  const along = [[[0, 0, 5], [5, 0, 9], [5, 20, 9], [0, 20, 5]], [[5, 0, 9], [10, 0, 5], [10, 20, 5], [5, 20, 9]]];
  assert.deepEqual(roofOf("3100", floor, along), { "roof:shape": "gabled", "roof:height": "4.0" });
  const across = [[[0, 0, 5], [10, 0, 5], [10, 10, 9], [0, 10, 9]], [[0, 10, 9], [10, 10, 9], [10, 20, 5], [0, 20, 5]]];
  assert.equal(roofOf("3100", floor, across)["roof:orientation"], "across");
  // It is high in the west, so it faces east.
  assert.deepEqual(roofOf("2100", floor, [[[0, 0, 8], [10, 0, 5], [10, 20, 5], [0, 20, 8]]]), { "roof:shape": "skillion", "roof:height": "3.0", "roof:direction": "90" });
  assert.deepEqual(roofOf("1000", floor, [[[0, 0, 5], [10, 0, 5], [10, 20, 5], [0, 20, 5]]]), {});
});

test("a single house gives the building its roof, and a row becomes sections", () => {
  const M = 1e-5, box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => [11.6 + a * M, 48.68 + b * M]);
  const mapped = (id, ring) => ({ type: "way", id, tags: { building: "yes" }, geometry: [...ring, ring[0]].map(([lon, lat]) => ({ lon, lat })) });
  const roof = { "roof:shape": "gabled", "roof:height": "4.0" }, houses = [{ m: 9, ring: box(0, 0, 20, 10), roof }, { m: 9, ring: box(100, 0, 10, 10), roof }, { m: 12, ring: box(110, 0, 12, 10), roof: {} }];
  const one = mapped(1, box(0, 0, 20, 10)), row = mapped(2, box(100, 0, 20, 10)), alone = mapped(3, box(300, 0, 20, 10)), sections = addRoofs(houses, [one, row, alone]);
  assert.equal(one.tags["roof:shape"], "gabled");
  assert.equal(row.tags["roof:shape"], undefined);
  assert.deepEqual(sections.map((s) => s.tags.height), ["9.0", "12.0"]);
  // The second house sticks out of the map's outline, so its corners move onto it.
  assert.ok(sections[1].geometry.every((q) => q.lon <= 11.6 + 120 * M));
  assert.deepEqual(alone.tags, { building: "yes" });
});
