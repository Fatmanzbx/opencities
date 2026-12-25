import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { signalsNear } from "../src/engine/explore/posts.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { copyTraffic, drivesLeft, joined, lanesOf, lightAt, moveCars, ROUND, stopsOf } from "../src/engine/traffic.ts";

const car = (at, speed, total = 400) => ({ points: [], lengths: [total], total, at, speed, now: Math.abs(speed), route: 0 });
test("pieces of a street become one, and side streets stay apart", () => {
  const all = joined([[9, 0, 0, 10, 0], [9, 20, 0, 10, 0], [9, 10, 0, 10, 30], [6, 20, 0, 30, 0]]);
  assert.equal(all.length, 3);
  assert.deepEqual([...all[0].slice(1)].filter((_, i) => i % 2 === 0).sort((a, b) => a - b), [0, 10, 20]);
});
test("no street is lost or used twice", () => {
  const roads = JSON.parse(readFileSync(new URL("../../../places/gb/london/scene.json", import.meta.url))).roads.filter((r) => r[0] >= 9), long = (list) => list.reduce((sum, [, ...l]) => { for (let i = 2; i < l.length; i += 2) sum += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return sum; }, 0), all = joined(roads);
  assert.ok(Math.abs(long(all) - long(roads)) < 1); assert.ok(all.length < roads.length * 0.7, `${all.length} of ${roads.length}`);
});
test("one street waits while the other goes", () => { for (let t = 0; t < ROUND; t += 0.5) assert.ok(lightAt(t, true) === "red" || lightAt(t, false) === "red", `${t}`); });
test("cars stop at red, wait behind each other, and go at green", () => {
  const stops = stopsOf([{ at: 200, half: 6, first: true }], 400), cars = [car(100, 14), car(80, 15)], lanes = lanesOf(cars), rules = { stops: [stops], round: { value: 15 } };
  assert.deepEqual(stops.map((s) => s.at), [186, 214]);
  for (let i = 0; i < 12 * 60; i++) moveCars(cars, 1 / 60, rules, lanes);
  assert.ok(cars[0].at > 180 && cars[0].at <= 186 && cars[0].now < 0.3, `${cars[0].at} ${cars[0].now}`);
  assert.ok(cars[0].at - cars[1].at > 5 && cars[0].at - cars[1].at < 9, `${cars[0].at - cars[1].at}`);
  rules.round.value = 1;
  for (let i = 0; i < 5 * 60; i++) moveCars(cars, 1 / 60, rules, lanes);
  assert.ok(cars[0].at > 215 && cars[1].at > 205, `${cars[0].at} ${cars[1].at}`);
});
test("the other way stops on the other side, also when the computer is slow", () => {
  const cars = [car(300, -14)], rules = { stops: [stopsOf([{ at: 200, half: 6, first: true }], 400)], round: { value: 15 } };
  for (let i = 0; i < 12 * 20; i++) moveCars(cars, 1 / 20, rules, lanesOf(cars));
  assert.ok(cars[0].at >= 214 && cars[0].at < 220, `${cars[0].at}`);
});
test("crossings close together are one", () => assert.equal(stopsOf([{ at: 100, half: 5, first: true }, { at: 116, half: 5, first: true }], 400).length, 2));
test("London drives on the left, with its lights there too", () => {
  assert.ok(drivesLeft("gb/london") && !drivesLeft("us/boston") && !drivesLeft("ca/vancouver"));
  for (const s of signalsNear(roadsOf([[12, -400, 0, 400, 0], [12, 0, -400, 0, 400]]), 0, 0, 100, true)) assert.ok(s.x * Math.cos(s.turn) - s.z * Math.sin(s.turn) < 0);
});

test("another view of the same roads picks up every car, including a stopped one and one going back", () => {
  const source = [{ ...car(175, 14), now: 0 }, { ...car(200, -10), now: 8 }];
  const cars = [car(5, 14), car(25, -10)];
  assert.ok(copyTraffic(cars, source));
  assert.deepEqual(cars, source);
  moveCars(cars, 0.1, null, []);
  assert.ok(cars[0].at > 175 && cars[1].at < 200);
  assert.equal(source[0].at, 175);
  assert.equal(source[1].at, 200);
});

test("a different set of roads never receives half the traffic", () => {
  const cars = [car(0, 14), { ...car(0, 12), points: [{ x: 0, y: 0 }, { x: 0, y: 400 }] }];
  const source = [car(20, 14), { ...car(40, 12), points: [{ x: 0, y: 0 }, { x: 400, y: 0 }] }];
  assert.equal(copyTraffic(cars, source.slice(0, 1)), false);
  assert.equal(copyTraffic(cars, source), false);
  assert.deepEqual(cars.map((c) => c.at), [0, 0]);
});
