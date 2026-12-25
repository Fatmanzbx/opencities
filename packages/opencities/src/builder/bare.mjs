// Takes tall buildings out of world ground heights, for cities whose government doesn't publish the bare ground.
import { ringsOf } from "./areas.mjs";
import { area, inside, METERS } from "./geo.mjs";
import { LEVEL, number } from "./sections.mjs";

/** Satellites see roofs, and blur them over the streets beside them. The taller the building, the further its false hill reaches. */
const TALL = 12, NEAR = [70, 190], reachOf = (m) => 30 + m * 0.5;

/** Where tall buildings stand, as [longitude, latitude, height] along their walls and in their middle. Sections count too, because the map often gives a tower's own outline only the height of its base. `least` is how tall a building must be to count, in meters. */
export function tallSpots(list, least = TALL) {
  return list.flatMap((b) => {
    const t = b.tags ?? {}, m = Math.max(number(t.height) || 0, (number(t["building:levels"]) || 0) * LEVEL);
    if (m < least) return [];
    const line = (b.geometry ?? b.members?.filter((q) => q.role !== "inner").flatMap((q) => q.geometry ?? []) ?? []).filter(Boolean);
    if (!line.length) return [];
    const mid = ["lon", "lat"].map((k) => line.reduce((s, p) => s + p[k], 0) / line.length);
    return [[...mid, m], ...line.map((p) => [p.lon, p.lat, m])];
  });
}

/** Outlines of lakes, reservoirs and wide rivers of 10 hectares or more, as [longitude, latitude] corners. */
export function wideWater(list, [lat0]) {
  const kx = METERS * Math.cos((lat0 * Math.PI) / 180);
  return list.filter((e) => e.tags?.natural === "water").flatMap((e) => (e.geometry ? [e.geometry.map((p) => [p.lon, p.lat])] : ringsOf(e.members ?? []))).filter((r) => r.length > 3 && Math.abs(area(r.map(([x, y]) => [x * kx * 2, y * METERS * 2]))) > 100_000);
}

/** Water lies level, but its measured heights are bumpy and pick up the towers on its shore. Each outline takes a height from its lower parts, and outlines that touch, such as a river and its bay, share the lowest. */
export function levelWater(up, across, half, [lat0, lon0], outlines) {
  const cell = (2 * half) / (across - 1), kx = METERS * Math.cos((lat0 * Math.PI) / 180), out = Array.from(up), pools = [];
  for (const ring of outlines) {
    const in_ = [], xs = ring.map((p) => ((p[0] - lon0) * kx + half) / cell), ys = ring.map((p) => (half - (p[1] - lat0) * METERS) / cell);
    for (let j = Math.max(0, Math.ceil(Math.min(...ys))); j <= Math.min(across - 1, Math.max(...ys)); j++) for (let i = Math.max(0, Math.ceil(Math.min(...xs))); i <= Math.min(across - 1, Math.max(...xs)); i++) if (inside([lon0 + (i * cell - half) / kx, lat0 + (half - j * cell) / METERS], ring)) in_.push(j * across + i);
    if (in_.length < 20) continue;
    pools.push({ in_, corners: new Set(ring.map(String)), level: in_.map((k) => up[k]).sort((a, b) => a - b)[in_.length >> 2] });
  }
  const touching = pools.flatMap((a, i) => pools.slice(i + 1).filter((b) => [...a.corners].some((c) => b.corners.has(c))).map((b) => [a, b]));
  for (let again = true; again; ) { again = false; for (const [a, b] of touching) if (a.level !== b.level) { a.level = b.level = Math.min(a.level, b.level); again = true; } }
  for (const { in_, level } of pools) for (const k of in_) out[k] = level;
  return out;
}

/** One pass over a square grid with the lowest, highest or average of the known heights around each spot. */
function pass(up, across, r, pick) {
  return up.map((_, k) => {
    const i = k % across, j = Math.floor(k / across), near = [];
    for (let b = Math.max(0, j - r); b <= Math.min(across - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(across - 1, i + r); a++) { const v = up[b * across + a]; if (v !== null) near.push(v); }
    return near.length ? pick(near) : null;
  });
}

/** Ground heights without the false hills under tall buildings. Heights near one are dropped and filled in from the open ground around, and anything narrower than about 160 m is taken for buildings or noise. Real hills are wider, and those without towers keep their own heights. */
export function bareGround(up, across, half, [lat0, lon0], spots) {
  const cell = (2 * half) / (across - 1), kx = METERS * Math.cos((lat0 * Math.PI) / 180), seen = Array.from(up), trust = new Float32Array(across * across).fill(1);
  for (const [lon, lat, m] of spots) {
    const x = ((lon - lon0) * kx + half) / cell, y = (half - (lat - lat0) * METERS) / cell, r = reachOf(m) / cell;
    for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(across - 1, y + r); j++) for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(across - 1, x + r); i++) if (Math.hypot(i - x, j - y) <= r) seen[j * across + i] = null;
    // Further than this from any tall building, such as on a wooded hill, the world's own heights are right.
    const far = NEAR[1] / cell;
    for (let j = Math.max(0, Math.ceil(y - far)); j <= Math.min(across - 1, y + far); j++) for (let i = Math.max(0, Math.ceil(x - far)); i <= Math.min(across - 1, x + far); i++) { const k = j * across + i, d = Math.min(1, Math.max(0, (Math.hypot(i - x, j - y) * cell - NEAR[0]) / (NEAR[1] - NEAR[0]))); if (d < trust[k]) trust[k] = d; }
  }
  const r = Math.max(1, Math.round(80 / cell)), low = (n) => Math.min(...n), high = (n) => Math.max(...n), middle = (n) => n.reduce((s, v) => s + v, 0) / n.length;
  const open = pass(pass(seen, across, r, low), across, r, high).map((v, k) => (seen[k] === null ? null : v));
  // Holes are filled from their edges inward, a ring at a time, then evened out.
  let full = open;
  while (full.includes(null)) { const next = pass(full, across, 1, middle); if (next.every((v) => v === null)) return Array.from(up); full = full.map((v, k) => v ?? next[k]); }
  for (let n = 0; n < 60; n++) { const soft = pass(full, across, 1, middle); full = full.map((v, k) => (open[k] === null ? soft[k] : v)); }
  return pass(full, across, 1, middle).map((v, k) => v + (up[k] - v) * trust[k]);
}
