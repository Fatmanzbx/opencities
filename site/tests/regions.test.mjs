import assert from "node:assert/strict";
import test from "node:test";
import { frameFor, regionMembers } from "../scripts/regions.mjs";

const west = { id: "aa/west", center: [40, -76], reach: 2200 };
const east = { id: "aa/east", center: [40, -75.96], reach: 2200 };
const middle = { id: "link/middle", center: [40, -75.98], reach: 1500 };
const sources = [middle, west, east].map((place, i) => ({place, scene:{hills:{low:-i}}}));
test("a third place needs data only and both cities use the same geographic frame", () => {
  const {center, reach, low} = frameFor(sources);
  assert.ok(Math.abs(center[1] + 75.98) < 0.001);
  assert.ok(reach >= 3900 && reach < 4500);
  assert.equal(low, -2);
  assert.deepEqual([...regionMembers([{id:'one',cities:[west.id,east.id]}])], [[west.id,'one'],[east.id,'one']]);
});
test("a build rejects ambiguous membership, escaping paths and disconnected sources", () => {
  const cities = [east.id,west.id];
  assert.throws(() => regionMembers([{id:'one',cities},{id:'two',cities}]), /already/);
  assert.throws(() => regionMembers([{id:'../bad',cities}]), /invalid/i);
  assert.throws(() => frameFor([...sources, {place:{...east,center:[40,-75.6]},scene:{}}]), /overlap/i);
});
test("a partial survey ends on the agreed join and rejects malformed tunnel data", async () => {
  const { survey } = await import("../scripts/regions.mjs");
  const bounds = survey(west,[null,null,-75.99,null]);
  assert.equal(bounds[2],-75.99);
  assert.ok(bounds[0] < -76);
  assert.throws(() => regionMembers([{id:"one",cities:[west.id,east.id], tunnels:[{from:[0,0,1],to:[0,0,1],levels:[0],width:10}]}]),/tunnel/i);
});
