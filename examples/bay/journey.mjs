const METERS = 111_320, EDGE_RESERVE = 500;

const wrap = (degrees) => ((degrees + 180) % 360 + 360) % 360 - 180;
const longitudeScale = (lat) => METERS * Math.cos(lat * Math.PI / 180);
export const clamp = (value, high) => Math.max(0, Math.min(high, value));

function clearance(area, at) {
  const [lat, lon] = area.center;
  return area.reach - Math.max(Math.abs(at[0] - lat) * METERS, Math.abs(wrap(at[1] - lon)) * longitudeScale(lat));
}

export const covers = (area, at) => clearance(area, at) >= 0;

/** Stop short of a missing neighbor's edge, without stranding someone already closer to it. */
export function canAdvance(area, from, to, handoffWaiting) {
  const reserve = handoffWaiting ? Math.min(EDGE_RESERVE, Math.max(0, clearance(area, from))) : 0;
  return clearance(area, to) >= reserve;
}

export function makeRoute(points) {
  let total = 0;
  const legs = [];
  for (let i = 1; i < points.length; i++) {
    const [lat, lon] = points[i - 1], [nextLat, nextLon] = points[i];
    const north = nextLat - lat, east = wrap(nextLon - lon), scale = longitudeScale((lat + nextLat) / 2);
    const dy = north * METERS, dx = east * scale, length = Math.hypot(dx, dy);
    if (length > 0) {
      legs.push({ lat, lon, north, east, dx, dy, scale, length, start: total });
      total += length;
    }
  }
  if (!total) throw new Error("The route needs two different points.");
  return {
    total,
    at(meters) {
      if (meters <= 0) return [...points[0]];
      if (meters >= total) return [...points.at(-1)];
      const leg = legs.find((l) => meters <= l.start + l.length);
      const t = (meters - leg.start) / leg.length;
      return [leg.lat + leg.north * t, wrap(leg.lon + leg.east * t)];
    },
    closest([lat, lon]) {
      let best = Infinity, meters = 0;
      for (const leg of legs) {
        const x = wrap(lon - leg.lon) * leg.scale, y = (lat - leg.lat) * METERS;
        const t = clamp((x * leg.dx + y * leg.dy) / (leg.length ** 2), 1);
        const away = Math.hypot(x - leg.dx * t, y - leg.dy * t);
        if (away < best) { best = away; meters = leg.start + leg.length * t; }
      }
      return meters;
    },
  };
}

export function cameraFor(route, meters, bridge) {
  const side = meters < bridge ? bridge : route.total - bridge;
  const t = side > 0 ? clamp(Math.abs(meters - bridge) / side, 1) : 0;
  return { at: route.at(meters), facing: 45, rise: 0.55, distance: 620 + 230 * t * t * (3 - 2 * t), height: 38 };
}
