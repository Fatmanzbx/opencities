import { driveOf } from "../../packages/opencities/src/engine/explore/drive.ts";

const METERS = 111_320, RAD = Math.PI / 180, ROAD_HALF = 4.5, LANE_LIMIT = 3.35;
const CRUISE = 45, BOOST = 75, MAX_STEP = 1 / 60, SAMPLE = 8;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const wrap = (value) => ((value % 360) + 360) % 360;
const longitudeScale = (lat) => METERS * Math.cos(lat * RAD);
const turn = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

function tangent(route, meters) {
  const [lat, lon] = route.at(meters - 6), [aheadLat, aheadLon] = route.at(meters + 6);
  const east = (wrap(aheadLon - lon + 180) - 180) * longitudeScale((lat + aheadLat) / 2);
  return Math.atan2(east, (aheadLat - lat) * METERS);
}

/** Whole-route simulation in meters. +z follows the road and -x is the driver's right. */
export function createMotor(route) {
  const car = { x: 0, y: 0, z: 0 }, zero = () => 0;
  const drive = driveOf({
    ground: zero, floor: zero, bridge: zero,
    push(point, radius) {
      const edge = Math.min(LANE_LIMIT, ROAD_HALF - radius), x = clamp(point.x, -edge, edge);
      if (x === point.x) return false;
      point.x = x;
      return true;
    },
  });
  let heading = 0, steer = 0;
  const samples = Math.ceil(route.total / SAMPLE), gap = route.total / samples;
  const bearings = Array.from({ length: samples + 1 }, (_, i) => tangent(route, i * gap));
  // Bound lateral acceleration in bends. Work backward so the car brakes before reaching them.
  const speeds = bearings.map((h, i) => {
    const bend = Math.max(Math.abs(turn(h - (bearings[i - 1] ?? h))), Math.abs(turn((bearings[i + 1] ?? h) - h)));
    return Math.min(BOOST, Math.sqrt(4 * gap / Math.max(bend, 0.001)));
  });
  speeds[samples] = 0;
  for (let i = samples - 1; i >= 0; i--) speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[i + 1] ** 2 + 2 * 10 * gap));

  const snapshot = () => {
    const meters = car.z, offset = -car.x || 0, bearing = tangent(route, meters), at = route.at(meters);
    if (offset) {
      at[1] = wrap(at[1] + Math.cos(bearing) * offset / longitudeScale(at[0]) + 180) - 180;
      at[0] -= Math.sin(bearing) * offset / METERS;
    }
    return { meters, speed: Math.hypot(drive.along(0), drive.along(Math.PI / 2)), offset, steer, wheel: drive.wheel, heading: wrap((bearing - heading) / RAD), at, finished: meters >= route.total };
  };

  function step(dt, { gas = 0, brake = false, left = 0, right = 0, cruise = false } = {}) {
    if (!Number.isFinite(dt) || dt <= 0 || car.z >= route.total) return snapshot();
    const throttle = clamp(Number(gas) || 0, 0, 1), side = clamp(Number(right) - Number(left) || 0, -1, 1);
    const steps = Math.ceil(dt / MAX_STEP), slice = dt / steps;
    for (let i = 0; i < steps && car.z < route.total; i++) {
      const from = car.z, speed = Math.max(0, drive.along(0)), index = Math.min(samples - 1, Math.floor(from / gap));
      const blend = (from - index * gap) / gap, planned = speeds[index] * (1 - blend) + speeds[index + 1] * blend;
      const limit = Math.min(cruise && !throttle ? CRUISE : BOOST, Math.max(1, planned));
      const throttleOrCruise = throttle || Number(cruise);
      const pedal = brake ? (speed > 0 ? -1 : 0) : clamp((limit - speed) / 5, -1, throttleOrCruise);
      const clearance = LANE_LIMIT + (side > 0 ? car.x : -car.x), intent = side * clamp(clearance / 1.2, 0, 1);
      const desired = -intent * Math.min(0.35, 3.1 / Math.max(1, speed));
      steer = clamp((heading - desired) * 3 + drive.wheel, -1, 1);
      heading = drive.step(car, heading, slice, { gas: pedal, steer, boost: Boolean(throttle), air: false });
      if (car.z >= route.total || car.z < from || drive.along(0) < 0) {
        car.z = clamp(car.z, from, route.total);
        drive.set(0, heading);
      }
    }
    return snapshot();
  }

  return {
    step, snapshot,
    reset(meters = 0) {
      car.x = 0; car.z = clamp(Number.isFinite(meters) ? meters : 0, 0, route.total);
      steer = heading = 0;
      drive.set(0, 0);
      // Center the wheels in the same drive instance. There is no movement at zero speed.
      drive.step(car, 0, 1 / 7, { gas: 0, steer: 0, boost: false, air: false });
      return snapshot();
    },
  };
}
