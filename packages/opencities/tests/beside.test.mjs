import assert from "node:assert/strict";
import { test } from "node:test";
import { drawerOf, ownerOf } from "../src/engine/beside.ts";

const west = { id: "west", center: [0, 0], reach: 3000, border: [[[-1, -1], [1, -1], [1, 0.02], [-1, 0.02]]] };
const east = { id: "east", center: [0, 0.04], reach: 3000, border: [[[-1, 0.02], [1, 0.02], [1, 1], [-1, 1]]] };
const own = (areas, lon, lat = 0) => areas[ownerOf(areas, [lat, lon])].id;

test("the real border decides which city draws a spot, whichever map is open", () => {
  for (const areas of [[west, east], [east, west]]) {
    assert.equal(own(areas, 0.019), "west");
    assert.equal(own(areas, 0.021), "east");
  }
});
test("a city whose map has ended leaves the spot to the map that covers it", () => {
  const far = { ...east, border: [[[-1, 0.03], [1, 0.03], [1, 1], [-1, 1]]] };
  assert.equal(own([west, far], 0.0285), "east");
});
test("without borders, the map that reaches further past a spot draws it", () => {
  const a = { ...west, border: undefined }, link = { ...east, border: undefined, link: true };
  assert.equal(own([a, link], 0.019), "west");
  assert.equal(own([a, link], 0.021), "east");
});
test("where nobody has a map, the open one goes on", () => { assert.equal(own([west, east], 0.02, 0.5), "west"); });
test("a joining road draws its preferred stretch inside a city's border, and the city keeps its name there", () => {
  const link = { id: "link", center: [0, 0.02], reach: 3000, link: true, preferred: [[-0.001, 0.005], [0.001, 0.005], [0.001, 0.08], [-0.001, 0.08]] };
  for (const areas of [[west, link, east], [link, east, west]]) {
    const drawn = (lon, lat = 0) => areas[drawerOf(areas, [lat, lon])].id;
    assert.equal(drawn(0.01), "link");
    assert.equal(own(areas, 0.01), "west");
    assert.equal(drawn(0.01, 0.002), "west", "beside the road");
    assert.equal(drawn(0.03), "link");
    assert.equal(drawn(0.06), "east", "past the end of the link's map");
  }
});
