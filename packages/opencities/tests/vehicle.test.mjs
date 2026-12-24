import assert from "node:assert/strict";
import { test } from "node:test";
import { vehicleFrame } from "../src/engine/vehicle.ts";

const close = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-7, `${value} vs ${expected}`);
const driving = { at: [37.81, -122.365], heading: 0, height: -3.75, slope: 0, speed: 16, wheel: 0.2, dt: 0.02 };

test("the same geographic vehicle has continuous coordinates and the same chase pose in neighboring scenes", () => {
  const center = driving.at, other = [37.82, -122.36];
  const one = vehicleFrame(center, driving), two = vehicleFrame(other, driving);
  close(one.x, 0);
  close(one.z, 0);
  close(one.y, -3.75);
  close(two.x, -0.005 * 111320 * Math.cos(other[0] * Math.PI / 180));
  close(two.z, 0.01 * 111320);
  for (const [origin, x] of [[one, one.x], [two, two.x]]) {
    close(origin.eye[0] - x, 0);
    close(origin.eye[1] - origin.y, 2.5);
    close(origin.eye[2] - origin.z, 6.5);
    close(origin.heading, Math.PI);
  }
  const moved = vehicleFrame(center, { ...driving, at: [center[0], center[1] + 0.0000002] });
  assert.ok(moved.x > 0.01 && moved.x < 0.03);
});

test("the coupe follows compass heading and road grade, including under a deck", () => {
  const frame = vehicleFrame(driving.at, { ...driving, heading: 90, slope: -0.1, height: 11 });
  close(frame.heading, Math.PI / 2);
  close(frame.facing, -Math.PI / 2);
  close(frame.slope, Math.atan(-0.1));
  close(frame.eye[0], -6.5);
  close(frame.eye[1], 11 + 2.5 + 0.65);
  close(frame.eye[2], 0);
  assert.ok(frame.look[0] > frame.x);
  const reverse = vehicleFrame(driving.at, { ...driving, heading: 90, speed: -4 });
  close(reverse.heading, frame.heading);
  close(reverse.facing, frame.facing + Math.PI);
});
