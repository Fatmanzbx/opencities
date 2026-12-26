import assert from "node:assert/strict";
import { test } from "node:test";
import { area } from "../src/builder/geo.mjs";
import { shapeBridge } from "../src/builder/bridges.mjs";
import { cells, fromScan, liftDecks, stoodBefore, towersOf } from "../src/builder/measure.mjs";
import { EMPTY, withHigh } from "../src/builder/scan.mjs";
import { color } from "../src/builder/sections.mjs";

// A 40 by 40 meter block, in half meters, with a 20 by 20 meter tower in one corner.
const ring = [[0, 0], [80, 0], [80, 80], [0, 80]], points = [];
for (let x = 1; x < 80; x += 2) for (let y = 1; y < 80; y += 2) points.push([x, y, x < 40 && y < 40 ? 90 : 12]);

test("an outline covers its own square meters", () => {
  let count = 0;
  cells(ring, 100, 200, () => count++);
  assert.equal(count, 1600);
});

test("a tower on a wide base is found in the scan", () => {
  const read = fromScan(ring, points, 1600);
  assert.equal(read.low, 12);
  assert.equal(read.high, 90);
  const towers = towersOf(ring, points.filter((p) => p[2] >= read.line));
  assert.equal(towers.length, 1);
  assert.ok(Math.abs(Math.abs(area(towers[0])) - 400) < 60);
});

test("a building the scan barely saw keeps its old height", () => {
  assert.equal(fromScan(ring, points.slice(0, 100), 1600), null);
});

test("a building older than the scan, or a house, can't have been built since", () => {
  assert.equal(stoodBefore({ year: "1928-04-26" }, 2023), true);
  assert.equal(stoodBefore({ use: "house" }, 2023), true);
  // A tower that may be newer, or that says nothing about its age, keeps the height on the map.
  assert.equal(stoodBefore({ year: "2024", use: "apartments" }, 2023), false);
  assert.equal(stoodBefore({ year: "2023" }, 2023), false);
  assert.equal(stoodBefore({ use: "commercial" }, 2023), false);
  assert.equal(stoodBefore(undefined, 2023), false);
});

test("pure colors become daylight colors, and calm ones stay", () => {
  assert.equal(color("#97604e"), "#97604e");
  assert.notEqual(color("#ff0000"), "#ff0000");
  assert.equal(color("nonsense"), "");
});

test("a raised road takes the scan's height, and passes straight under what hides it", () => {
  const half = 100, n = 200, bridge = new Int16Array(n * n).fill(EMPTY);
  // The road climbs from 10 m to 20 m going east. The scan can't see its middle.
  for (let r = 90; r < 110; r++) for (let c = 0; c < n; c++) if (c < 85 || c > 115) bridge[r * n + c] = 100 + c / 2;
  const deck = [10];
  for (let x = -160; x <= 160; x += 40) deck.push(x, 0, 60);
  assert.equal(liftDecks({ n, half, bridge }, [deck], () => 0), 1);
  const ups = deck.slice(1).filter((_, i) => i % 3 === 2).map((v) => v / 2);
  ups.forEach((v, i) => assert.ok(Math.abs(v - (11 + i)) <= 1, `${v} at ${i}`));
});

test("cable-stayed bridges hang from their towers", () => {
  const b = { type: "stayed", deck: 15, width: 38, color: "#ffffff", stays: 10, backStays: "middle", towers: [{ at: [42.36949, -71.06409], top: 100, deck: 20 }, { at: [42.36795, -71.06234], top: 91, deck: 10 }], ends: [[42.3702, -71.0649], [42.3673, -71.0617]] };
  const { beams } = shapeBridge(b, [42.358, -71.078], () => 0);
  assert.ok(beams.every((m) => m.slice(1).every(Number.isFinite)));
  assert.equal(Math.max(...beams.flatMap((m) => [m[4], m[7]])), 200);
  // Each tower has 10 cables on one side in the middle, and 20 on the other.
  assert.equal(beams.filter((m) => m[1] === 0.16).length, 60);
});

test("a scan that marks no roofs is told apart from one that does", async () => {
  const { sortedOut } = await import("../src/builder/measure.mjs");
  const EMPTY = -32768, ground = new Int16Array(7000).fill(100), none = new Int16Array(7000).fill(EMPTY), some = Int16Array.from(none, (v, k) => (k % 5 ? v : 300));
  assert.equal(sortedOut({ roof: none, ground }), false);
  // A few points marked by mistake don't make a scan a sorted one.
  none[0] = 300;
  assert.equal(sortedOut({ roof: none, ground }), false);
  assert.equal(sortedOut({ roof: some, ground }), true);
});

test("an indoor arena isn't an open stadium", async () => {
  const { hasRoof } = await import("../src/builder/scene.mjs");
  for (const sport of ["basketball;hockey", "ice_hockey"]) assert.equal(hasRoof({ sport }), true);
  for (const sport of [undefined, "baseball", "american_football;soccer", "field_hockey", "athletics;basketball"]) assert.equal(hasRoof({ sport }), false);
});

// A hilly map as `npm run new` leaves it, with its zero `low` meters above the sea: a river at 0, a bridge road at 20 m and a tower to 40 m. All in half meters.
const inland = (low) => ({
  hills: { half: 100, across: 3, low, steps: [0, 300, -300, 0, 300, -300, 0, 300, -300] },
  decks: [[10, ...[-160, -120, -80, -40, 0, 40, 80, 120, 160].flatMap((x) => [x, 0, 40])], [1, -160, 0, 80, 160, 0, 80]], posts: [[0, 0, 36.4, 1.57, 10]],
  beams: [["#ffffff", 1, 0, 0, -4, 0, 0, 80]], beyond: { half: 200, across: 2, ring: 1, steps: [10, 5, -5, 5] },
  buildings: [["w1", 60, 0, 0, 20, 0, 20, 20]], parts: [], stadiums: [[30, 0, 0, 9, 0, 9, 9]], falls: [["Example Falls", 50, 1, 0, 0, 5, 5]], peaks: [["Example Peak", 0, 0, 350, 1]],
});

test("everything a new map holds at its own height is counted from the sea before measuring", async () => {
  const { countFromSea } = await import("../src/builder/measure.mjs"), { groundFrom } = await import("../src/builder/bridges.mjs");
  const before = inland(214.8), scene = inland(214.8);
  assert.equal(countFromSea(scene), 214.8);
  for (const [i, d] of scene.decks.entries()) d.slice(1).forEach((v, k) => assert.equal(v, k % 3 === 2 ? before.decks[i][k + 1] + 429.6 : before.decks[i][k + 1]));
  assert.deepEqual(scene.posts, [[0, 0, 466, 1.57, 10]]);
  assert.deepEqual(scene.beams, [["#ffffff", 1, 0, 0, 425.6, 0, 0, 509.6]]);
  // The country past the edge rises as a whole and keeps its shape.
  const [old, now] = [before, scene].map((s) => groundFrom(s.beyond));
  for (const q of [[-400, 400], [0, 0], [300, -200]]) assert.ok(Math.abs(now(q) - old(q) - 214.8) < 0.01);
  for (const k of ["buildings", "parts", "stadiums", "falls", "peaks"]) assert.deepEqual(scene[k], before[k]);
});

test("a map whose zero is the sea already stays exactly as it was", async () => {
  const { countFromSea } = await import("../src/builder/measure.mjs");
  for (const low of [0, undefined]) { const scene = inland(low); assert.equal(countFromSea(scene), 0); assert.deepEqual(scene, inland(low)); }
});

test("an inland bridge keeps the height the scan saw, and doesn't fall to the river", async () => {
  const { countFromSea } = await import("../src/builder/measure.mjs");
  const half = 100, n = 200, bridge = new Int16Array(n * n).fill(EMPTY), scene = inland(214.8), river = () => 216;
  for (let r = 90; r < 110; r++) for (let c = 0; c < n; c++) bridge[r * n + c] = 2431;
  const heights = (d) => d.slice(1).filter((_, i) => i % 3 === 2).map((v) => v / 2);
  // Counted from the wrong zero, the road is under the ground, and is laid on the river.
  const wrong = structuredClone(scene.decks); liftDecks({ n, half, bridge }, wrong, river);
  assert.ok(heights(wrong[0]).every((v) => v < 217));
  countFromSea(scene); liftDecks({ n, half, bridge }, scene.decks, river);
  assert.ok(heights(scene.decks[0]).every((v) => Math.abs(v - 243.1) < 0.1));
});

test("a scan that calls towers noise gives their roofs back, without its birds", () => {
  const n = 20, other = new Int16Array(n * n).fill(EMPTY), high = new Int16Array(n * n).fill(EMPTY);
  other.fill(1300, 0, n);
  for (let r = 5; r < 10; r++) for (let c = 5; c < 10; c++) high[r * n + c] = 4100 + c;
  high[15 * n + 15] = 6000;
  withHigh(other, high, n);
  assert.equal(other[7 * n + 7], 4107);
  assert.equal(other[15 * n + 15], EMPTY);
  assert.equal(other[3], 1300);
});
