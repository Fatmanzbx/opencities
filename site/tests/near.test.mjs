import assert from "node:assert/strict";
import test from "node:test";
import { closest, readSpot, rounded } from "../src/lib/near.ts";

const at = (id, center, kind = "city") => ({ id, center, kind });
const places = [at("us/new-york", [40.71, -74.01]), at("us/boston", [42.36, -71.06]), at("us/yosemite", [37.74, -119.58], "park"), at("us/san-francisco", [37.79, -122.4]), at("jp/tokyo", [35.68, 139.75]), at("au/sydney", [-33.86, 151.21])];
const near = (...spot) => closest(places, spot).id;

test("finds the closest city", () => {
  assert.equal(near(41.82, -71.41), "us/boston");
  assert.equal(near(39.95, -75.17), "us/new-york");
  assert.equal(near(-36.85, 174.76), "au/sydney");
});
test("a park is never the closest city", () => assert.equal(near(37.74, -119.58), "us/san-francisco"));
test("looks across the date line", () => assert.equal(near(52, -178), "jp/tokyo"));
test("no cities, no answer", () => assert.equal(closest([], [0, 0]), undefined));
test("only a rounded spot is remembered, and it reads back", () => {
  assert.deepEqual(rounded([42.36012, -71.05888]), [42.4, -71.1]);
  assert.deepEqual(readSpot(rounded([42.36012, -71.05888]).join(",")), [42.4, -71.1]);
  assert.deepEqual(readSpot("0,0"), [0, 0]);
});
test("ignores anything else that was saved", () => { for (const s of [null, "", "here", "91,0", "0,181", "1", "1,2,3", "NaN,NaN"]) assert.equal(readSpot(s), null, String(s)); });
