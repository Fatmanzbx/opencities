// The car: an original two-door coupe, 4.7 m long, facing +z. It isn't any real make. Run with: node site/scripts/art/car.mjs
import { abs, blend, both, box, clamp, curve, cut, egg, exp, hypot, join, lighten, max, mesh, min, mix, noise, openness, outline, rgb, rod, save, step } from "./sculpt.mjs";

export const WHEELS = { front: 1.4, back: -1.36, up: 0.345 };
// The lines that define the shape, by distance along the car.
const top = curve([[-2.36, 0.83], [-2.24, 0.945], [-2.0, 0.955], [-1.4, 0.965], [-0.7, 0.945], [0, 0.925], [0.75, 0.925], [1.35, 0.895], [1.9, 0.835], [2.2, 0.765], [2.36, 0.68]]);
const under = curve([[-2.36, 0.3], [-2.0, 0.24], [-1.0, 0.2], [1.6, 0.19], [2.2, 0.21], [2.36, 0.25]]);
const wide = curve([[-2.36, 0.77], [-2.1, 0.88], [-1.4, 0.945], [-0.7, 0.9], [0.1, 0.885], [0.8, 0.9], [1.4, 0.935], [1.9, 0.885], [2.2, 0.79], [2.36, 0.68]]);
const nose = curve([[0.2, 2.27], [0.35, 2.345], [0.5, 2.355], [0.62, 2.335], [0.78, 2.25]]), tail = curve([[0.3, -2.2], [0.42, -2.315], [0.6, -2.33], [0.8, -2.315], [0.96, -2.35]]);
const wheelAt = (y, z) => hypot(y - WHEELS.up - 0.005, z - (z > 0 ? WHEELS.front : WHEELS.back));

const lower = (x, y, z) => {
  const a = abs(x), w = wheelAt(y, z);
  let half = wide(z) - 0.075 * clamp((0.5 - y) / 0.3) ** 1.6 - 0.11 * max(0, (y - 0.7) / 0.27) ** 2;
  // A crisp shoulder line, a scooped door, and flared arches.
  half += 0.014 * exp(-(((y - 0.735) / 0.028) ** 2)) - 0.024 * exp(-(((y - 0.5) / 0.1) ** 2)) * step(1.0, 0.6, abs(z)) + 0.034 * exp(-(((w - 0.43) / 0.055) ** 2)) * step(0.2, 0.4, y);
  let lid = top(z) - 0.055 * (a / 0.9) ** 2.4 + 0.026 * step(0.36, 0.29, a) * step(0.75, 1.0, z) * step(2.15, 1.75, z);
  lid += 0.032 * exp(-(((z + 2.27) / 0.055) ** 2)) * step(0.86, 0.7, a);
  let d = both(a - half, y - lid, 0.07);
  d = both(d, under(z) - y, 0.05);
  d = both(d, z - nose(y) + 0.24 * (a / 0.9) ** 3, 0.05); d = both(d, tail(y) - z + 0.12 * (a / 0.9) ** 3.5, 0.035);
  return cut(d, max(w - 0.402, 0.56 - a), 0.012);
};
const roof = curve([[-2.0, 0.75], [-1.85, 0.93], [-1.5, 1.045], [-1.05, 1.195], [-0.6, 1.295], [-0.2, 1.325], [0.05, 1.312], [0.22, 1.268], [0.55, 1.075], [0.82, 0.905], [0.95, 0.72]]);
/** How wide the cabin is at a height. */
const cabinHalf = (y, z) => 0.795 - 0.44 * max(0, y - 0.93) - 0.09 * step(-0.7, -1.7, z);
const cabin = (x, y, z) => { const a = abs(x), slope = 0.82; return max(both((a - cabinHalf(y, z)) * 0.92, (y - roof(z) + 0.05 * (a / 0.65) ** 2.5) * slope, 0.06), 0.86 - y); };
const mirror = (x, y, z) => { const a = abs(x); return join(box(a - 0.945, y - 1.005, z - 0.5 + (a - 0.945) * 0.35, 0.1, 0.058, 0.055, 0.045), rod(a, y, z, [0.77, 0.945, 0.52], [0.88, 0.985, 0.5], 0.022), 0.03); };
const shell = (x, y, z) => { const d = join(lower(x, y, z), cabin(x, y, z), 0.028); return cut(d, scoop(x, y, z), 0.01); };
/** A vent behind the door. */
const scoopLine = outline([[-0.78, 0.6], [-0.98, 0.69], [-0.99, 0.55], [-0.82, 0.5]]), scoop = (x, y, z) => max(scoopLine(z, y), 0.845 - abs(x));

// Windows are cut from the cabin's own surface, so they follow its curve exactly.
const doorGlass = outline([[0.52, 0.975], [0.1, 1.232], [-0.12, 1.252], [-0.52, 1.236], [-0.6, 0.985]]), backGlass = outline([[-0.68, 0.988], [-0.6, 1.222], [-0.78, 1.18], [-1.16, 1.035], [-1.2, 0.998]]);
const windows = (x, y, z, grow) => {
  const a = abs(x), side = max(min(doorGlass(z, y), backGlass(z, y)) - grow, 0.5 - a), rim = cabinHalf(y, z) - a;
  const front = max(0.052 - rim, 0.948 - y, y - 1.272, 0.12 - z) - grow, rear = max(0.085 - rim, 1.03 - y, y - 1.268, z + 0.42) - grow;
  return min(side, max(front, 0.0 - z), max(rear, z));
};
const skinOf = (f, out, deep) => { const d = f - out; return max(d, -d - deep); };
const glass = (x, y, z) => max(skinOf(cabin(x, y, z), 0.0045, 0.02), windows(x, y, z, 0));
const seal = (x, y, z) => max(skinOf(cabin(x, y, z), 0.0025, 0.02), windows(x, y, z, 0.015));
const on = (x, y, z, out) => skinOf(lower(x, y, z), out, 0.05);
const pane = (x, y, a0, a1, y0, y1, r = 0.012) => box(abs(x) - (a0 + a1) / 2, y - (y0 + y1) / 2, 0, (a1 - a0) / 2, (y1 - y0) / 2, 1, r);
const dark = (x, y, z) => {
  const a = abs(x);
  let d = max(on(x, y, z, 0.004), min(max(1.9 - z, min(pane(x, y, -0.7, 0.7, 0.545, 0.665, 0.03), pane(x, y, -0.55, 0.55, 0.28, 0.42, 0.04), pane(x, y, 0.61, 0.73, 0.3, 0.44, 0.03))), max(z + 2, min(pane(x, y, -0.79, 0.79, 0.665, 0.8, 0.02), pane(x, y, -0.6, 0.6, 0.25, 0.42, 0.03)))));
  // Splitter, sills, diffuser fins and vents.
  d = min(d, both(max(z - nose(0.35) - 0.035 + 0.24 * (a / 0.9) ** 3, 1.85 - z, a - 0.86), abs(y - 0.205) - 0.014, 0.01), box(a - 0.865, y - 0.215, z - 0.02, 0.05, 0.032, 0.92, 0.02));
  for (const f of [0, 0.2, 0.4]) d = min(d, box(a - f, y - 0.29, z + 2.2, 0.008, 0.075, 0.14, 0.006));
  d = min(d, box(x, y - 0.33, z + 0, 0.68, 0.09, 1.9, 0.05), max(scoopLine(z, y), abs(a - 0.84) - 0.012));
  for (const i of [0, 1, 2]) d = min(d, box(a - 0.36, y - top(1.28 + i * 0.09) - 0.003, z - 1.28 - i * 0.09, 0.09, 0.007, 0.022, 0.005));
  return d;
};
const lamps = (x, y, z) => (z > 0 ? max(on(x, y, z, 0.013), min(pane(x, y, 0.36, 0.68, 0.622, 0.65, 0.01), pane(x, y, 0.42, 0.49, 0.565, 0.61, 0.02), pane(x, y, 0.54, 0.61, 0.565, 0.61, 0.02)), 1.9 - z) : 9);
const tails = (x, y, z) => (z < 0 ? max(on(x, y, z, 0.013), min(pane(x, y, 0.2, 0.75, 0.755, 0.778, 0.008), pane(x, y, 0.36, 0.75, 0.69, 0.728, 0.01)), z + 2) : 9);
const metal = (x, y, z) => {
  const a = abs(x);
  let d = min(max(hypot(a - 0.47, y - 0.345) - 0.042, 0.033 - hypot(a - 0.47, y - 0.345), abs(z + 2.3) - 0.07), max(hypot(a - 0.37, y - 0.345) - 0.042, 0.033 - hypot(a - 0.37, y - 0.345), abs(z + 2.3) - 0.07));
  d = min(d, max(on(x, y, z, 0.011), abs(y - 0.805) - 0.011, abs(z + 0.43) - 0.085));
  for (const i of [0, 1]) d = min(d, box(x, y - 0.586 - i * 0.04, z - nose(0.6) + 0.002 + 0.24 * (a / 0.9) ** 3, 0.33, 0.005, 0.006, 0.003));
  return d;
};
const plate = (x, y, z) => box(x, y - 0.5, z + 2.342, 0.155, 0.055, 0.006, 0.004);

/** Thin dark lines pressed onto the paint, for doors, bonnet and boot. */
function seams() {
  const out = { position: [], normal: [], index: [] }, e = 0.004, grad = (p) => { const g = [0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return shell(...a) - shell(...b); }), l = hypot(...g) || 1; return g.map((v) => v / l); };
  /** Slides in from outside until it meets the paint. */
  const land = (p, axis, way) => { const q = [...p]; for (let i = 0; i < 300; i++) { const d = shell(...q); if (d < 0.0004) return q; q[axis] -= way * max(d * 0.6, 0.0005); } return null; };
  const draw = (path, axis, way, thick = 0.0042) => {
    const line = [];
    path.slice(1).forEach((b, i) => { const a = path[i], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.02); for (let k = i ? 1 : 0; k <= n; k++) { const p = land(a.map((v, j) => mix(v, b[j], k / n)), axis, way); if (p) line.push(p); } });
    const from = out.position.length / 3;
    line.forEach((p, i) => {
      const n = grad(p), a = line[max(0, i - 1)], b = line[min(line.length - 1, i + 1)], t = b.map((v, k) => v - a[k]), s = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], l = hypot(...s) || 1;
      for (const w of [-1, 1]) { out.position.push(...p.map((v, k) => v + n[k] * 0.0022 + (s[k] / l) * w * thick)); out.normal.push(...n); }
      if (i) { const q = from + i * 2; out.index.push(q - 2, q - 1, q, q, q - 1, q + 1, q - 2, q, q - 1, q, q + 1, q - 1); }
    });
  };
  for (const s of [-1, 1]) {
    const X = 1.3 * s, side = (z, y) => [X, y, z];
    draw([side(0.6, 0.93), side(0.62, 0.7), side(0.55, 0.36), side(0.48, 0.29), side(-0.55, 0.29), side(-0.64, 0.4), side(-0.68, 0.7), side(-0.64, 0.95)], 0, s);
    draw([[0.7 * s, 1.6, 0.86], [0.7 * s, 1.6, 1.6], [0.62 * s, 1.6, 2.08], [0.45 * s, 1.6, 2.19], [0, 1.6, 2.21]], 1, 1);
    draw([[0.62 * s, 1.6, -1.86], [0.66 * s, 1.6, -2.1], [0.66 * s, 1.6, -2.2]], 1, 1);
    draw([side(1.86, 0.71), side(2.02, 0.56), side(2.04, 0.3)], 0, s);
    draw([side(-1.83, 0.62), side(-2.1, 0.6)], 0, s);
  }
  draw(Array.from({ length: 21 }, (_, i) => [-1.3, 0.8 + 0.062 * Math.sin((i / 20) * 6.2832), -1.62 + 0.062 * Math.cos((i / 20) * 6.2832)]), 0, -1, 0.003);
  return out;
}

const all = (x, y, z) => min(shell(x, y, z), mirror(x, y, z), y), open = openness(all, 0.3), flat = (hex) => () => rgb(hex);
const body = [-1.0, 0.14, -2.45, 1.0, 1.36, 2.45], parts = new Map();
const add = (name, m, color, shade = 1) => {
  const into = parts.get(name) ?? { name, position: [], normal: [], index: [], color: [] }, from = into.position.length / 3;
  for (let i = 0; i < m.position.length; i += 3) { const p = m.position.slice(i, i + 3), o = mix(1, open(p, m.normal.slice(i, i + 3)), shade); into.color.push(color(p).map((v) => v * o)); }
  for (const v of m.position) into.position.push(v); for (const v of m.normal) into.normal.push(v); for (const v of m.index) into.index.push(v + from);
  parts.set(name, into);
};
// The wheel wells are bare black, not painted.
add("paint", mesh(shell, body, 0.015, 0.005), ([x, y, z]) => (wheelAt(y, z) < 0.409 && abs(x) < 0.93 ? [0.03, 0.03, 0.03] : [1, 1, 1]));
add("paint", mesh(mirror, [-1.1, 0.9, 0.38, 1.1, 1.1, 0.64], 0.01, 0.004), flat("#ffffff"));
add("glass", mesh(glass, [-0.9, 0.9, -1.8, 0.9, 1.36, 0.95], 0.011, 0.003), flat("#ffffff"), 0.3);
add("dark", mesh(seal, [-0.9, 0.9, -1.8, 0.9, 1.36, 0.95], 0.011, 0.003), flat("#ffffff"), 0.3);
add("dark", mesh(dark, [-1.0, 0.14, -2.45, 1.0, 1.0, 2.46], 0.012, 0.004), flat("#ffffff"), 0.6);
add("seams", seams(), flat("#8a8a8a"), 0);
add("lamps", mesh(lamps, [-0.8, 0.5, 1.9, 0.8, 0.7, 2.4], 0.0045, 0.002), flat("#ffffff"), 0);
add("tails", mesh(tails, [-0.85, 0.65, -2.45, 0.85, 0.82, -2.0], 0.006, 0.002), flat("#ffffff"), 0);
add("metal", mesh(metal, [-1.0, 0.24, -2.42, 1.0, 0.84, 2.4], 0.008, 0.002), flat("#ffffff"), 0.4);
add("plate", mesh(plate, [-0.2, 0.42, -2.37, 0.2, 0.58, -2.32], 0.004, 0.002), ([x, y]) => (y > 0.533 ? rgb("#2f5f8f") : abs(y - 0.495) < 0.02 && abs(x) < 0.12 && noise(x * 70, 1, 1) > -0.25 ? rgb("#1d3550") : rgb("#e9e7df")), 0);
save(new URL("../../public/drive/car.bin", import.meta.url), await Promise.all([...parts.values()].map((p) => (p.name === "seams" ? p : lighten(p, { paint: 0.0009, lamps: 0.0004, tails: 0.0004 }[p.name] ?? 0.0008)))));
