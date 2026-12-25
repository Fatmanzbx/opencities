import assert from "node:assert/strict";
import { test } from "node:test";
import { closest, drawerOf, ownerOf } from "../src/engine/beside.ts";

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

test("the closest neighbors in view are drawn, however many a place has", () => {
  const none = Array(6).fill(false);
  assert.deepEqual(closest([900, 100, null, 500, 300, 700], none), { wanted: [1, 4, 3], leave: [] });
  assert.deepEqual(closest(Array(6).fill(null), none), { wanted: [], leave: [] });
});

test("a neighbor stays until a closer one needs its place", () => {
  // Nothing new is in view, so nothing leaves.
  assert.deepEqual(closest([null, null, null, null], [true, true, true, false]).leave, []);
  // There is room for one more.
  assert.deepEqual(closest([null, null, null, 200], [true, true, false, false]), { wanted: [3], leave: [] });
  // The one that is out of view goes first, and then the farthest.
  assert.deepEqual(closest([600, null, 100, 200], [true, true, true, false]), { wanted: [2, 0, 3], leave: [1] });
  assert.deepEqual(closest([1500, 50, 100, 200], [true, true, true, false]), { wanted: [1, 2, 3], leave: [0] });
});

test("two neighbors at almost the same distance don't take turns", () => {
  assert.deepEqual(closest([500, 100, 100, 400], [true, true, true, false]), { wanted: [1, 2, 0], leave: [] });
});

test("the check says when more maps are close to a spot than are drawn", async () => {
  const { crowd, DRAWN } = await import("../../../site/scripts/check-neighbors.mjs"), { MOST } = await import("../src/engine/beside.ts");
  assert.equal(DRAWN, MOST);
  const home = { center: [0, 0], reach: 3000 }, by = (id, x, y) => ({ id, center: [y / 111320, x / 111320], reach: 3000 });
  assert.deepEqual(crowd(home, [by("east", 5000, 0)]).near, ["east"]);
  // Far apart on two sides of a wide map, they are never close to the same spot.
  assert.equal(crowd({ center: [0, 0], reach: 9000 }, [by("east", 11000, 0), by("west", -11000, 0)]).near.length, 1);
  assert.equal(crowd(home, [by("n", 0, 5000), by("e", 5000, 0), by("ne", 5000, 5000), by("s", 0, -5000), by("w", -5000, 0)]).near.length, 5);
});

test("a border can cut scenery but never the traveler or a ride", async () => {
  const { Scene, Group, Mesh } = await import("three");
  const { besides, addTraveler } = await import("../src/engine/beside.ts");
  const layer = besides({ place: { ...west, beside: [east] } });
  const scene = new Scene(), car = new Group(), body = new Mesh(), road = new Mesh(), exhaust = new Mesh();
  const original = body.material.onBeforeCompile;
  car.add(body);
  scene.add(road);
  addTraveler(scene, car, exhaust);
  layer.teach(scene);
  assert.notEqual(road.material.onBeforeCompile, original);
  assert.equal(body.material.onBeforeCompile, original);
  assert.equal(exhaust.material.onBeforeCompile, original);
  assert.equal(car.parent, scene);
  layer.dispose();
});

test("roaming draws the same border samples and camera position from both maps", async () => {
  const { maskGrid, neighborX } = await import("../src/engine/beside.ts");
  const point = [43.01, -10.015], maps = [[43, -10], [43.02, -10.05]];
  const wide = (lat) => 111320 * Math.cos(lat * Math.PI / 180);
  const grids = maps.map(([lat, lon], i) => {
    const x = (point[1] - lon) * wide(lat), z = (lat - point[0]) * 111320;
    const [otherLat, otherLon] = maps[1 - i];
    const offset = (otherLon - lon) * wide(lat);
    const target = neighborX(x, offset, lat, otherLat);
    assert.ok(Math.abs(target - (point[1] - otherLon) * wide(otherLat)) < 1e-8);
    const { x0, z0, dx, dz, cols, rows } = maskGrid([lat, lon], [{ x: offset, z: 0, reach: i ? 5500 : 6400 }]);
    assert.ok(cols * rows <= 512 * 512);
    return [(x - x0) / dx, (z - z0) / dz];
  });
  for (const i of [0, 1]) {
    const offset = grids[0][i] - grids[1][i];
    assert.ok(Math.abs(offset - Math.round(offset)) < 1e-8);
  }
});

test("very large overlaps stay within the texture budget, and invalid bounds cannot loop", async () => {
  const { maskGrid } = await import("../src/engine/beside.ts");
  const boxes = [{ x: 0, z: 0, reach: 90000 }];
  const grid = maskGrid([-36.4, 174], boxes);
  assert.ok(grid.cols * grid.rows <= 512 * 512);
  assert.ok(grid.x0 <= -90000 && grid.x0 + grid.cols * grid.dx >= 90000);
  assert.throws(() => maskGrid([0, 0], [{ x: 0, z: 0, reach: -1 }]), /bounds/);
});
