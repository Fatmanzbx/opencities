import assert from "node:assert/strict";
import { test } from "node:test";
import { METERS } from "../src/builder/geo.mjs";
import { fromGk23, gk23, missing, placer, tilesAround, TURKU_SCAN } from "../src/builder/turku.mjs";

test("Finland's grid agrees with PROJ, there and back", () => {
  // EPSG:4258 to EPSG:3877, worked out with pyproj.
  const [east, north] = gk23(60.45245, 22.27815);
  assert.ok(Math.hypot(east - 23_460272.570, north - 6_704700.757) < 0.01, `${east} ${north}`);
  const [lat, lon] = fromGk23(east, north);
  assert.ok(Math.abs(lat - 60.45245) < 1e-8 && Math.abs(lon - 22.27815) < 1e-8);
});
test("the scan's files are named by their northwest corner", () => {
  const names = tilesAround([60.45245, 22.27815], 50);
  assert.ok(names.includes("23460000_6705000"), names.join());
  assert.ok(names.length <= 4);
  assert.equal(TURKU_SCAN.kinds[10], "bridge", "the city marks bridge decks with 10");
});
test("a point in a file lands where the map expects it", () => {
  const center = [60.4475, 22.26], place = placer("23460000_6705000", center), [x, y] = place(...gk23(60.45245, 22.27815));
  assert.ok(Math.hypot(x - (22.27815 - 22.26) * METERS * Math.cos((60.4475 * Math.PI) / 180), y - (60.45245 - 60.4475) * METERS) < 0.05);
});
test("only an empty stretch of the photo counts as missing, not one dark roof", () => {
  const size = 64, rgb = Buffer.alloc(size * size * 3, 120);
  for (let y = 0; y < size; y++) for (let x = 0; x < 32; x++) rgb.fill(1, (y * size + x) * 3, (y * size + x) * 3 + 3);
  rgb.fill(0, (10 * size + 50) * 3, (10 * size + 50) * 3 + 3);
  const gaps = missing(rgb, size);
  assert.ok(gaps[30 * size + 8]);
  assert.ok(!gaps[10 * size + 50] && !gaps[50 * size + 60]);
});
