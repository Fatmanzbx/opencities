// Saint Martin's Church on Piwna Street in Warsaw, with its waving front and the convent's tower beside it.
// The plan follows OpenStreetMap, and the heights follow GUGiK's 0.5 m surface model. The front, the windows and the tower's helmet are drawn by eye from Commons photos.
//   node site/scripts/art/st-martin.mjs st-martin.glb
import { church } from "./church.mjs";

const OCHRE = "paint #dcae72", PALE = "paint #e3c696", LEDGE = "paint #cba672", GREEN = "copper #7a9c8a", STONE = "stone #b5a88f", DARK = "paint #3a312a";
const { sin, cos, PI, abs } = Math, c = church({ o: [109.6, 931], t: [-12.7, 14.6], at: [90, 918] }), { box, turned, window, front, left, right, back } = c, W = 19.35, M = 8.6;
const n = [M - 5.9, M + 5.9], L = 45;
box(OCHRE, n[0], n[1], 1.5, L, -2, 19.6); box(PALE, n[0] - 0.35, n[1] + 0.35, 1.5, L + 0.3, 18.9, 19.6); c.gable(GREEN, OCHRE, n[0], n[1], 1.5, L, 19.6, 24.4, 0.5); c.cross([M, L - 0.2], 24.3, 2.6);
// Aisles
for (const [u0, u1, low, high, d0, d1] of [[n[1], n[1] + 5, 11, 13, 3, 36], [n[0], n[0] - 5.3, 10, 14, 3, 37]]) { box(OCHRE, Math.min(u0, u1), Math.max(u0, u1), d0, d1, -2, low); box(PALE, Math.min(u0, u1) - 0.2, Math.max(u0, u1) + 0.2, d0, d1 + 0.2, low - 0.5, low); c.lean(GREEN, OCHRE, u0, high, u1 + Math.sign(u1 - u0) * 0.3, low, d0, d1 + 0.3); }
box(OCHRE, n[0] - 3, n[0] + 8, L - 2, L + 6, -2, 5); c.lean(GREEN, OCHRE, n[0] + 8.2, 5, n[0] + 2.5, 9, L - 2, L + 6.2); c.lean(GREEN, OCHRE, n[0] - 3.2, 5, n[0] + 2.5, 9, L - 2, L + 6.2);
for (const d of [8, 14, 20, 26, 32]) { window(right(n[1]), d, 1.7, 14.4, 17.8, { frame: PALE }); window(left(n[0]), -d, 1.7, 15, 18, { frame: PALE }); window(right(n[1] + 5), d, 1.8, 4, 8, { frame: PALE }); window(left(n[0] - 5.3), -d, 1.5, 4, 7.4, { frame: PALE }); }
window(back(L), -M, 2, 12.6, 15.8, { frame: PALE }); turned(DARK, [M, L - 0.55], [[0.01, 20.9], [0.01, 21]], 6); window(back(L), -M, 1.2, 20.6, 21.9, { frame: PALE });

// The front bends in and out like a wave, and its upper half is narrower.
const wave = (u) => 0.75 * cos(((u - M) / 6) * PI) + 0.55, bend = (m, u0, u1, y0, y1, out = 0, back_ = 3.2) => { const k = Math.max(2, Math.ceil((u1 - u0) / 0.6)), r = []; for (let i = 0; i <= k; i++) { const u = u0 + ((u1 - u0) * i) / k; r.push([u, wave(u) - out]); } r.push([u1, back_], [u0, back_]); c.s.skin(m, [y0, y1].map((y) => r.map(([u, d]) => c.P(u, d, y))), { base: true }); };
const top = [M - 6.2, M + 6.2], low = [0, 17.4]; bend(STONE, ...low, -2, 1.1, 0.25); bend(OCHRE, ...low, 1, 11.4); bend(LEDGE, low[0] - 0.2, low[1] + 0.2, 10.4, 11.1, 0.35); bend(PALE, low[0] - 0.4, low[1] + 0.4, 11.1, 12, 0.7); bend(OCHRE, ...top, 12, 21.4); bend(LEDGE, top[0] - 0.1, top[1] + 0.1, 20.4, 21.2, 0.35); bend(PALE, top[0] - 0.3, top[1] + 0.3, 21.2, 22, 0.7);
for (const u of [0.7, 3.1, 5.6, 11.6, 14.1, 16.6]) turned(PALE, [u, wave(u) - 0.05], [[0.55, 1.1], [0.42, 1.5], [0.42, 9.6], [0.62, 10.4]], 10); for (const u of [3, 5.6, 11.6, 14.2]) turned(PALE, [u, wave(u) - 0.05], [[0.5, 12], [0.4, 12.6], [0.38, 19.3], [0.6, 20.4]], 10);
// Two quarter-round gables lean toward the middle.
for (const k of [-1, 1]) { const q = [[6.2, 22], ...Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * (PI / 2); return [2.3 + 3.9 * cos(a), 22 + 4.2 * sin(a)]; }), [2.3, 22]].map(([u, y]) => [M + k * u, y]); if (k < 0) q.reverse(); const at = (d) => q.map(([u, y]) => c.P(u, d, y)), a = at(0.2), b = at(2.6); for (let i = 1; i + 1 < a.length; i++) { c.s.tri(OCHRE, a[0], a[i], a[i + 1]); c.s.tri(OCHRE, b[0], b[i + 1], b[i]); } a.forEach((p, i) => { const j = (i + 1) % a.length; c.s.quad(GREEN, p, b[i], b[j], a[j]); }); }
box(OCHRE, M - 2.4, M + 2.4, 1.5, 2.6, 22, 24.4);
const wall = (u, y, out = 0) => c.P(u, wave(u) - out - 0.06, y);
window(wall, M, 2, 1.1, 4.6, { glass: DARK, frame: STONE, arch: false }); c.flat("stone #cfc8b8", (u, y) => wall(u, y, 0.1), [[M - 1.5, 6.4], [M + 1.5, 6.4], [M + 1.5, 8.6], [M - 1.5, 8.6]]); window(wall, M, 1.9, 14, 17.6, { frame: PALE }); for (const u of [4.35, 12.85]) { window(wall, u, 1, 3.6, 6.6, { glass: STONE, frame: PALE }); window(wall, u, 0.9, 14, 16.6, { glass: STONE, frame: PALE }); } for (const u of [1.9, 15.35]) { window(wall, u, 1.1, 3.8, 6.4, { frame: PALE }); }
for (const u of [0.8, 16.6]) turned("stone #7f7768", [u, 1.6], [[0.6, 12], [0.6, 13.2], [0.35, 13.4], [0.75, 14.4], [0.6, 15.2], [0.2, 15.5], [0.1, 16.3]], 10);

// The convent's tower: eight sides over a square foot, an onion helmet and a lantern.
const [x, z] = [114.3, 921.7], l = Math.hypot(12.7, 14.6), t = [-12.7 / l, 14.6 / l], T = [(x - 109.6) * t[0] + (z - 931) * t[1], (x - 109.6) * -t[1] + (z - 931) * t[0]], eight = (m, r) => turned(m, T, r, 8, 0.5);
turned("brick #a5715a", T, [[4.6, -2], [4.6, 9]], 4, 0.1); turned(OCHRE, T, [[4.6, 9], [4.6, 14]], 4, 0.1); turned(LEDGE, T, [[4.8, 13.8], [4.8, 14.3]], 4, 0.1); eight(OCHRE, [[3.8, 14], [3.8, 24]]); eight(LEDGE, [[3.9, 18.4], [3.95, 18.9]]); eight(PALE, [[3.85, 23.4], [4.35, 24.3], [4.35, 24.7]]);
for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI, r = 3.8 * cos(PI / 8), [cx, , cz] = c.P(...T, 0), e = [cos(a), -sin(a)], v = (u, y, out = 0) => [cx + e[0] * (r + out) + e[1] * u, y, cz + e[1] * (r + out) - e[0] * u]; if (i % 2 === 0) { window(v, 0, 1.1, 20, 22.6, { glass: DARK, frame: PALE }); window(v, 0, 1.1, 15.2, 17.4, { glass: DARK, frame: PALE }); } }
turned(GREEN, T, [[4.4, 24.6], [3.6, 25.4], [2.9, 25.9], [3.35, 26.9], [3.3, 27.9], [2.6, 29], [1.5, 29.7], [1.5, 30.2]], 16); turned("paint #2c332f", T, [[0.9, 30], [0.9, 32.6]], 8); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 2 * PI; turned(GREEN, [T[0] + 1.2 * cos(a), T[1] + 1.2 * sin(a)], [[0.24, 30], [0.24, 32.7]], 6); }
turned(GREEN, T, [[1.6, 32.6], [1.6, 32.9], [0.9, 33.2], [1.35, 34], [1.2, 34.8], [0.4, 35.6], [0.12, 38]], 12); c.ball(T, 38.2, 0.35); c.cross(T, 38.4, 2.4);

if (process.argv[2] === "--at") console.log(c.where); else c.save(process.argv[2] ?? "st-martin.glb");
