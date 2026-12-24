import assert from "node:assert/strict";
import { test } from "node:test";
import { checkNamed, checkSights, checkWild } from "../src/check.mjs";
import { labelled, match } from "../src/builder/sights.mjs";
import { downhill, dropOn, fallsFrom, streamThrough } from "../src/builder/falls.mjs";
import { inside, insideOf } from "../src/builder/geo.mjs";
import { believable, PHOTOS, photosAt, raisePeaks, stepsOf, toneOf } from "../src/builder/ground.mjs";
import { STYLES } from "../src/engine/styles.ts";
import { nearRoads, tooSteep } from "../src/builder/scene.mjs";

/** A plateau at 300 m, a wall at x = 0 that drops 200 m in 20 half meters, and a valley. */
const wall = ([x]) => (x <= 0 ? 300 : x >= 20 ? 100 : 300 - x * 10);
const to = ({ lon, lat }) => [lon, lat];
const mark = (at, height = "200") => ({ type: "node", lon: at[0], lat: at[1], tags: { waterway: "waterfall", name: "Test Fall", height, wikidata: "Q1" } });

test("a waterfall follows its stream over the wall, wherever the map marks it", () => {
  const stream = [[-900, 0], [900, 0]];
  for (const at of [[-10, 5], [10, 0], [40, 5]]) {
    const [[name, tall, fame, ...path]] = fallsFrom([mark(at)], [stream], { to, ground: wall, h: 2000, fame: { Q1: 7 } });
    assert.deepEqual([name, tall, fame], ["Test Fall", 200, 7]);
    assert.ok(wall(path) - wall(path.slice(-2)) >= 180);
    assert.ok(path.at(-2) - path[0] < 60, "it takes the steep part, not the whole stream");
  }
});

test("a waterfall without a Wikipedia article is ranked by its height", () => {
  for (const fame of [{}, { Q1: 0 }]) assert.equal(fallsFrom([mark([0, 0])], [], { to, ground: wall, h: 2000, fame })[0][2], 8);
});

test("a waterfall without a stream runs straight downhill", () => {
  const line = downhill([-4, 0], wall, 200);
  assert.ok(wall(line[0]) - wall(line.at(-1)) >= 190);
});

test("a waterfall on level ground, without a height or off the map is left out", () => {
  assert.deepEqual(fallsFrom([mark([500, 0])], [], { to, ground: () => 100, h: 2000 }), []);
  assert.deepEqual(fallsFrom([mark([0, 0], undefined), mark([5000, 0])].map((e, i) => (i ? e : { ...e, tags: { ...e.tags, height: undefined } })), [], { to, ground: wall, h: 2000 }), []);
});

test("a stream cut in pieces on the map is joined in the order it flows", () => {
  const line = streamThrough([0, 0], [[[-50, 0], [50, 0]], [[50, 0], [90, 0]], [[-90, 0], [-50, 0]], [[0, 500], [90, 500]]]);
  assert.deepEqual([line[0], line.at(-1)], [[-90, 0], [90, 0]]);
  assert.equal(streamThrough([0, 250], [[[0, 500], [90, 500]]]), null);
  assert.equal(dropOn([[-90, 0], [-50, 0]], [-60, 0], 100, wall), null);
});

test("ground heights with a hole or an impossible number aren't used", () => {
  assert.ok(believable([1200, 1201, 2694, 5], 4));
  for (const bad of [[1, 2, 3], [1, 2, NaN, 4], [1, 2, -3.4e38, 4], [1, 2, 3, 9999]]) assert.equal(believable(bad, 4), false);
});

test("heights survive being written as changes", () => {
  const up = [1128.2, 1500.7, 2694.1, 1100], steps = stepsOf(up, 1128.2);
  let sum = 0;
  assert.deepEqual(steps.map((s) => Math.round((sum += s) + 11282) / 10), up);
});

test("the fast inside test agrees with the plain one", () => {
  const ring = Array.from({ length: 90 }, (_, i) => { const a = (i / 90) * 2 * Math.PI, r = 500 + 300 * Math.sin(i * 1.7); return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]; }), fast = insideOf(ring);
  for (let x = -850; x <= 850; x += 37) for (let y = -850; y <= 850; y += 41) assert.equal(fast([x, y]), inside([x, y], ring));
});

test("trees near a road and low in the valley come first", () => {
  const rank = nearRoads([[[-1000, 0], [1000, 0]]], ([, y]) => (y > 0 ? y / 2 : 0));
  assert.ok(rank([0, 0]) < rank([0, -1200]) && rank([0, -1200]) < rank([0, 1200]));
});

test("no tree stands on a rock wall", () => {
  assert.deepEqual([tooSteep([10, 0], wall), tooSteep([200, 0], wall), tooSteep([0, 0], ([x]) => x * 0.3)], [true, false, false]);
});

test("evening out a photo pulls a red half and a blue half together, and leaves green alone", () => {
  const n = 8, small = new Uint8Array(n * n * 3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) small.set(x < 4 ? [150, 130, 110] : [120, 130, 140], (y * n + x) * 3);
  const out = toneOf(small, n)(Uint8Array.from(small), n, 1);
  assert.ok(out[0] - out[(n - 1) * 3] < 30 && out[0] > out[(n - 1) * 3]);
  assert.equal(out[1], 130);
});

test("the check finds an outer ring that doesn't meet the map, and a broken waterfall", () => {
  const hills = { half: 100, across: 3, low: 0, steps: Array(9).fill(0) }, beyond = { half: 200, across: 5, ring: 1, steps: Array(25).fill(0) }, inner = { ...beyond, half: 200 };
  assert.deepEqual(checkWild({ hills, beyond: inner, reach: 95 }), []);
  assert.equal(checkWild({ hills, beyond: { ...beyond, half: 260 }, reach: 95 }).length, 1);
  assert.equal(checkWild({ hills, beyond: { ...beyond, steps: [0] }, reach: 95 }).length, 1);
  assert.equal(checkWild({ beyond, reach: 95 }).length, 1);
  assert.deepEqual(checkWild({ hills, falls: [["Fall", 90, 0, 0, 0, 10, 0]], reach: 95 }), []);
  assert.equal(checkWild({ hills, falls: [["Fall", 90, 0, 0, 0]], reach: 95 }).length, 1);
});

test("a named peak or waterfall finds its own mark on the map", () => {
  const labels = labelled({ peaks: [["Bald Rock", 200, 0, 2000, 3], ["Nobody's Rock", 0, 0, 1500, 0]], falls: [["Bald Rock", 90, 5, 0, 200, 0, 190]] });
  assert.deepEqual(labels.map((l) => `${l.kind} ${l.name}`), ["fall Bald Rock", "peak Bald Rock"]);
  const at = (id, east, north, tags) => ({ id, lat: north / 111320, lon: east / 111320, tags: { name: "Bald Rock", ...tags } });
  const found = match(labels, [at(1, 100, 0, { natural: "peak" }), at(2, 0, 100, { waterway: "waterfall" }), at(3, 5000, 0, { natural: "peak" })], [0, 0]);
  assert.deepEqual(labels.map((l) => found.get(l).id), [2, 1]);
  assert.equal(match(labels, [at(3, 5000, 0, { natural: "peak" })], [0, 0]).size, 0);
});
test("a sight's page needs a name and a spot", () => {
  const file = (s) => ({ license: "ODbL", read: "2026-12-24", sights: { n1: { kind: "peak", name: "Bald Rock", at: [1, 2], ...s } } });
  assert.deepEqual(checkSights(file({})), []);
  for (const bad of [{ name: "" }, { at: [1] }, { kind: "hill" }, { website: "javascript:alert(1)" }] ) assert.equal(checkSights(file(bad)).length, 1);
});

/** A blunt cone 100 m short of its real height, on a grid of 101 by 101 spots, 20 m apart. */
const N = 101, HALF = 1000, blunt = Array.from({ length: N * N }, (_, k) => 5000 - Math.hypot((k % N) - 50, Math.floor(k / N) - 50) * 20);
const tip = { lat: 28, lon: 87 };

test("a blurred summit is raised to its recorded height, and the ground far from it stays", () => {
  const up = raisePeaks(blunt, N, HALF, [28, 87], [{ ...tip, height: 5098 }]);
  assert.ok(Math.abs(Math.max(...up) - 5098) < 0.01);
  assert.equal(up.indexOf(Math.max(...up)), 50 * N + 50);
  assert.equal(up[0], blunt[0]);
  assert.ok(up.every((v, k) => v >= blunt[k]));
});

test("a summit is never lowered, or raised by more than blur explains", () => {
  for (const height of [4900, 5600, NaN]) assert.deepEqual(raisePeaks(blunt, N, HALF, [28, 87], [{ ...tip, height }]), blunt);
  assert.deepEqual(raisePeaks(blunt, N, HALF, [28, 87], [{ lat: 28.5, lon: 87, height: 5050 }]), blunt);
});

test("two marks on one summit don't raise it twice", () => {
  const up = raisePeaks(blunt, N, HALF, [28, 87], [{ ...tip, height: 5098 }, { ...tip, height: 5098 }]);
  assert.ok(Math.abs(Math.max(...up) - 5098) < 0.01);
});

test("satellite photos cover Everest, not Kathmandu, and keep the light on the snow", () => {
  assert.equal(photosAt("np", [27.988, 86.925]), PHOTOS.np);
  assert.equal(photosAt("np", [27.71, 85.32]), null);
  assert.ok(PHOTOS.np.snowy && !PHOTOS.np.box && PHOTOS.np.at([86.8, 27.9, 87, 28.1], 512).length === 2);
});

test("every style has at least the six wall and three roof colors the viewer draws with", () => {
  for (const [name, look] of Object.entries(STYLES)) assert.ok(look.walls.length >= 6 && look.roofs.length >= 3, name);
});
test("a spot named by hand needs a node, a name and a kind", () => {
  assert.deepEqual(checkNamed([{ id: "n1", kind: "camp", name: "Base Camp" }, { id: "n2", kind: "icefall", name: "Khumbu Icefall" }]), []);
  for (const bad of [{ id: "w1", kind: "camp", name: "Base Camp" }, { id: "n1", kind: "hotel", name: "Base Camp" }, { id: "n1", kind: "camp" }]) assert.equal(checkNamed([bad]).length, 1);
  assert.equal(checkNamed({}).length, 1);
});
