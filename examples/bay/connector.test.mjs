import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { insideOf, project } from "../../packages/opencities/src/builder/geo.mjs";

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const distance = ([a, b], [c, d]) => Math.hypot((a - c) * 111320, (b - d) * 87940);

test("the eastbound route follows both spans and Yerba Buena between the two downtowns", () => {
  const route = read("route.json");
  const visits = [[37.7944333, -122.4014273], [37.7982, -122.37786], [37.8097, -122.36557], [37.8152, -122.3585], [37.8220, -122.3255], [37.8044, -122.2712]];
  assert.ok(distance(route[0], visits[0]) < 3);
  assert.ok(distance(route.at(-1), visits.at(-1)) < 12);
  let next = 0;
  for (const at of route) if (next < visits.length && distance(at, visits[next]) < 100) next++;
  assert.equal(next, visits.length);
  const steps = route.slice(1).map((at, i) => distance(at, route[i]));
  assert.ok(steps.every(n => n > 0 && n < 36));
  assert.ok(Math.abs(steps.reduce((sum, n) => sum + n, 0) - 14904.5) < 250);
});

test("the connector has two shore overlaps, both island outlines, open water, and real relief", () => {
  const place = read("bridge/place.json"), scene = read("bridge/scene.json");
  assert.equal(place.id, "connector/bay-bridge");
  assert.deepEqual(place.center, [37.811, -122.342]);
  assert.equal(place.reach, 5500);
  const { to } = project(place.center);
  const land = scene.land.map(flat => insideOf(Array.from({ length: flat.length / 2 }, (_, i) => flat.slice(i * 2, i * 2 + 2))));
  for (const [lat, lon] of [[37.7944, -122.4014], [37.8115, -122.367], [37.824, -122.371], [37.811, -122.282]]) {
    assert.ok(land.some(on => on(to({ lat, lon }))), `expected land at ${lat},${lon}`);
  }
  assert.ok(!land.some(on => on(to({ lat: 37.797, lon: -122.35 }))));
  assert.ok(scene.hills && scene.hills.across > 200);
  assert.ok(scene.buildings.length > 3000);
});

test("the bridge includes separated West Span decks, a long paired East Span, and the surveyed tower sites", () => {
  const place = read("bridge/place.json"), scene = read("bridge/scene.json");
  const { to } = project(place.center);
  function decksNear(lat, lon, radius) {
    const [x, y] = to({ lat, lon });
    return scene.decks.flatMap(([width, ...points]) => {
      if (width < 8) return [];
      return points.flatMap((px, i) => i % 3 === 0 && Math.hypot(px - x, points[i + 1] - y) < radius * 2 ? [points[i + 2] / 2] : []);
    });
  }
  const west = decksNear(37.796, -122.3802, 85);
  assert.ok(west.some(low => low > 47 && west.some(high => high - low > 7 && high - low < 14)));
  assert.ok(decksNear(37.8201, -122.3358, 110).some(height => height > 16));
  for (const [lat, lon, high] of [[37.7907531, -122.3858231, 135], [37.795588, -122.3806477, 145], [37.8007874, -122.3750797, 145], [37.8056222, -122.3698997, 135], [37.8152652, -122.3585059, 158]]) {
    const [x, y] = to({ lat, lon });
    assert.ok(scene.beams.some(([, , a, b, c, d, e, f]) => Math.max(c, f) / 2 >= high && Math.min(Math.hypot(a - x, b - y), Math.hypot(d - x, e - y)) < 60));
  }
});

test("both carriageways join at the east tunnel portal without a height step", () => {
  const place = read("bridge/place.json"), scene = read("bridge/scene.json");
  const { to } = project(place.center);
  for (const [lat, lon] of [[37.8101361, -122.3650432], [37.8101563, -122.3650722]]) {
    const [x, y] = to({ lat, lon });
    const ends = scene.decks.filter(([width]) => width > 9)
      .flatMap(row => [row.slice(1, 4), row.slice(-3)])
      .filter(([east, north]) => east === x && north === y).map(([, , up]) => up);
    assert.equal(ends.length, 2);
    assert.ok(Math.abs(ends[0] - ends[1]) <= 0.2, `unmatched deck heights: ${ends.join(", ")}`);
  }
});
