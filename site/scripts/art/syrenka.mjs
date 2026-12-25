// The Warsaw Mermaid in the Old Town Market Square: a bronze mermaid with a sword and a shield, on a stone block in a shallow round basin.
// Drawn by eye from openly licensed photos on Wikimedia Commons, so the pose and the sizes are estimates. In meters, y up, facing +z.
//   node site/scripts/art/syrenka.mjs syrenka.glb
import { readFileSync, writeFileSync } from "node:fs";
import { abs, ball, box, egg, join, lighten, max, mesh, min, mix, PI, rod, sin, cos, step, hypot, floor } from "./sculpt.mjs";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { glb, round, shape } from "./tools.mjs";

const BRONZE = "metal #4b3d2f", STONE = "stone #c4b99f", RIM = "stone #8d8779", BED = "stone #c7a375", H = 1.45, S = 1.05, EAST = 80.03, NORTH = 1089.59;

/** A thick line through points, each [x, y, z, half its thickness]. */
const tube = (points, k = 0.05) => (x, y, z) => { let d = 9; for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i]; d = join(d, rod(x, y, z, a, b, a[3], b[3]), k); } return d; };
const tail = tube([[0, 0.8, 0, 0.175], [-0.03, 0.62, 0.08, 0.19], [0.02, 0.44, 0.13, 0.19], [0.2, 0.36, 0.1, 0.17], [0.32, 0.4, -0.08, 0.15], [0.24, 0.42, -0.26, 0.13], [0, 0.34, -0.33, 0.11], [-0.26, 0.24, -0.24, 0.09], [-0.42, 0.2, 0, 0.06]]);
const arm = tube([[-0.17, 1.36, 0, 0.066], [-0.4, 1.33, -0.03, 0.05], [-0.45, 1.6, -0.03, 0.035], [-0.45, 1.67, -0.03, 0.04]], 0.03);
const left = tube([[0.17, 1.37, 0, 0.062], [0.33, 1.22, 0.04, 0.047], [0.3, 1.3, 0.2, 0.036]], 0.03);
const braid = tube([[0.02, 1.66, -0.1, 0.07], [0.02, 1.52, -0.17, 0.045], [0.01, 1.4, -0.14, 0.03]], 0.04);
// The shield is a shallow round dish, held in front of her left shoulder.
const N = [0.66, 0.3, 0.69], C = [0.36, 1.33, 0.2];
const shield = (x, y, z) => { const p = [x - C[0], y - C[1], z - C[2]], h = p[0] * N[0] + p[1] * N[1] + p[2] * N[2], r = hypot(p[0] - h * N[0], p[1] - h * N[1], p[2] - h * N[2]); return max(abs(h + r * r * 0.35) - 0.014 - 0.012 * step(0.2, 0.225, r), r - 0.25) * 0.8; };
// The sword is short and curved, and passes behind her head.
const sword = (x, y, z) => { const t = (x + 0.52) / 0.78, k = min(1, max(0, t)); return hypot(max(abs(x + 0.13) - 0.39, 0), max(abs(y - 1.69 - 0.09 * sin(k * PI)) - mix(0.02, 0.032, k), 0), max(abs(z + 0.1 * k + 0.03) - 0.007, 0)) - 0.004; };
const scales = (x, y, z) => { const a = (Math.atan2(z, x) * 9) / PI, v = y / 0.075, row = floor(v), u = a + (row % 2) / 2, f = u - floor(u) - 0.5; return 0.012 * max(0, 1 - hypot(f * 1.7, v - row - 0.2)); };
export const mermaid = (x, y, z) => {
  let body = join(egg(x, y - 1.24, z, 0.165, 0.2, 0.115), egg(x, y - 1.0, z - 0.01, 0.125, 0.18, 0.1), 0.08);
  body = join(body, egg(x, y - 0.8, z, 0.19, 0.17, 0.15), 0.1);
  for (const s of [-1, 1]) body = join(body, ball(x - s * 0.075, y - 1.235, z - 0.095, 0.058), 0.025);
  body = join(body, rod(x, y, z, [-0.16, 1.36, 0], [0.16, 1.37, 0], 0.062), 0.05);
  body = join(body, rod(x, y, z, [0, 1.38, 0], [0, 1.54, 0.01], 0.052), 0.04);
  let head = join(egg(x, y - 1.61, z - 0.02, 0.082, 0.115, 0.098), ball(x, y - 1.585, z - 0.12, 0.014), 0.03);
  head = join(head, egg(x, y - 1.65, z + 0.025, 0.105, 0.1, 0.115) - 0.005 * sin(y * 120) * sin(x * 60), 0.02);
  body = join(join(join(body, head, 0.02), braid(x, y, z), 0.03), min(arm(x, y, z), left(x, y, z)), 0.03);
  let low = tail(x, y, z) - scales(x, y, z) * step(0.95, 0.75, y);
  // Fins at the hips and at the end of the tail, and the waves she sits on.
  for (const s of [-1, 1]) low = join(low, egg(x - s * 0.17, y - 0.68, z - 0.08, 0.07, 0.13, 0.05), 0.04);
  low = join(low, egg(x + 0.5, y - 0.22, z - 0.08, 0.14, 0.07, 0.1), 0.05);
  const wave = egg(x, y - 0.07, z, 0.62, 0.3, 0.56) + 0.035 * sin(x * 13 + z * 5) * cos(z * 12 - x * 4);
  return min(min(join(join(body, low, 0.06), max(wave, -y) * 0.8, 0.07), box(x, y - 0.03, z, 0.62, 0.045, 0.58, 0.01)), min(shield(x, y, z), sword(x, y, z)));
};

if (process.argv[2] === "--at") console.log("52.249788, 21.012174");
else {
  const m = mesh(mermaid, [-0.75, -0.05, -0.7, 0.75, 1.9, 0.7], 0.0125, 0.005), light = await lighten({ ...m, name: "bronze", color: Array.from({ length: m.position.length / 3 }, () => [1, 1, 1]) }, 0.0025);
  const s = shape(), pos = [], nor = [];
  for (const i of light.index) for (let k = 0; k < 3; k++) { pos.push(light.position[i * 3 + k] * S + (k === 1 ? H : 0)); nor.push(light.normal[i * 3 + k]); }
  s.sets.set(BRONZE, pos);
  s.box(STONE, 0, 0, 1.4, 1.4, -0.3, H);
  // She faces southwest, away from the river. `turn` goes the other way than a compass.
  s.turn(-49); s.normals = shape(); s.normals.sets.set(BRONZE, nor); s.normals = s.normals.turn(-49).sets;
  // The square slopes on the map, so the basin leans with it.
  const place = (f) => JSON.parse(readFileSync(new URL(`../../../places/pl/warsaw/${f}`, import.meta.url), "utf8")), ground = groundOf(place("scene.json").hills), zero = ground(EAST, -NORTH);
  const lean = (r, y) => round(r, y, 48).map(([x, h, z]) => [x, h + ground(EAST + x, -NORTH + z) - zero, z]);
  s.skin(RIM, [lean(3.05, -0.4), lean(3.05, 0.13), lean(2.95, 0.15), lean(2.8, 0.14)], { cap: false });
  s.skin(BED, [lean(2.8, 0.14), lean(1.9, 0.12), lean(1, 0.11), lean(0.5, 0.11)]);
  const file = process.argv[2] ?? "syrenka.glb"; writeFileSync(file, glb(s));
  let n = 0, high = 0; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) high = max(high, p[i]); }
  console.log(`${file}: ${n} triangles, ${high.toFixed(2)} m tall`);
}
