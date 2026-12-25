import test from "node:test";
import assert from "node:assert/strict";
import { tunnelLevel } from "../src/engine/tunnel.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
test("a car or walker stays on either deck under a hill, a flyer can land on top", () => {
  const bores = [{from:[0,0,50],to:[100,0,49],width:20,levels:[0,10]}];
  const decks = [[20,0,0,100,200,0,98],[20,0,0,120,200,0,118]];
  const world = worldOf([],()=>90,decks,undefined,bores);
  assert.equal(world.floor(50,50,0),49.5);
  assert.equal(world.floor(50,60,0),59.5);
  assert.equal(world.floor(50,110,0),90);
  assert.equal(tunnelLevel(bores,50,53,9),49.5);
  assert.equal(tunnelLevel(bores,50,53,14),null);
});
test("the opening follows each deck and ends at the portal", async () => {
  const { openings } = await import("../src/engine/tunnel.ts");
  const bores = [{from:[0,0,50],to:[100,0,49],width:20,levels:[0,10]}];
  const second = openings(bores)[1];
  assert.deepEqual(second.from,[0,0,60]);
  assert.deepEqual(second.to,[100,0,59]);
  assert.equal(tunnelLevel(bores,-40,51,0,0),null);
});
