import assert from "node:assert/strict";
import { test } from "node:test";
import { buildScene } from "../src/builder/scene.mjs";
import { fromUtm33, groundOf, newer, readShapes, readTable, roofOver, tiers, tooTall } from "../src/builder/lazio.mjs";

test("the region's grid becomes longitude and latitude", () => {
  // The middle line of the zone keeps its longitude, and 42° north is 4,649,776 m from the equator at this scale.
  const [lon, lat] = fromUtm33(500000, 4649776.22);
  assert.equal(lon, 15);
  assert.ok(Math.abs(lat - 42) < 1e-5, String(lat));
  const west = fromUtm33(291000, 4641000);
  assert.ok(west[0] > 12.4 && west[0] < 12.6 && west[1] > 41.8 && west[1] < 42, String(west));
});

test("a table gives a field of a row", () => {
  const head = Buffer.alloc(97), rows = Buffer.from(" ab 1.5 cd 2.5");
  head.writeUInt16LE(97, 8); head.writeUInt16LE(7, 10);
  head.write("NAME", 32, "latin1"); head[48] = 3; head.write("TALL", 64, "latin1"); head[80] = 3; head[96] = 13;
  const field = readTable(Buffer.concat([head, rows]));
  assert.equal(field(0, "NAME"), "ab");
  assert.equal(field(1, "TALL"), "2.5");
});

test("a shape keeps its courtyard, and one far away is skipped", () => {
  const rings = [[[0, 0], [0, 9], [9, 9], [0, 0]], [[1, 2], [2, 4], [2, 3], [1, 2]]], body = Buffer.alloc(44 + 8 + 8 * 16);
  body.writeInt32LE(5, 0); body.writeInt32LE(2, 36); body.writeInt32LE(8, 40); body.writeInt32LE(4, 48);
  rings.flat().forEach(([x, y], i) => { body.writeDoubleLE(x, 52 + i * 16); body.writeDoubleLE(y, 60 + i * 16); });
  const head = Buffer.alloc(8); head.writeInt32BE(body.length / 2, 4);
  const all = Buffer.concat([Buffer.alloc(100), head, body]);
  assert.deepEqual([...readShapes(all)], [[0, rings]]);
  assert.deepEqual([...readShapes(all, () => false)], []);
});

test("only a tall building with several heights gets tiers", () => {
  const ring = [[12, 41], [12.001, 41], [12.001, 41.001]], v = (home, m, holes = []) => ({ home, m, ring, holes });
  const out = tiers([v(1, 40), v(1, 20, [ring]), v(2, 15), v(2, 5), v(3, 40), v(4, 40), v(4, 39), v(0, 50), v(0, 10)]);
  assert.deepEqual(out.map((q) => q.tags.height), ["40", "20"]);
  assert.deepEqual(out[1].members.map((q) => q.role), ["outer", "inner"]);
  assert.equal(out[0].members[0].geometry.length, 4);
});

test("a palace keeps the region's height, and a new building its floors", () => {
  assert.equal(newer({ building: "palace", "building:levels": "3" }, 26), false);
  assert.equal(newer({ building: "yes", start_date: "2019" }, 12), true);
});

test("the ground follows the nearest spot heights, and stops far from them", () => {
  const spots = Array.from({ length: 100 }, (_, i) => [12.48 + (i % 10) * 0.0003, 41.9 + Math.floor(i / 10) * 0.0003, 20 + (i % 10)]), ground = groundOf(spots);
  assert.ok(Math.abs(ground(41.901, 12.48) - 20) < 1.5);
  assert.ok(Math.abs(ground(41.901, 12.4827) - 29) < 1.5);
  assert.equal(ground(41.95, 12.48), undefined);
});

test("tiles go on the old town and on churches, and terraces elsewhere", () => {
  const at = (lon, lat) => [[lon, lat], [lon + 0.0001, lat], [lon + 0.0001, lat + 0.0001]];
  assert.equal(roofOver({ building: "yes" }, at(12.473, 41.899), 18).roof, "tile");
  assert.equal(roofOver({ building: "apartments" }, at(12.53, 41.92), 22).roof, "flat");
  assert.deepEqual(roofOver({ building: "church" }, at(12.53, 41.92), 15), { eaves: 15, roof: "tile", wall: null, year: null, church: true });
});

test("the round volume above a church is its dome, and the nave gets a gable", () => {
  const M = 1 / 111320, ring = (list) => list.map(([x, y]) => [12.48 + (x * M) / Math.cos((41.9 * Math.PI) / 180), 41.9 + y * M]), circle = (x, y, r) => ring(Array.from({ length: 16 }, (_, i) => [x + r * Math.cos((i / 8) * Math.PI), y + r * Math.sin((i / 8) * Math.PI)]));
  const nave = { m: 20, home: 7, holes: [], ring: ring([[0, 0], [50, 0], [50, 20], [0, 20]]) }, dome = { m: 45, home: 8, holes: [], ring: circle(40, 10, 8) }, outline = nave.ring.map(([lon, lat]) => ({ lon, lat }));
  const [a, b] = tiers([nave, dome], [{ tags: { building: "church" }, geometry: [...outline, outline[0]] }]).map((p) => p.tags);
  assert.deepEqual([a["roof:shape"], a["roof:height"], a.height], ["gabled", "4", "24"]);
  assert.deepEqual([b["roof:shape"], b["roof:height"], b.height], ["dome", "7.1", "45"]);
  assert.equal(tiers([nave, dome]).length, 0);
  // The scene draws both.
  const church = { type: "way", id: 5, tags: { building: "church", name: "San Test" }, geometry: [...outline, outline[0]] };
  const { scene, facts } = buildScene({ center: [41.9, 12.48], reach: 1000, kind: "city", map: { buildings: [church], parts: tiers([nave, dome], [church]), ground: [] } });
  assert.deepEqual(scene.parts.map((p) => [p[0], p[2], p[9]]), [[48, 3, "w5"], [90, 2, "w5"]]);
  assert.equal(facts.w5.height, 45);
});

test("ruins without a recorded height are low, bare walls", () => {
  const line = [[12.48, 41.9], [12.4804, 41.9], [12.4804, 41.9003], [12.48, 41.9003], [12.48, 41.9]].map(([lon, lat]) => ({ lon, lat })), made = (tags) => buildScene({ center: [41.9, 12.48], reach: 1000, kind: "city", map: { buildings: [{ type: "way", id: 5, tags, geometry: line }], parts: [], ground: [] } }).scene.parts;
  const [low] = made({ building: "yes", ruins: "yes" }), [known] = made({ building: "yes", historic: "ruins", height: "12" });
  assert.ok(low[0] >= 6 && low[0] <= 10 && low[5] === 3);
  assert.deepEqual([known[0], known[5]], [24, 3]);
});

test("only an ordinary building loses a height that can't be right", () => {
  assert.equal(tooTall({ building: "apartments" }, 58, 31), true);
  assert.equal(tooTall({ building: "apartments" }, 34, 31), false);
  assert.equal(tooTall({ building: "basilica", name: "Basilica di San Pietro" }, 136.5, 45.6), false);
});
