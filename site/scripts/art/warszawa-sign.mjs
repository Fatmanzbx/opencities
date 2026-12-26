// The neon sign "Warszawa" above the W-Z tunnel by Castle Square, in its winter dress: three rows of letters full of small lights, a star, four big bulbs and a green cable.
// Its size, 8.5 m tall and wide, is from the city road authority (zdm.waw.pl). Every letter is drawn by hand, by eye from photos of the sign, without a font. In meters, y up. The front faces west, towards the street.
//   node site/scripts/art/warszawa-sign.mjs warszawa-sign.glb
import { writeFileSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { cos, max, outline, PI, sin } from "./sculpt.mjs";
import { glb, round, shape } from "./tools.mjs";

/** The letters stand on a gentle arc with this radius. The whole sign is 8.5 m tall. */
const ARC = 7.5, SIZE = 1.3, DARK = "paint #14181c";
const s = shape(), smooth = (p, n = 6) => p.slice(0, -1).flatMap((_, i) => { const [a, b, c, d] = [-1, 0, 1, 2].map((k) => p[Math.min(p.length - 1, max(0, i + k))]); return Array.from({ length: n }, (_, k) => { const t = k / n; return b.map((v, j) => v + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + t * (3 * (v - c[j]) + d[j] - a[j])))); }); }).concat([p.at(-1)]);
/** A spot on the arc: `x` along it, `z` in front of it. Things that are turned with `mid` stay flat. */
const on = (mid) => ([x, y, z]) => { const a = mid / ARC, u = x - mid; return [sin(a) * (ARC + z) + cos(a) * u, y, cos(a) * (ARC + z) - ARC - sin(a) * u].map((v) => v * SIZE); }, bent = ([x, y, z]) => on(x)([x, y, z]);
const bow = (cx, cy, rx, ry, from, to, n = 9) => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * PI) / 180; return [cx + cos(a) * rx, cy + sin(a) * ry]; });
/** Outlines in a box from 0 to 1, counterclockwise, then holes. */
const LETTERS = {
  Z: [[[0, 0], [1, 0], [1, 0.21], [0.37, 0.21], [1, 0.79], [1, 1], [0.05, 1], [0.05, 0.79], [0.62, 0.79], [0, 0.21]]],
  A: [[[0, 0], [0.27, 0], [0.33, 0.18], [0.67, 0.18], [0.73, 0], [1, 0], [0.65, 1], [0.35, 1]], [[0.4, 0.38], [0.5, 0.71], [0.6, 0.38]]],
  W: [[[0.17, 0], [0.37, 0], [0.5, 0.58], [0.63, 0], [0.83, 0], [1, 1], [0.8, 1], [0.715, 0.42], [0.6, 1], [0.4, 1], [0.285, 0.42], [0.2, 1], [0, 1]]],
  R: [[[0, 0], [0.29, 0], [0.29, 0.38], [0.4, 0.38], [0.66, 0], [1, 0], [0.72, 0.42], ...bow(0.58, 0.7, 0.36, 0.3, -55, 90), [0, 1]], [[0.29, 0.6], [0.29, 0.79], ...bow(0.54, 0.695, 0.1, 0.095, 90, -90, 6)]],
};
{ // S is one thick line.
  const line = smooth([[0.85, 0.7], [0.72, 0.83], [0.5, 0.87], [0.27, 0.83], [0.17, 0.71], [0.27, 0.6], [0.5, 0.52], [0.73, 0.43], [0.84, 0.3], [0.72, 0.17], [0.5, 0.13], [0.26, 0.17], [0.14, 0.32]], 3), side = (k) => line.map(([x, y], i) => { const a = line[max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dy = (b[1] - a[1]) * 1.4, l = Math.hypot(dx, dy); return [x - (dy / l) * k, y + (dx / l) * k * 0.72]; });
  LETTERS.S = [[...side(0.165), ...side(-0.165).reverse()]];
}
const tube = (color, points, wide = 0.05) => { for (let i = 0; i + 1 < points.length; i++) s.bar(`lamp ${color}`, points[i], points[i + 1], wide * SIZE); };
let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** One flat shape: its face, back and sides, small lights all over the face, and a neon tube along every edge. */
function solid(rings, { put, z, deep, face, side, neon, small, pattern = "dots" }) {
  const area = (r) => r.reduce((t, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return t + x * b - a * y; }, 0), [out, ...holes] = rings.map((r, i) => (area(r) > 0 === (i === 0) ? r : [...r].reverse())), all = [out, ...holes].flat(), V = (r) => r.map(([x, y]) => new Vector2(x, y));
  for (const t of ShapeUtils.triangulateShape(V(out), holes.map(V))) { const [a, b, c] = t.map((i) => all[i]); s.tri(face, ...[a, b, c].map(([x, y]) => put([x, y, z]))); s.tri(side, ...[a, c, b].map(([x, y]) => put([x, y, z - deep]))); }
  for (const r of [out, ...holes]) {
    r.forEach(([x, y], i) => { const [a, b] = r[(i + 1) % r.length]; s.quad(side, put([x, y, z - deep]), put([a, b, z - deep]), put([a, b, z]), put([x, y, z])); });
    tube(neon, [...r, r[0]].map(([x, y]) => put([x, y, z + 0.02])));
  }
  const edges = rings.map((r) => outline(r)), room = (x, y) => max(edges[0](x, y), ...edges.slice(1).map((f) => -f(x, y))), low = [0, 1].map((j) => Math.min(...out.map((p) => p[j]))), high = [0, 1].map((j) => max(...out.map((p) => p[j])));
  const gap = pattern === "dots" ? 0.082 : 0.15, size = pattern === "dots" ? 0.021 : 0.052;
  for (let j = 0, y = low[1] + gap / 2; y < high[1]; y += pattern === "dots" ? gap : gap * 0.62, j++) for (let x = low[0] + gap / 2 + (j % 2) * gap * 0.5; x < high[0]; x += gap) {
    const u = pattern === "dots" ? x + (random() - 0.5) * gap * 0.5 : x, v = pattern === "dots" ? y + (random() - 0.5) * gap * 0.5 : y;
    if (room(u, v) < -size - 0.035) s.quad(`lamp ${small[pattern === "dots" && random() < 0.4 ? 1 : 0]}`, ...[[0, -1], [0.85, 0], [0, 1], [-0.85, 0]].map(([p, q]) => put([u + p * size, v + q * size, z + 0.012])));
  }
}
const RED = { face: "paint #6d0f18", side: "paint #8a0f16", neon: "#ff5a66", small: ["#ffc9c4", "#ff4a55"] }, GREEN = { face: "paint #07502c", side: "paint #0f5b38", neon: "#5cf0a8", small: ["#c9ffdd", "#2fe08a"] }, GOLD = { face: "paint #6b4804", side: "paint #7a4b12", neon: "#ffd257", small: ["#fff0bd", "#ffb52a"] }, VIOLET = { face: "paint #3d1378", side: "paint #4a1d86", neon: "#ee86ff", small: ["#f0d6ff", "#a85bff"] };
const ORANGE = { face: "paint #d9853f", side: "paint #7a3a14", neon: "#ffb060", small: ["#ffd9a8"], pattern: "tiles" }, BLUE = { face: "paint #2450cc", side: "paint #1a2f86", neon: "#86b4ff", small: ["#a9d0ff"], pattern: "tiles" }, STAR = { face: "paint #7a6130", side: "paint #8a6a30", neon: "#fff0c0", small: ["#fff6dc", "#ffd98a"] };
const letter = (what, from, to, foot, high, deep, look) => solid(LETTERS[what].map((r) => r.map(([x, y]) => [from + x * (to - from), foot + y * high])), { put: on((from + to) / 2), z: 0, deep, ...look });
for (const [what, from, to, look] of [["Z", -3.05, -1.9, GREEN], ["A", -1.87, -0.55, VIOLET], ["W", -0.5, 1.62, ORANGE], ["A", 1.67, 3.06, BLUE]]) letter(what, from, to, 0, 1.7, 1.4, look);
for (const [what, from, to, look] of [["A", -2.1, -0.86, BLUE], ["R", -0.72, 0.5, GREEN], ["S", 0.6, 1.66, GOLD]]) letter(what, from, to, 1.82, 1.5, 1.25, look);
letter("W", -1.08, 0.86, 3.44, 1.46, 1.05, RED);
const star = Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + (i * PI) / 5, r = i % 2 ? 0.37 : 0.88; return [-0.1 + cos(a) * r, 5.66 + sin(a) * r]; });
solid([star], { put: on(-0.1), z: -0.2, deep: 0.16, ...STAR });

/** A dark shelf that follows the arc, from `y0` to `y1`. */
const shelf = (from, to, front, back, y0, y1) => { const n = 12, at = (z, y) => Array.from({ length: n + 1 }, (_, i) => bent([from + ((to - from) * i) / n, y, z])), ring = (y) => [...at(front, y), ...at(back, y).reverse()], [low, high] = [ring(y0), ring(y1)], m = 2 * n + 1; for (let i = 0; i <= m; i++) { const j = (i + 1) % (m + 1); s.quad(DARK, low[i], low[j], high[j], high[i]); } for (let i = 0; i < n; i++) { s.quad(DARK, high[i], high[i + 1], high[m - i - 1], high[m - i]); s.quad(DARK, low[i], low[m - i], low[m - i - 1], low[i + 1]); } };
// The ground falls a little under the sign, so its foot goes down into it.
shelf(-3.05, 3.06, -0.02, -1.4, -0.9, 0.02); shelf(-2.6, 2.5, -0.04, -1.4, 1.7, 1.82); shelf(-1.45, 1.25, -0.04, -1.2, 3.32, 3.44);
// Two letters have feet that reach forward, for people to sit on.
for (const [from, to, mid, look] of [[-3.05, -1.95, -2.475, GREEN], [-0.14, 0.4, 0.56, ORANGE], [0.72, 1.26, 0.56, ORANGE]]) {
  const put = on(mid), p = (x, y, z) => put([x, y, z]), H = 0.36, D = 0.6;
  s.quad(look.face, p(from, -0.7, D), p(to, -0.7, D), p(to, H, D), p(from, H, D)); s.quad(look.face, p(from, H, D), p(to, H, D), p(to, H, 0), p(from, H, 0));
  s.quad(look.side, p(from, -0.7, 0), p(from, -0.7, D), p(from, H, D), p(from, H, 0)); s.quad(look.side, p(to, -0.7, D), p(to, -0.7, 0), p(to, H, 0), p(to, H, D));
  tube(look.neon, [[from, 0.03], [to, 0.03], [to, H], [from, H], [from, 0.03]].map(([x, y]) => p(x, y, D + 0.02)), 0.042);
}
const post = (x, z, y0, y1) => s.bar(DARK, bent([x, y0, z]), bent([x, y1, z]), 0.09 * SIZE); post(-0.1, -0.3, 4.6, 5.3);
// Bulbs like giant fairy lights, each on a post.
for (const [x, y, z, color, foot] of [[-1.72, 4.86, -0.25, "#ffd84a", 1.8], [1.22, 4.62, -0.25, "#5f82ff", 3.4], [-2.28, 3.42, -0.3, "#ff555c", 1.8], [2.02, 3.3, -0.3, "#5cf5b0", 1.8]]) {
  const [e, up, n] = bent([x, y, z]), ring = (r, h) => round(r * SIZE, up + h * SIZE, 12, e, n);
  s.skin(`lamp ${color}`, [ring(0.13, -0.24), ring(0.185, -0.1), ring(0.18, 0.04), ring(0.12, 0.2), ring(0.03, 0.34)]); s.skin("paint #1b3a2a", [ring(0.13, -0.5), ring(0.13, -0.23)]); post(x, z, foot, y - 0.48);
}
// The cable between them.
for (const line of [[[-3.35, 1.45, 0.12], [-3.42, 1.75, 0.12], [-3.2, 1.98, 0.12], [-2.7, 1.96, 0.12], [-2.1, 2, 0.12], [-1.55, 2.2, 0.12], [-1, 2.62, 0.12], [-0.72, 3.1, 0.1], [-0.86, 3.42, 0.08]], [[1.62, 3.05, 0.1], [1.72, 2.6, 0.12], [2.05, 2.42, 0.12], [2.45, 2.5, 0.12], [2.68, 2.3, 0.12], [2.6, 1.98, 0.12], [2.2, 1.86, 0.12]]]) tube("#5cf5a0", smooth(line, 4).map(bent), 0.045);

s.turn(-90);
const file = process.argv[2] ?? "warszawa-sign.glb"; writeFileSync(file, glb(s));
let n = 0, high = 0; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) high = max(high, p[i]); }
console.log(`${file}: ${Math.round(n)} triangles, ${high.toFixed(1)} m tall, ${s.sets.size} materials`);
