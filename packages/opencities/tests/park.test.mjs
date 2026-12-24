import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSights, checkWild } from "../src/check.mjs";
import { labelled, match } from "../src/builder/sights.mjs";
import { downhill, dropOn, fallsFrom, streamThrough } from "../src/builder/falls.mjs";
import { inside, insideOf } from "../src/builder/geo.mjs";
import { believable, stepsOf, toneOf } from "../src/builder/ground.mjs";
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
test("a sight's page needs a name, a spot and stories from Wikipedia", () => {
  const file = (s) => ({ license: "ODbL", storyLicense: "CC BY-SA 4.0", read: "2026-12-24", sights: { n1: { kind: "peak", name: "Bald Rock", at: [1, 2], ...s } } });
  assert.deepEqual(checkSights(file({ story: { de: { text: "Ein Fels.", url: "https://de.wikipedia.org/wiki/Fels" } } })), []);
  for (const bad of [{ name: "" }, { at: [1] }, { kind: "hill" }, { website: "javascript:alert(1)" }, { story: { de: { text: "Ein Fels.", url: "https://example.com" } } }]) assert.equal(checkSights(file(bad)).length, 1);
});
