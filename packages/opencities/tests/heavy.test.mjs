import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { applyEdits } from "../src/engine/data.ts";
import { checkBuilding } from "../src/check.mjs";
import { HEAVY, lighten, simpler, trianglesOf } from "../src/engine/heavy.ts";
import { makeRoom, ROOM } from "../src/engine/near.ts";
import { partGeometry } from "../src/engine/parts.ts";
import { cut } from "../src/engine/squares.ts";

const places = new URL("../../../places/", import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, places), "utf8"));
const partsOf = (place, id) => applyEdits({ buildings: [], parts: [] }, { buildings: { [id]: json(`${place}/buildings/${id}.json`) }, businesses: [] }, json(`${place}/place.json`).center).parts;
const drawn = (parts) => partGeometry(parts, () => 0, () => 0), sum = (parts) => parts.reduce((n, p) => n + trianglesOf(p), 0);
const boxOf = (parts) => { const b = drawn(parts); b.computeBoundingBox(); return b.boundingBox; };
const heaviest = readdirSync(new URL("au/sydney/buildings/", places)).map((f) => f.slice(0, -5)).find((id) => json(`au/sydney/buildings/${id}.json`).name === "Queen Victoria Building");
const HEAVIES = [["au/sydney", "r9596872"], ["us/philadelphia", "r4720912"], ["us/seattle", "w12903132"], ["mx/mexico-city", "w862852010"]];

test("a simple version keeps the height and the outline, and is much lighter", () => {
  for (const [place, id] of HEAVIES) {
    const parts = partsOf(place, id), few = simpler(parts, 1500), a = boxOf(parts), b = boxOf(few);
    assert.ok(sum(few) <= 1500, `${id} has ${sum(few)}`);
    assert.equal(b.max.y, a.max.y, id);
    for (const k of ["x", "z"]) assert.ok(Math.abs(a.min[k] - b.min[k]) < 6 && Math.abs(a.max[k] - b.max[k]) < 6, `${id} ${k}`);
  }
});
test("the estimate of triangles is close to what is drawn", () => {
  for (const [place, id] of HEAVIES) { const parts = partsOf(place, id), real = drawn(parts).index.count / 3; assert.ok(Math.abs(sum(parts) - real) < real * 0.35, `${id}: ${sum(parts)} and ${real}`); }
});
test("light buildings, and those from the open map, stay whole", () => {
  const ring = [0, 0, 40, 0, 40, 40, 0, 40], light = [[60, 0, 0, 0, 0, 0, "", "", 1_000_005, "w5", ...ring]], many = Array.from({ length: 500 }, () => [60, 0, 0, 0, 0, 0, "", "", 7, "w6", ...ring]);
  assert.ok(sum(many) > HEAVY);
  assert.deepEqual(lighten([...light, ...many]).parts, [...light, ...many]);
});
test("a square holds the simple version, and the details hold every section", () => {
  const place = json("au/sydney/place.json"), id = heaviest, scene = json("au/sydney/scene.json"), data = applyEdits(scene, { buildings: { [id]: json(`au/sydney/buildings/${id}.json`) }, businesses: [] }, place.center);
  const { rows, details } = cut(data, place.center), square = [...rows.values()].find((r) => r.x), full = data.parts.filter((p) => p[9] === id);
  assert.deepEqual(details.get(id), full);
  assert.deepEqual(square.x[0].slice(0, 2), [full[0][8], id]);
  const here = square.p.filter((p) => p[9] === id);
  assert.ok(here.length && sum(here) < sum(full));
});
test("close-up detail stays within its room, nearest first", () => {
  const thing = (far, triangles = 100_000) => ({ far, cost: { triangles, bytes: 1e6 } }), most = { triangles: 250_000, bytes: 10e6 }, [a, b] = [thing(50), thing(400)];
  assert.deepEqual(makeRoom([a], thing(100), most), []);
  assert.deepEqual(makeRoom([a, b], thing(100), most), [b]);
  assert.equal(makeRoom([a, b], thing(380), most), null);
  assert.deepEqual(makeRoom([a, b], thing(500, 10_000), most), []);
  // One building always fits, however detailed the checks let it be.
  for (const [k, triangles] of [["small", 130_000], ["large", 260_000]]) assert.deepEqual(makeRoom([], thing(10, triangles), ROOM[k]), []);
});
test("a building with far too many triangles is told to become a 3D model", () => {
  const at = (k, r) => [40 + r * Math.sin(k), -75 + r * Math.cos(k)], outline = Array.from({ length: 200 }, (_, k) => at((k / 200) * 2 * Math.PI, 0.0002)), scene = { center: [40, -75], outlines: new Map([["w1", [outline.map(([a, b]) => [(b + 75) * 111320 * Math.cos((40 * Math.PI) / 180) * 2, (a - 40) * 222640])]]]) };
  const b = { id: "w1", name: "A", by: "someone", shapeSources: ["https://example.com/a"], sections: Array.from({ length: 20 }, () => ({ outline, top: 20, roof: "dome", roofHeight: 5 })) };
  assert.match(checkBuilding(b, "w1.json", scene).join("\n"), /over the limit of 45,000/);
});
