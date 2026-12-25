import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { worldOf } from "../../packages/opencities/src/engine/explore/collide.ts";
import { flatten } from "../../packages/opencities/src/engine/data.ts";
import { shareDecks } from "../scripts/shared-decks.mjs";

// Two unrelated places with different origins, sea levels, sampling and road directions.
const span = { places: ["a", "b"], from: [52, 1, 31], to: [52.001, 1, 34] };
function map(id, reverse = false) {
  const center = id === "a" ? [52, 1] : [52.02, 1.03], low = id === "a" ? 7 : -2;
  const flat = flatten(center);
  const line = (width, height) => [width, ...(reverse ? [1.5, 0.3, -0.5] : [-0.5, 0.1, 0.8, 1.5]).flatMap((t) =>
    [...flat([52 + t / 1000, 1]), 2 * (height + t * 3 - low)])];
  const scene = { hills: { low }, decks: [line(9, 41), line(1, 31), line(9, reverse ? 32 : 30)] };
  return { scene, apply: (spans = [span]) => shareDecks(id, scene, flat, spans), levels() {
    const world = worldOf([], () => 0, scene.decks);
    return (t) => { const [x, y] = flat([52 + t / 1000, 1]); return world.levels(x / 2, -y / 2).map((h) => h + low); };
  } };
}

test("two maps use one sloping deck at sea level, leaving the other deck and cables alone", () => {
  for (const m of [map("a"), map("b", true)]) {
    const before = structuredClone(m.scene.decks);
    assert.equal(m.apply(), true);
    const levels = m.levels();
    for (const t of [0.25, 0.5, 0.75]) assert.ok(Math.abs(levels(t)[0] - (31 + t * 3)) < 1e-8);
    assert.deepEqual(m.scene.decks.slice(0, 2), before.slice(0, 2));
    for (const i of [1, -3]) assert.deepEqual(m.scene.decks[2].slice(i, i === 1 ? 4 : undefined), before[2].slice(i, i === 1 ? 4 : undefined));
  }
});

test("no guesses about unrelated places, missing roads, double matches or bends", () => {
  const other = map("c"), before = structuredClone(other.scene);
  assert.equal(other.apply(), false);
  assert.deepEqual(other.scene, before);
  const m = map("a");
  assert.throws(() => m.apply([{ ...span, to: span.from }]), /invalid/i);
  assert.throws(() => m.apply([{ ...span, to: [52.001, 1.002, 34] }]), /found 0/);
  m.scene.decks.push([...m.scene.decks[2]]);
  assert.throws(() => m.apply(), /found 2/);
  m.scene.decks.pop();
  m.scene.decks[2][4] += 50;
  assert.throws(() => m.apply(), /found 0/);
});

test("don't move the bump to the approach by putting a shared point too close to another height", () => {
  const m = map("a");
  m.scene.decks[2][2] = -1;
  assert.throws(() => m.apply(), /steep/);
});

function surfaces() {
  const read = (file) => JSON.parse(readFileSync(new URL("../../" + file, import.meta.url)));
  const spans = read("examples/shared-decks.json"), links = read("examples/links.json"), maps = new Map();
  for (const id of new Set(spans.flatMap((s) => s.places))) {
    const folder = links[id] ?? "places/" + id, flat = flatten(read(folder + "/place.json").center);
    const scene = read(folder + "/scene.json"), low = scene.hills?.low ?? 0;
    shareDecks(id, scene, flat, spans);
    const world = worldOf([], () => 0, scene.decks);
    maps.set(id, (p, h) => {
      const [x, y] = flat(p);
      return world.bridge(x / 2, h - low, -y / 2) + low;
    });
  }
  return { spans, maps };
}

test("the actual driving surfaces agree across each shared stretch, including off center", () => {
  const { spans, maps } = surfaces();
  for (const { places, from, to } of spans) {
    const [x, y] = flatten(from)(to), length = Math.hypot(x, y), wide = 111320 * Math.cos(from[0] * Math.PI / 180);
    for (let i = 1; i < 20; i++) for (const side of [-2, 0, 2]) {
      const [lat, lon, h] = from.map((v, j) => v + (to[j] - v) * i / 20);
      const p = [lat + side * x / length / 111320, lon - side * y / length / wide];
      const [a, b] = places.map((id) => maps.get(id)(p, h));
      assert.ok(Math.abs(a - b) < 0.0001 && Math.abs(a - h) < 0.001, `${places} at ${p} expected ${h}, found ${a} and ${b}`);
    }
  }
});

test("a late map switch on foot still finds the same Ben Franklin Bridge surface", () => {
  const { maps } = surfaces();
  // Follow each carriageway through the travel test's 250 m allowance on
  // either side of the border. The short joins at the crest need close samples.
  for (const [lat, lon] of [[39.952879, -75.134360], [39.952979, -75.134337]]) {
    for (let cm = -25000; cm <= 25000; cm++) for (const side of [-2, 0, 2]) {
      const x = -75.1347 + cm / 100 / 85000, at = [lat - (x - lon) * 0.175 + side / 111320, x];
      const a = maps.get("us/philadelphia")(at, Infinity), b = maps.get("us/camden")(at, Infinity);
      assert.ok(Math.abs(a - b) < 0.0001, `at ${at} found ${a} and ${b}`);
    }
  }
});
