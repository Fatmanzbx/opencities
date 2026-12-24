import assert from "node:assert/strict";
import { test } from "node:test";
import { groundReader, once, readBuilding, reader } from "../src/builder/plateau.mjs";
import { heightsFrom, towers } from "../src/builder/records.mjs";

const corners = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]].map(([lon, lat]) => `${lat} ${lon} 0`).join(" ");
const building = (m, outline = `<bldg:lod0RoofEdge><gml:exterior><gml:LinearRing><gml:posList>${corners(139.75, 35.67, 0.001)}</gml:posList></gml:LinearRing></gml:exterior></bldg:lod0RoofEdge>`) => `<bldg:Building gml:id="a"><gen:value>倉庫</gen:value><bldg:measuredHeight uom="m">${m}</bldg:measuredHeight>${outline}<bldg:lod1Solid><gml:posList>1 2 3</gml:posList></bldg:lod1Solid></bldg:Building>`;

test("PLATEAU gives a height and an outline, longitude first", () => {
  const b = readBuilding(building(31.4));
  assert.equal(b.m, 31.4);
  assert.deepEqual(b.ring, [[139.75, 35.67], [139.751, 35.67], [139.751, 35.671], [139.75, 35.671]]);
  for (const m of [-9999, 9999, 0, 1.2]) assert.equal(readBuilding(building(m)), null);
});

test("buildings are found however the file is cut", () => {
  const file = Buffer.from(building(10) + building(20, "") + building(30));
  for (const size of [1, 7, 100, file.length]) {
    const found = [], take = reader((b) => found.push(b.m));
    for (let i = 0; i < file.length; i += size) take(file.subarray(i, i + size));
    assert.deepEqual(found, [10, 30]);
  }
});

test("a building in two wards counts once", () => assert.equal(once([readBuilding(building(10)), readBuilding(building(10)), readBuilding(building(12))]).length, 2));

test("heights are found by where a building stands", () => {
  const box = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], at = heightsFrom([{ m: 10, ring: box(139.75, 35.67, 0.001) }, { m: 50, ring: box(139.76, 35.67, 0.001) }]);
  assert.equal(at(box(139.7501, 35.6701, 0.0008)), 10);
  assert.equal(at(box(139.7602, 35.67, 0.001)), 50);
  // A small shop inside a tower's outline isn't as tall as the tower.
  assert.equal(at(box(139.7602, 35.6702, 0.0003)), null);
  assert.equal(at(box(139.7508, 35.67, 0.001)), null);
  assert.equal(at(box(139.77, 35.67, 0.001)), null);
});

test("bare ground is averaged by square, however the file is cut", () => {
  const tri = (la, lo, z) => `<gml:posList>${la} ${lo} ${z} 1 1 1 2 2 2 ${la} ${lo} ${z}</gml:posList>`, text = Buffer.from(tri(35.68001, 139.75001, 4) + tri(35.68002, 139.75002, 6) + tri(35.69001, 139.75001, 20) + tri(35.69001, 139.75001, -9999));
  for (const size of [7, 40, 1000]) {
    const g = groundReader();
    for (let i = 0; i < text.length; i += size) g.take(text.subarray(i, i + size));
    assert.deepEqual(g.result().map(([, z, n]) => [z, n]).sort((a, b) => a[0] - b[0]), [[5, 2], [20, 1]]);
  }
});

test("a wide mall doesn't take the height of the tower beside it", () => {
  const block = (w) => [[139.7, 35.6], [139.7 + w, 35.6], [139.7 + w, 35.6 + w], [139.7, 35.6 + w]];
  assert.equal(towers({ "building:levels": "4" }, block(0.001), 224.6), true);
  assert.equal(towers({ "building:levels": "54" }, block(0.001), 224.6), false);
  assert.equal(towers({ "building:levels": "3" }, block(0.0003), 140), false);
  assert.equal(towers({}, block(0.001), 224.6), false);
});
