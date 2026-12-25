// Sigismund's Column on Castle Square in Warsaw: steps, a stone pedestal with bronze plates and eagles, a granite shaft, and the king with a cross and a saber.
// The steps, widths and the 22 m of height follow OpenStreetMap. The rest is drawn by eye from openly licensed photos. In meters, y up, the king faces +z, which is south.
//   node site/scripts/art/sigismund.mjs sigismund.glb
import { writeFileSync } from "node:fs";
import { abs, ball, box, cos, cut, egg, hypot, join, lighten, max, mesh, min, PI, rod, sin, step } from "./sculpt.mjs";
import { glb, rect, round, shape } from "./tools.mjs";

const EAST = 162.08, NORTH = 807.38;
const BRONZE = "metal #45443c", STONE = "stone #b9ab98", STEP = "stone #8b8782", SHAFT = "stone #c9b79c", GREY = "stone #a39b90", FEET = 18;
const s = shape();
// Steps: a square with a round bay on each side.
const STEPS = [[-2.9, 3.2], [-3, 1.8], [-3.4, 1.4], [-3.7, 0.8], [-3.8, 0.2], [-3.7, -0.5], [-3.5, -1.1], [-3.1, -1.5], [-3.2, -2.9], [-1.8, -3], [-1.4, -3.3], [-1, -3.6], [-0.3, -3.8], [0.4, -3.8], [1, -3.5], [1.5, -3.2], [3, -3.2], [3, -1.8], [3.5, -1.3], [3.7, -0.7], [3.8, -0.1], [3.8, 0.5], [3.5, 1], [3.2, 1.5], [3.3, 2.9], [1.9, 2.9], [1.4, 3.4], [0.8, 3.7], [0.2, 3.8], [-0.4, 3.7], [-0.9, 3.5], [-1.4, 3.1]];
for (const [i, k] of [1, 0.88, 0.77, 0.65].entries()) s.skin(STEP, [i ? i * 0.18 - 0.02 : -0.5, (i + 1) * 0.18].map((y) => STEPS.map(([e, n]) => [e * k, y, -n * k])));
const square = (m, list) => s.skin(m, list.map(([w, y]) => rect(0, 0, w, w, y)), { base: true });
square(GREY, [[2.7, 0.6], [2.62, 1.0], [2.45, 1.1], [2.3, 2.15], [2.36, 2.25], [2.2, 2.4]]);
square(STONE, [[1.95, 2.35], [1.9, 5.0]]); square(GREY, [[2.0, 4.95], [2.3, 5.1], [2.45, 5.3], [2.2, 5.4]]);
for (let i = 0; i < 4; i++) {
  const a = (i * PI) / 2, turn = ([x, y, z]) => [x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a)], plate = (m, w, y0, y1, d) => s.quad(m, ...[[-w, y0, d], [w, y0, d], [w, y1, d], [-w, y1, d]].map(turn));
  plate(BRONZE, 0.66, 2.65, 4.75, 1.0); plate("metal #35342e", 0.56, 2.78, 4.62, 1.015);
}
s.skin(BRONZE, [round(1.0, 5.35, 24), round(1.02, 5.55, 24), round(0.8, 5.75, 24), round(0.72, 5.95, 24)]);
s.skin(SHAFT, [round(0.68, 5.9, 32), round(0.63, 6.05, 32), round(0.62, 8.5, 32), round(0.54, 13.35, 32), round(0.6, 13.42, 32), round(0.6, 13.55, 32)]);
// The capital: a bell with two rows of leaves and four scrolls.
s.skin(BRONZE, [round(0.55, 13.5, 24), round(0.58, 14.2, 24), round(0.78, 14.7, 24)]);
for (const [n, y, h, r, off] of [[8, 13.55, 0.55, 0.6, 0], [8, 13.85, 0.6, 0.64, 0.5], [4, 14.2, 0.6, 0.86, 0.5]]) for (let i = 0; i < n; i++) { const a = ((i + off) / n) * 2 * PI, p = (q, w, yy) => [cos(a) * q - sin(a) * w, yy, sin(a) * q + cos(a) * w]; s.skin(BRONZE, [[r, y, 0.17], [r + 0.08, y + h * 0.75, 0.17], [r + 0.24, y + h, 0.1]].map(([q, yy, w]) => [p(q, -w, yy), p(q - 0.1, -w, yy), p(q - 0.1, w, yy), p(q, w, yy)]), { base: true }); }
square(BRONZE, [[1.5, 14.75], [1.62, 14.88]]); square(GREY, [[1.2, 14.86], [1.3, 15.3], [1.75, 15.45], [1.8, 15.75], [2.5, 15.95], [2.6, 16.3], [3.15, 16.55], [3.25, 16.78]]);
square(STONE, [[0.98, 16.75], [0.95, 17.6]]); square(GREY, [[1.1, 17.55], [1.35, 17.72], [1.35, FEET]]);

// The king, 2.7 m from his boots to the crown.
const king = (x, y, z) => {
  let d = join(egg(x, y - 1.55, z, 0.3, 0.42, 0.23), egg(x, y - 1.15, z, 0.27, 0.3, 0.22), 0.1);
  d = join(d, rod(x, y, z, [-0.14, 1.05, 0], [-0.2, 0.55, 0.12], 0.15, 0.11), 0.06); d = join(d, rod(x, y, z, [-0.2, 0.55, 0.12], [-0.22, 0.08, 0.02], 0.105, 0.075), 0.04); d = join(d, rod(x, y, z, [0.14, 1.05, 0], [0.16, 0.08, 0], 0.15, 0.08), 0.06);
  for (const q of [-0.23, 0.17]) d = join(d, egg(x - q, y - 0.05, z - 0.09, 0.08, 0.06, 0.17), 0.03);
  d = join(d, rod(x, y, z, [-0.27, 1.8, 0], [-0.55, 1.4, 0.08], 0.13, 0.09), 0.05); d = join(d, rod(x, y, z, [-0.55, 1.4, 0.08], [-0.72, 1.2, 0.3], 0.085, 0.065), 0.04);
  d = join(d, rod(x, y, z, [0.27, 1.82, 0], [0.55, 1.75, 0.12], 0.13, 0.09), 0.05); d = join(d, rod(x, y, z, [0.55, 1.75, 0.12], [0.62, 2.12, 0.22], 0.085, 0.06), 0.04);
  // A long cloak hangs from the shoulders, open in front.
  const wide = 0.42 + 0.16 * step(1.9, 0.5, y), fold = 0.03 * sin(x * 22) * step(1.8, 0.9, y);
  const cloak = max(abs(hypot(x / wide, (z + 0.02) / 0.34) - 1) * 0.3 - 0.045 - fold * 0.5, max(abs(y - 1.12) - 0.86, z - 0.06 + 0.1 * abs(x))); d = join(d, cloak * 0.8, 0.05);
  d = join(d, egg(x, y - 1.9, z + 0.01, 0.36, 0.13, 0.24), 0.05);
  d = join(d, rod(x, y, z, [0, 1.95, 0], [0, 2.2, 0.02], 0.09), 0.03); d = join(d, egg(x, y - 2.3, z - 0.02, 0.125, 0.165, 0.145), 0.03); d = join(d, egg(x, y - 2.13, z - 0.11, 0.075, 0.13, 0.06), 0.03);
  d = min(d, cut(egg(x, y - 2.45, z, 0.16, 0.17, 0.16), y - 2.42, 0.01)); d = min(d, ball(x, y - 2.66, z, 0.04));
  const lean = (y - 1.4) * 0.03; d = min(d, box(x - 0.66 - lean, y - 1.95, z - 0.26, 0.055, 1.95, 0.04, 0.01)); d = min(d, box(x - 0.72, y - 3.35, z - 0.26, 0.4, 0.06, 0.04, 0.01));
  const t = max(0, min(1, (y - 0.75) / 1.25)); d = min(d, box(x + 0.67 + 0.2 * sin(t * PI) - 0.1, y - 1.4, z - 0.34, 0.03, 0.62, 0.015, 0.005) * 0.8);
  return min(d, box(x, y + 0.01, z, 0.55, 0.05, 0.45, 0.01));
};

if (process.argv[2] === "--at") console.log(`${(52.24 + NORTH / 111320).toFixed(6)}, ${(21.011 + EAST / (111320 * cos((52.24 * PI) / 180))).toFixed(6)}`);
else {
  const m = mesh(king, [-1.15, -0.06, -0.6, 1.25, 4, 0.75], 0.021, 0.008), light = await lighten({ ...m, name: "bronze", color: Array.from({ length: m.position.length / 3 }, () => [1, 1, 1]) }, 0.004), own = "metal #4a4a42", pos = [], nor = [];
  for (const i of light.index) for (let k = 0; k < 3; k++) { pos.push(light.position[i * 3 + k] + (k === 1 ? FEET : 0)); nor.push(light.normal[i * 3 + k]); }
  s.sets.set(own, pos); s.normals = new Map([[own, nor]]);
  const file = process.argv[2] ?? "sigismund.glb"; writeFileSync(file, glb(s));
  let n = 0, high = 0; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) high = max(high, p[i]); }
  console.log(`${file}: ${Math.round(n)} triangles, ${high.toFixed(1)} m tall`);
}
