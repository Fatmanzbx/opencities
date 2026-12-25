import test from "node:test";
import assert from "node:assert/strict";
import { cityAt } from "../src/lib/roaming.ts";
test("return to the nearest covered catalog city when leaving a regional trip", () => {
  const places = [{id:"a",roam:"r",center:[40,-75],reach:1000},{id:"b",roam:"r",center:[40,-75.02],reach:1000},{id:"c",roam:"elsewhere",center:[40,-75.019],reach:2000}];
  assert.equal(cityAt(places,"r",[40,-75.019]).id,"b");
  assert.equal(cityAt(places,"r",[40,-75.002]).id,"a");
  assert.equal(cityAt(places,"r",[40,-75.1]),undefined);
});

test("details use the survey that owns the picked building, even in an overlap", async () => {
  const { buildingCity } = await import("../src/lib/roaming.ts");
  const west = { id:"aa/west", survey:{order:0, bounds:[-76.03,39.9,-75.985,40.1]} };
  const east = { id:"aa/east", survey:{order:1, bounds:[-76.01,39.9,-75.95,40.1]} };
  assert.equal(buildingCity([east, west], [40,-75.99]), west);
  assert.equal(buildingCity([west, east], [40,-75.98]), east);
  assert.equal(buildingCity([west, east], [40,-75.5]), undefined);
});
