import test from "node:test";
import assert from "node:assert/strict";
import { cityAt } from "../src/lib/roaming.ts";
test("return to the nearest covered catalog city when leaving a regional trip", () => {
  const places = [{id:"a",roam:"r",center:[40,-75],reach:1000},{id:"b",roam:"r",center:[40,-75.02],reach:1000},{id:"c",roam:"elsewhere",center:[40,-75.019],reach:2000}];
  assert.equal(cityAt(places,"r",[40,-75.019]).id,"b");
  assert.equal(cityAt(places,"r",[40,-75.002]).id,"a");
  assert.equal(cityAt(places,"r",[40,-75.1]),undefined);
});
