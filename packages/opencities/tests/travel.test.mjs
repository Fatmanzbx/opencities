import test from "node:test";
import assert from "node:assert/strict";
import { coverageOf, geographic } from "../src/engine/travel.ts";
import { flatten } from "../src/engine/data.ts";

test("the player crosses overlapping maps in both directions and stays inside the surveyed area", () => {
  const { contains: permits } = coverageOf([[-500,-250,100,200],[-100,-20,400,100]]);
  for (let x=-490;x<=390;x+=5) assert.ok(permits(x,0));
  assert.ok(permits(0,-180));
  assert.ok(!permits(130,-180));
  assert.ok(!permits(410,0));
  assert.ok(!permits(NaN,0));
});
test("exploration returns to the same location at city scale", () => {
  const origin = [37.802,-122.35], point = [37.805,-122.271];
  const [east,north] = flatten(origin)(point);
  assert.deepEqual(geographic(origin,east/2,-north/2),point);
});

import { tunnelLevel } from "../src/engine/travel.ts";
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
  const { openings } = await import("../src/engine/travel.ts");
  const bores = [{from:[0,0,50],to:[100,0,49],width:20,levels:[0,10]}];
  const second = openings(bores)[1];
  assert.deepEqual(second.from,[0,0,60]);
  assert.deepEqual(second.to,[100,0,59]);
  assert.equal(tunnelLevel(bores,-40,51,0,0),null);
});
test("expanding the map fits both cities and the player on a phone", async () => {
  const { overview } = await import("../src/engine/travel.ts");
  const points = [{x:-6000,z:0},{x:7500,z:0},{x:-4200,z:4500}];
  const { x, z, per } = overview(points, 360, 800);
  for (const p of points) {
    assert(Math.abs(p.x-x)/per<145);
    assert(Math.abs(p.z-z)/per<340);
  }
});

test("a spawn or collision beyond an irregular edge can move back into the survey", () => {
  const coverage = coverageOf([[-500,-250,100,200],[-100,-20,400,100]]);
  const player = {x:370,y:21,z:-180};
  assert.ok(coverage.confine(player));
  assert.deepEqual(player,{x:370,y:21,z:-20});
  player.z += 1;
  assert.equal(coverage.confine(player), false);
  assert.equal(player.z, -19);
  player.x = 401;
  assert.ok(coverage.confine(player));
  assert.equal(player.x, 400);
});
