import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createMotor } from "./motor.mjs";
import { makeRoute } from "./trip.mjs";

const route = makeRoute(JSON.parse(readFileSync(new URL("route.json", import.meta.url), "utf8")));
const run = (car, seconds, controls) => {
  for (let i = 0; i < seconds * 20; i++) car.step(0.05, controls);
  return car.snapshot();
};
const turn = (one, two) => (two - one + 540) % 360 - 180;
const bearing = (m) => {
  const [lat, lon] = route.at(m - 6), [nextLat, nextLon] = route.at(m + 6);
  return (Math.atan2((nextLon - lon) * Math.cos(lat * Math.PI / 180), nextLat - lat) * 180 / Math.PI + 360) % 360;
};

test("cruise drives the full Bay route once, slowing for bends and stopping at Oakland", () => {
  const car = createMotor(route), crossings = [4000, 8000, 12000], speedAt = [];
  assert.equal(Math.round(route.total), 14_893);
  let past = car.snapshot(), max = 0, turnSpeed;
  for (let frames = 0; frames < 2200 && !past.finished; frames++) {
    const next = car.step(0.25, { cruise: true });
    assert.ok(next.meters >= past.meters && next.meters <= route.total && Math.abs(next.offset) <= 3.35);
    assert.ok(Number.isFinite(next.heading) && next.at.every(Number.isFinite));
    for (const checkpoint of crossings) if (past.meters < checkpoint && next.meters >= checkpoint) speedAt.push(next.speed);
    if (past.meters < 160 && next.meters >= 160) turnSpeed = next.speed;
    max = Math.max(max, next.speed);
    past = next;
  }
  assert.ok(past.finished, `only reached ${past.meters} m`);
  assert.equal(past.meters, route.total);
  assert.equal(past.speed, 0);
  assert.deepEqual(past.at, route.at(route.total));
  assert.equal(speedAt.length, crossings.length);
  assert.ok(speedAt.every((speed) => speed > 0));
  assert.ok(max >= 43 && max <= 46, `cruise reached ${max} m/s`);
  assert.ok(turnSpeed < 16, `took the tight downtown turn at ${turnSpeed} m/s`);
  assert.deepEqual(car.step(0.25, { gas: true }), past);
});

test("manual and analog steering change lanes at speed and ease back to the route heading", () => {
  const car = createMotor(route);
  car.reset(4000);
  const cruise = run(car, 5, { cruise: true });
  assert.ok(cruise.speed > 35);
  assert.ok(run(car, 0.2, { gas: true, right: true }).wheel < 0);
  const right = run(car, 0.4, { gas: true, right: true });
  assert.ok(right.offset > 0.4);
  assert.ok(turn(bearing(right.meters), right.heading) > 0);
  const rail = run(car, 2, { gas: true, right: true });
  assert.ok(rail.offset >= 2 && rail.offset <= 3.35);
  assert.ok(rail.speed > 45, "gas boosts beyond cruise speed");
  assert.ok(run(car, 0.3, { cruise: true, left: 0.75 }).wheel > 0);
  const left = run(car, 1.7, { cruise: true, left: 0.75 });
  assert.ok(left.offset < rail.offset - 1.5);
  const released = run(car, 2, { cruise: true });
  assert.ok(Math.abs(turn(bearing(released.meters), released.heading)) < 1.5);
  assert.ok(Math.abs(released.wheel) < 0.05);
  assert.ok(Math.abs(released.offset) <= 3.35);
  const [lat, lon] = route.at(left.meters), [atLat, atLon] = left.at;
  assert.ok(Math.abs(Math.hypot((atLat - lat) * 111320, (atLon - lon) * 111320 * Math.cos(lat * Math.PI / 180)) - Math.abs(left.offset)) < 0.02);
});

test("release coasts, braking stops without reverse, and an explicit jump clears the car state", () => {
  const car = createMotor(route);
  car.reset(4000);
  const still = car.snapshot();
  assert.deepEqual(run(car, 1, {}), still);
  const driving = run(car, 3, { gas: true });
  const coasting = run(car, 0.5, {});
  assert.ok(coasting.speed < driving.speed && coasting.speed > 0 && coasting.meters > driving.meters);
  assert.ok(driving.speed - coasting.speed < 15, "releasing the gas does not step on the brake");
  let before = coasting.meters;
  for (let i = 0; i < 24; i++) {
    const next = car.step(0.25, { gas: true, brake: true });
    assert.ok(next.meters >= before && next.speed >= 0);
    before = next.meters;
  }
  const stopped = car.snapshot();
  assert.equal(stopped.speed, 0);
  assert.deepEqual(run(car, 2, { brake: true }), stopped);
  const moving = run(car, 1, { gas: true, left: true });
  assert.ok(moving.speed > 0 && moving.offset !== 0 && moving.wheel !== 0);
  const checkpoint = car.reset(10_000);
  assert.equal(checkpoint.meters, 10_000);
  assert.deepEqual(checkpoint.at, route.at(10_000));
  assert.deepEqual([checkpoint.speed, checkpoint.offset, checkpoint.steer, checkpoint.wheel, checkpoint.finished], [0, 0, 0, 0, false]);
  assert.deepEqual(car.snapshot(), checkpoint);
  assert.ok(car.step(0.25, { gas: 0.8 }).meters > 10_000);
});
