// The Sydney Opera House as simple sections: a podium with steps, and each shell as a few flat facets.
// It is deliberately basic. The building's shape is a registered trademark, so there is no detailed model of it. See BUILDING.md.
// Run with: node site/scripts/art/sydney.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const { cos, sin, PI, min, max, atan2, round } = Math;
const FROM = [-33.8569, 151.2151], KX = 111320 * cos((FROM[0] * PI) / 180);
/** Meters east and north of the middle, as [latitude, longitude]. */
const spot = ([x, y]) => [FROM[0] + y / 111320, FROM[1] + x / KX].map((v) => round(v * 1e7) / 1e7);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const TILE = "#ebe6da", GLASS = "#5d5549", STONE = "#b79f8b", PODIUM = 11;
const sections = [];
/** One flat facet with everything under it filled in, from three corners of [east, north, height]. A fourth corner only widens the outline. */
function facet([a, b, c, d], base = PODIUM, wall = GLASS) {
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), area = u[0] * w[1] - u[1] * w[0];
  if (Math.abs(area) < 0.1) return;
  const heights = [a[2], b[2], c[2]], top = max(...heights), low = min(...heights);
  // How the facet's height changes to the east and to the north. It faces the other way.
  const gx = (u[2] * w[1] - w[2] * u[1]) / area, gy = (w[2] * u[0] - u[2] * w[0]) / area;
  const n = (v) => round(v * 100) / 100;
  sections.push({ outline: [a, b, c, ...(d ? [d] : [])].map(spot), base: n(base), top: n(top), roof: "slope", roofHeight: n(min(top - base, top - low)), slopeToward: (round((atan2(-gx, -gy) * 180) / PI) + 360) % 360, wall, roofColor: TILE, windows: "none" });
}

/** A shell opens at `front`, comes down to a foot on each side, and closes at `back`. The glass in its mouth stands a little way in, under a white rim. */
function shell({ front, feet, back, top }) {
  const PARTS = 3, low = PODIUM + 1, rear = PODIUM + (top - PODIUM) * 0.16, RIM = 0.86, RIMS = 9;
  const ridgeAt = (t) => [...mix(back, front, t), rear + (top - rear) * (sin(t * 1.25) / sin(1.25))];
  for (const foot of feet) {
    // `s` runs from the foot up to the ridge, along a rib.
    const at = (t, s) => { const r = ridgeAt(t); return [...mix(foot, r.slice(0, 2), s), low + (r[2] - low) * (sin(s * 1.35) / sin(1.35))]; };
    for (let i = 0; i < PARTS; i++) { const [t, u] = [i, i + 1].map((k) => (k / PARTS) * RIM); facet([at(0, 0), at(t, 0.5), at(u, 0.5)]); facet([at(t, 0.5), at(t, 1), at(u, 1)]); facet([at(t, 0.5), at(u, 1), at(u, 0.5)]); }
    for (let i = 0; i < RIMS; i++) {
      const [s, v] = [i / RIMS, (i + 1) / RIMS], [a, b, c, d] = [at(RIM, s), at(1, s), at(1, v), at(RIM, v)];
      facet(i ? [a, b, c, d] : [a, c, d], i ? max(PODIUM, a[2] - 2.5) : PODIUM, TILE);
    }
  }
}

// The podium, from the outline on the map. Its south side is a wide flight of steps.
const plain = (outline, top, more = {}) => sections.push({ outline: outline.map(spot), top, wall: STONE, roofColor: "#bfa994", windows: "none", ...more });
plain([[-55, -66], [-61, -88], [39, -87], [43, -72], [57, -12], [66, 1], [73, 30], [66, 36], [52, 43], [38, 45], [20, 49], [18, 60], [-1, 65], [-20, 66], [-37, 62], [-41, 43], [-36, 42], [-41, 24], [-38, 9], [-41, -5], [-50, -45]], PODIUM);
plain([[-62, -95], [-27, -103], [22, -115], [27, -92], [39, -87], [-61, -88]], PODIUM, { roof: "slope", roofHeight: PODIUM - 1, slopeToward: 172 });
// The Concert Hall, the Joan Sutherland Theatre and the restaurant.
[
  { front: [-10.5, 21], feet: [[-36, 4], [14, 2]], back: [-11.5, -22], top: 65 },
  { front: [-10, 39], feet: [[-38, 24], [17, 22]], back: [-10.5, 15], top: 52 },
  { front: [-9, 63], feet: [[-33.5, 45], [14.5, 42]], back: [-10, 37], top: 37 },
  { front: [-13.5, -61], feet: [[-28, -43], [2.5, -44]], back: [-12, -23], top: 43 },
  { front: [43.5, 9], feet: [[56, -11], [21, 5]], back: [29.5, -23], top: 52 },
  { front: [49.5, 22], feet: [[64, 3], [26, 20]], back: [43, 5], top: 42 },
  { front: [57.5, 39], feet: [[69, 17], [33.5, 32]], back: [49.5, 20], top: 30 },
  { front: [17.5, -50], feet: [[33.5, -43], [12.5, -37]], back: [29.5, -23], top: 36 },
  { front: [-43.5, -91], feet: [[-26, -75.5], [-52, -69]], back: [-37, -64], top: 26 },
  { front: [-33.5, -49], feet: [[-46.5, -58], [-25, -62.5]], back: [-37, -64], top: 23 },
].forEach(shell);
// The low roofs that close the gaps between the shells facing north and south.
for (const ring of [[[-33, -20], [-31, -28], [-13, -26], [5, -28], [10, -22], [9, -8], [-32, -8]], [[15, -17], [15, -28], [33, -34], [43, -29], [48, -20], [20, -6]]]) sections.push({ outline: ring.map(spot), base: PODIUM, top: 19, wall: GLASS, roofColor: TILE, windows: "none" });

const wiki = "https://en.wikipedia.org/wiki/Sydney_Opera_House", fact = (value) => ({ value, source: wiki, checked: "2026-12-24" });
mkdirSync("places/au/sydney/buildings", { recursive: true });
writeFileSync("places/au/sydney/buildings/r9596872.json", JSON.stringify({
  id: "r9596872", name: "Sydney Opera House", by: "william-wei-zhu",
  facts: { height: fact(65), year: fact("1973"), architect: fact("Jørn Utzon, completed by a team led by Peter Hall"), use: fact("Performing arts center"), material: fact("Glossy white and matte cream roof tiles") },
  shapeSources: ["https://www.openstreetmap.org/relation/9596872", "https://www.openstreetmap.org/relation/9596878", wiki],
  notes: "A simple shape on purpose. The outline and the feet of the shells follow OpenStreetMap. Only the highest point is a published height. The page also gives 67 m above the sea. The heights of the other shells and the podium, the flat facets and the colors are estimated.",
  sections,
}, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, "[$1, $2]") + "\n");
console.log(`${sections.length} sections`);
