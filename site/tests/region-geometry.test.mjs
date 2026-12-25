import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { METERS } from "../../packages/opencities/src/builder/geo.mjs";
import { mergeGeometry } from "../scripts/region-geometry.mjs";

const frame = { center: [0, 0], reach: 1000, low: -10 };
const near = (actual, expected, precision = 0.001) =>
  assert.ok(Math.abs(actual - expected) < precision, `${actual} differs from ${expected}`);
const geobox = (...box) => box.map(value => value / (2 * METERS));
const source = (bounds, scene, center = frame.center) => ({
  place: { center }, bounds: geobox(...bounds), scene,
});
const rectangle = (west, south, east, north) => [west, south, east, south, east, north, west, north];
const ringsArea = (rings) => rings.reduce((total, ring) => {
  let area = 0;
  for (let i = 0; i < ring.length; i += 2) {
    const next = (i + 2) % ring.length;
    area += ring[i] * ring[next + 1] - ring[next] * ring[i + 1];
  }
  return total + Math.abs(area) / 2;
}, 0);

test("regional roads and paint use one owner even where the coverage overlaps", () => {
  const road = [10, -80, 0, 0, 0, 80, 0];
  const seam = [3, 0, -70, 0, 70];
  const land = rectangle(-100, -100, 100, 100);
  const park = rectangle(-50, -20, 50, 20);
  const left = source([-100, -100, 0, 100], { roads: [road, seam], land: [land], green: [park] });
  const right = source([-20, -100, 100, 100], { roads: [road, seam], land: [land], green: [park] });
  const merged = mergeGeometry([left, right], frame);

  assert.deepEqual(merged.roads, [[10, -80, 0, 0, 0], seam, [10, 0, 0, 80, 0]]);
  assert.equal(ringsArea(merged.land), 40_000);
  assert.equal(ringsArea(merged.green), 4_000);
  assert.equal(merged.reach, frame.reach);
  assert.deepEqual(left.scene.roads, [road, seam]);
});

test("clipping a concave water shape preserves both banks where it meets the seam", () => {
  const water = [-40, -40, 40, -40, 40, -20, -20, -20, -20, 20, 40, 20, 40, 40, -40, 40];
  const merged = mergeGeometry([source([0, -100, 100, 100], { water: [water], inland: true })], frame);
  assert.ok(merged.inland);
  assert.ok(merged.water.length >= 2);
  near(ringsArea(merged.water), 1_600);
  for (const ring of merged.water) {
    const y = ring.filter((_, i) => i % 2 === 1);
    assert.ok(y.every(value => value <= -20) || y.every(value => value >= 20));
  }
});

test("each retained deck keeps its colors, earth ramps and support heights in the common datum", () => {
  const road = [10, -60, -20, 32, 60, -20, 44];
  const ramp = [7, -70, 20, 10, 70, 20, 30];
  const first = source([-100, -100, 25, 100], { decks: [road], deckColors: ["#ccc"], posts: [[0, -20, 38, 0.5, 10]], hills: { low: -5 } });
  const second = source([-100, -100, 100, 100], { decks: [road, ramp], deckColors: ["#ddd", "#abc"], banks: [1], posts: [[0, -20, 38, 0.5, 10], [60, -20, 43, 0, 10]], hills: { low: -5 } });
  const merged = mergeGeometry([first, second], frame);
  assert.deepEqual(merged.banks, [2]);
  assert.deepEqual(merged.deckColors, ["#ccc", "#ddd", "#abc"]);
  assert.deepEqual(merged.decks, [[10, -60, -20, 42, 25, -20, 50.5], [10, 25, -20, 50.5, 60, -20, 54], [7, 25, 20, 33.6, 70, 20, 40]]);
  assert.deepEqual(merged.posts, [[0, -20, 48, 0.5, 10], [60, -20, 53, 0, 10]]);
  assert.equal(merged.hills, undefined);
});

test("matching road and deck endpoints meet across the ownership line", () => {
  const first = source([-100, -100, 0, 100], {
    roads: [[8, -90, 5, 90, 5]],
    decks: [[12, -90, 25, 10, 90, 25, 10]],
  });
  const second = source([-50, -100, 100, 100], {
    roads: [[8, -90, 6, 90, 6]],
    decks: [[12, -90, 26, 12, 90, 26, 12], [12, -90, 26, 40, 90, 26, 40]],
  });
  const merged = mergeGeometry([first, second], frame);
  assert.deepEqual(merged.roads[0].slice(-2), merged.roads[1].slice(1, 3));
  assert.deepEqual(merged.decks[0].slice(-3), merged.decks[1].slice(1, 4));
  assert.notDeepEqual(merged.decks[0].slice(-3), merged.decks[2].slice(1, 4));
  assert.deepEqual(merged.decks[1].slice(-3), [90, 26, 32]);
});

test("regional geometry keeps complete buildings, sections and authored landmarks", () => {
  const footprint = rectangle(-10, 0, 10, 10), tower = rectangle(30, 0, 40, 10);
  const part = (group, id, ring) => [40, 4, 2, 10, 0, 0, "", "", group, id, ...ring];
  const model = { id: "w3", name: "station", foot: 30, near: [210, 0], corners: [200, 30, 0, 20, 0, 20, 10, 200, 0], faces: [["#ccc", "plain", 0, 1, 2]] };
  const one = source([-100, -100, 40, 100], { buildings: [["w1", 20, ...footprint], ["w3", 20, ...tower]], parts: [part(8, "w1", footprint)] });
  const two = source([0, -100, 100, 100], { buildings: [["w1", 80, ...footprint]], parts: [part(8, "w1", footprint), part(8, "w2", tower), part(8, "w2", rectangle(38, 1, 43, 4))], models: [model] }, [0, 10 / (2 * METERS)]);
  const merged = mergeGeometry([one, two], frame);
  assert.deepEqual(merged.buildings, [["w1", 20, ...footprint]]);
  assert.deepEqual(merged.parts.map(row => row[9]), ["w1", "w2", "w2"]);
  assert.notEqual(merged.parts[0][8], merged.parts[1][8]);
  assert.equal(merged.parts[1][8], merged.parts[2][8]);
  assert.equal(merged.models.length, 1);
  assert.deepEqual(merged.models[0], { ...model, foot: 130, near: [260, 0], corners: [250, 130, 0, 20, 0, 20, 10, 200, 0] });
});

const getJSON = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const extent = (place, reach) => {
  const lat = reach / METERS, lon = lat / Math.cos(place.center[0] * Math.PI / 180);
  return [place.center[1] - lon, place.center[0] - lat, place.center[1] + lon, place.center[0] + lat];
};
const fixture = (dir, bounds) => {
  const scene = getJSON(`../../${dir}/scene.json`), place = getJSON(`../../${dir}/place.json`);
  return { scene, place, bounds: bounds ?? extent(place, scene.reach) };
};
const toWorld = (place, frame, [x, y]) => {
  const radians = Math.PI / 180, north = 2 * METERS;
  return [
    ((place.center[1] - frame.center[1]) * north + x / Math.cos(place.center[0] * radians)) * Math.cos(frame.center[0] * radians),
    (place.center[0] - frame.center[0]) * north + y,
  ];
};

test("the Bay connector retains both bridge decks and Oakland's distinct terrain datum", () => {
  const bridge = fixture("examples/bay/bridge", [-122.398, 37.776, -122.309, 37.84]);
  const sf = fixture("places/us/san-francisco"), oakland = fixture("places/us/oakland");
  const frame = { center: bridge.place.center, reach: 12000, low: -5 };
  const merged = mergeGeometry([bridge, sf, oakland], frame);
  assert.ok(merged.buildings.length > 30_000);
  assert.ok(merged.land.length > 0);
  assert.equal(merged.deckColors.length, merged.decks.length);
  assert.ok(merged.banks.every(i => Number.isInteger(i) && merged.decks[i]));
  assert.equal(merged.models.length, sf.scene.models.length);
  assert.equal(merged.tapers.length, sf.scene.tapers.length);
  assert.ok(!merged.parts.some((row) => row[9] === "w431972186" && row[0] >= 600));
  const ids = merged.buildings.filter(([id]) => id).map(([id]) => id);
  const count = (rows) => {
    const seen = new Map();
    for (const id of rows) seen.set(id, (seen.get(id) ?? 0) + 1);
    return seen;
  };
  const original = [bridge, sf, oakland].map(({ scene }) => count(scene.buildings.map(([id]) => id)));
  for (const [id, uses] of count(ids)) assert.ok(uses <= Math.max(...original.map((map) => map.get(id) ?? 0)));

  const hasDeck = ({ place, scene }, at, width) => {
    const [x, y] = toWorld(place, frame, at);
    const height = at[2] + 2 * ((scene.hills?.low ?? 0) - frame.low);
    assert.ok(merged.decks.some(([w, ...deck]) => w === width && deck.some((value, i) =>
      i % 3 === 0 && Math.abs(value - x) <= 0.05 && Math.abs(deck[i + 1] - y) <= 0.05 && Math.abs(deck[i + 2] - height) < 0.001)));
  };
  for (const bridgeWidth of [20, 23]) {
    const deck = bridge.scene.decks.find(([width, ...line]) =>
      width === bridgeWidth && line.some((x, i) => i % 3 === 0 && Math.abs(x) < 5_000 && Math.abs(line[i + 1]) < 4_500));
    assert.ok(deck, `connector must contain a ${bridgeWidth} m wide deck over the crossing`);
    const [width, ...line] = deck;
    const i = line.findIndex((x, i) => i % 3 === 0 && Math.abs(x) < 5_000 && Math.abs(line[i + 1]) < 4_500);
    hasDeck(bridge, line.slice(i, i + 3), width);
  }
  const [width, ...oaklandDeck] = oakland.scene.decks[0];
  hasDeck(oakland, oaklandDeck.slice(0, 3), width);
});
test("contributed sections keep the stable number that determines their footing", () => {
  const group = 1_000_123;
  const scene = source([-100,-100,100,100], { parts:[[40,4,0,0,0,0,"","",group,"w123",...rectangle(1,1,8,8)]] });
  assert.equal(mergeGeometry([scene],frame).parts[0][8],group);
});

test("a legacy deck keeps its original local color when moved into a regional frame", () => {
  const deck = [1, -9500, 3500, 110, -9400, 3600, 110];
  const survey = source([-11000,-11000,11000,11000], { decks:[deck] });
  const shifted = { ...frame, center: [0,-0.04], reach:12000 };
  assert.deepEqual(mergeGeometry([survey], shifted).deckColors, ["#b5452f"]);
  survey.scene.deckColors = [""];
  assert.deepEqual(mergeGeometry([survey], shifted).deckColors, [""]);
});
