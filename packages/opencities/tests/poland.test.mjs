import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { doubtful, filesIn, fromGrid, readBlocks } from "../src/builder/poland.mjs";

const close = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 2e-7, `${a} is not ${b}`));
const block = (m, year = 2023) => `<bldg:Building gml:id="a"><gen:stringAttribute name="aktZrodla">\n<gen:value>${year}</gen:value></gen:stringAttribute><bldg:measuredHeight uom="meter">${m}</bldg:measuredHeight><gml:exterior><gml:CompositeSurface><gml:exterior>\n<gml:LinearRing><gml:posList>637000 487000 110 637010 487000 110 637010 487010 110 637000 487000 110</gml:posList></gml:LinearRing></gml:exterior></gml:CompositeSurface></gml:exterior></bldg:Building>`;

// Compared with PROJ, from EPSG:2180 to EPSG:4258.
test("Poland's grid becomes longitude and latitude", () => {
  close(fromGrid(500000, 0), [19, 47.86765785]);
  close(fromGrid(637000, 487000), [21.00670411, 52.23197742]);
  close(fromGrid(630893.52, 500435.54), [20.92253843, 52.35422442]);
});

test("a block gives its height, outline and year", () => {
  const [b, ...rest] = readBlocks(block(23.4) + block(1.2) + block(9999));
  assert.equal(rest.length, 0);
  assert.equal(b.m, 23.4);
  assert.equal(b.year, 2023);
  assert.equal(b.ring.length, 3);
  close(b.ring[0], [21.00670411, 52.23197742]);
});

test("files are found and unpacked in a zip", () => {
  const name = Buffer.from("a.gml"), text = Buffer.from("hello ".repeat(50)), packed = deflateRawSync(text);
  const head = Buffer.alloc(30), entry = Buffer.alloc(46), end = Buffer.alloc(22);
  head.writeUInt32LE(0x04034b50); head.writeUInt16LE(name.length, 26);
  entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(packed.length, 20); entry.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 10); end.writeUInt32LE(head.length + name.length + packed.length, 16);
  const [f, ...more] = filesIn(Buffer.concat([head, name, packed, entry, name, end]));
  assert.equal(more.length, 0);
  assert.equal(f.name, "a.gml");
  assert.equal(f.read().toString(), text.toString());
});

test("floors win where the laser saw something else", () => {
  assert.equal(doubtful({ building: "apartments", "building:levels": "5" }, 17), false);
  assert.equal(doubtful({ building: "hotel", "building:levels": "26" }, 24), true, "a tower on a wide base");
  assert.equal(doubtful({ building: "garage", "building:levels": "1" }, 41), true, "a garage beside a tower");
  assert.equal(doubtful({ building: "industrial", "building:levels": "1" }, 41), false, "a tall hall");
  assert.equal(doubtful({ building: "apartments", start_date: "2025-03" }, 12), true, "newer than the flight");
  assert.equal(doubtful({ building: "yes" }, 30), false);
});
