// Shared by the two plastered churches of Warsaw's Old Town: a frame along the front, windows, and a domed belfry.
import { writeFileSync } from "node:fs";
import { shape, glb } from "./tools.mjs";
const { hypot, cos, sin, PI, max, round } = Math;

/** `o` is the left end of the front seen from the street and `t` runs right along it, in meters east and north of the map's center. d goes into the building. */
export function church({ o, t, at: [east, north] }) {
  const s = shape(), l = hypot(...t), [a, b] = t.map((v) => v / l), P = (u, d, y) => [o[0] + a * u - b * d - east, y, north - (o[1] + b * u + a * d)];
  const c = {
    s, P,
    /** A block between u0 and u1, d0 and d1. */
    box(m, u0, u1, d0, d1, y0, y1) { s.skin(m, [y0, y1].map((y) => [P(u0, d0, y), P(u1, d0, y), P(u1, d1, y), P(u0, d1, y)]), { base: true }); },
    /** A roof with its ridge along d, and the gables under it. */
    gable(m, wall, u0, u1, d0, d1, y0, y1, over = 0.35) {
      const r = (u0 + u1) / 2, k = ((y1 - y0) * over) / ((u1 - u0) / 2), A = (u, d, y) => P(u, d, y);
      s.quad(m, A(u0 - over, d1, y0 - k), A(u0 - over, d0, y0 - k), A(r, d0, y1), A(r, d1, y1)); s.quad(m, A(u1 + over, d0, y0 - k), A(u1 + over, d1, y0 - k), A(r, d1, y1), A(r, d0, y1));
      s.tri(wall, A(u0, d0, y0), A(u1, d0, y0), A(r, d0, y1)); s.tri(wall, A(u1, d1, y0), A(u0, d1, y0), A(r, d1, y1));
    },
    /** A roof that falls from one side to the other, with its end walls. */
    lean(m, wall, u0, y0, u1, y1, d0, d1) {
      const q = [P(u0, d0, y0), P(u1, d0, y1), P(u1, d1, y1), P(u0, d1, y0)]; if (u1 < u0) q.reverse(); s.quad(m, ...q);
      const low = Math.min(y0, y1); for (const [d, flip] of [[d0, 0], [d1, 1]]) { const w = y0 > y1 ? [P(u0, d, low), P(u1, d, low), P(u0, d, y0)] : [P(u0, d, low), P(u1, d, low), P(u1, d, y1)]; if (!!flip !== u1 < u0) w.reverse(); s.tri(wall, ...w); }
    },
    /** A flat outline on a wall, given by its own points across and up. `wall` says which wall and how far out. */
    flat(m, wall, list) { const p = list.map(([x, y]) => wall(x, y)); for (let i = 1; i + 1 < p.length; i++) s.tri(m, p[0], p[i], p[i + 1]); },
    /** A window with a round or straight top, and a frame. */
    window(wall, x, w, y0, y1, { glass = "glass #3c4450", frame, arch = true } = {}) {
      const top = (r, y) => (arch ? Array.from({ length: 9 }, (_, i) => [x + r * cos((i / 8) * PI), y - w / 2 + r * sin((i / 8) * PI)]) : [[x + r, y + r - w / 2], [x - r, y + r - w / 2]]);
      if (frame) c.flat(frame, (q, y) => wall(q, y, 0.05), [[x - w / 2 - 0.3, y0 - 0.3], [x + w / 2 + 0.3, y0 - 0.3], ...top(w / 2 + 0.3, y1)]);
      c.flat(glass, (q, y) => wall(q, y, 0.09), [[x - w / 2, y0], [x + w / 2, y0], ...top(w / 2, y1)]);
      const bar = "paint #2b2a28", h = (p, q, r, v) => c.flat(bar, (e, y) => wall(e, y, 0.12), [[p, q], [r, q], [r, v], [p, v]]); h(x - 0.04, y0, x + 0.04, y1 - 0.1); for (let y = y0 + 1; y < y1 - w / 2; y += 1) h(x - w / 2, y - 0.035, x + w / 2, y + 0.035);
    },
    left: (u) => (d, y, out = 0) => P(u - out, -d, y), right: (u) => (d, y, out = 0) => P(u + out, d, y), front: (d) => (u, y, out = 0) => P(u, d - out, y), back: (d) => (u, y, out = 0) => P(-u, d + out, y),
    /** Rings with n sides round a spot, from [radius, height] pairs. */
    turned(m, [u, d], list, n = 24, off = 0) { const [x, , z] = P(u, d, 0); s.skin(m, list.map(([r, y]) => Array.from({ length: n }, (_, i) => { const e = ((i + off) / n) * 2 * PI; return [x + r * cos(e), y, z - r * sin(e)]; })), { base: true }); },
    cross([u, d], y, h) { const [x, , z] = P(u, d, y), m = "metal #3a3a36", e = [a, 0, -b]; s.bar(m, [x, y, z], [x, y + h, z], 0.12); s.bar(m, [x - e[0] * h * 0.24, y + h * 0.66, z - e[2] * h * 0.24], [x + e[0] * h * 0.24, y + h * 0.66, z + e[2] * h * 0.24], 0.1); },
    ball([u, d], y, r) { c.turned("gold #c69a45", [u, d], [-0.95, -0.6, 0, 0.6, 0.95].map((k) => [r * Math.sqrt(1 - k * k), y + k * r]), 10); },
    save(file) { writeFileSync(file, glb(s)); let n = 0, high = 0; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) high = max(high, p[i]); } console.log(`${file}: ${round(n)} triangles, ${high.toFixed(1)} m tall`); },
    where: `${(52.24 + north / 111320).toFixed(6)}, ${(21.011 + east / (111320 * cos((52.24 * PI) / 180))).toFixed(6)}`,
  };
  return c;
}
