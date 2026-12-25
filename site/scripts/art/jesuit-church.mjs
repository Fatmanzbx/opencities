// The Jesuit church of Our Lady of Grace beside Warsaw's cathedral: a tall pink nave behind a stepped front, a round chapel end, and a slender tower with a green helmet.
// The plan follows OpenStreetMap, and the heights of the nave, aisle and tower follow GUGiK's 0.5 m surface model. The front and the belfry are drawn by eye from Commons photos.
//   node site/scripts/art/jesuit-church.mjs jesuit-church.glb
import { church } from "./church.mjs";

const PINK = "paint #d98a80", CREAM = "paint #e9dfc9", LEDGE = "paint #d6c8ad", TILE = "tile #a9553c", GREEN = "copper #6f9a86", DARK = "glass #343a42", LEAD = "lead #5d6660";
const c = church({ o: [130.5, 989.1], t: [8.8, -9.6], at: [145, 998] }), { box, turned, window, front, left, right, back } = c, W = 13.02, L = 24;
// Nave, its lower sides, the round end and the choir behind it
box(PINK, 0, W, 0.6, L, -2, 23.1); c.gable(TILE, PINK, 0, W, 0.9, L, 23.1, 33.2); box(CREAM, -0.3, W + 0.3, 1, L, 22.4, 23.1);
box(PINK, -9.5, 0.2, 1.2, 25, -2, 14.2); c.lean(TILE, PINK, -9.6, 14, 0.1, 17.2, 1.2, 25); box(CREAM, -9.8, 0, 1, 25.2, 13.5, 14.05);
const HUB = [6.9, 28.2]; turned(PINK, HUB, [[7.6, -2], [7.6, 27.4]], 24); turned(CREAM, HUB, [[7.7, 26.8], [7.95, 27.5]], 24); turned(GREEN, HUB, [[7.9, 27.5], [7.3, 29], [6, 30.8], [4.2, 32], [2, 32.6]], 24);
turned(CREAM, HUB, [[1.7, 32.3], [1.6, 35.6], [1.9, 35.8]], 8, 0.5); for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI; turned(DARK, [HUB[0] + 1.35 * Math.cos(a), HUB[1] + 1.35 * Math.sin(a)], [[0.28, 33], [0.28, 35]], 6); }
turned(GREEN, HUB, [[2, 35.8], [1.9, 36.8], [1.1, 38], [0.4, 39.2], [0.22, 41.5]], 12); c.ball(HUB, 41.8, 0.4); c.cross(HUB, 42.1, 3.5);
box(PINK, 1, 14.5, 29, 40, -2, 15.6); box(CREAM, 0.8, 14.7, 28.8, 40.2, 15.1, 15.7); c.lean(TILE, PINK, 14.8, 15.6, 7.7, 17.8, 28.8, 40.2); c.lean(TILE, PINK, 0.7, 15.6, 7.7, 17.8, 28.8, 40.2);
for (const d of [5.2, 11.6, 18]) { window(right(W), d, 1.9, 5.2, 9.6, { frame: CREAM }); window(right(W), d, 1.6, 15.6, 17.4, { frame: CREAM, arch: false }); box(CREAM, W, W + 0.35, d + 2.5, d + 3.9, -1, 16.2); }
for (const d of [-20, -14, -8]) window(left(0), d, 1.6, 18.2, 20.6, { frame: CREAM }); for (const d of [-21, -15.5, -10, -4.5]) window(left(-9.5), d, 1.4, 5, 8.6, { frame: CREAM });
for (const u of [4, 8, 12]) { window(back(40), -u, 1.3, 4, 6.8, { frame: CREAM }); window(back(40), -u, 1.3, 9.5, 12, { frame: CREAM, arch: false }); }

// Front: giant half columns under a deep ledge, a second row above it, and a gable that steps up to a small turret.
const ledge = (y, h, out, u0 = 0, u1 = W) => { box(LEDGE, u0 - out, u1 + out, 0.1 - out, 1, y, y + h * 0.55); box(CREAM, u0 - out - 0.25, u1 + out + 0.25, -0.15 - out, 1, y + h * 0.55, y + h); };
box("stone #b3aa9b", -0.4, W + 0.4, -0.4, 1, -2, 1.2);
for (const [u, w] of [[0.1, 1.9], [3.2, 1.15], [8.65, 1.15], [11, 1.9]]) { box(CREAM, u, u + w, -0.3, 1, 1.2, 9.4); box(LEDGE, u - 0.12, u + w + 0.12, -0.45, 1, 9.4, 10.7); box(CREAM, u + 0.1, u + w - 0.1, 0.05, 1, 13, 20.2); box(LEDGE, u, u + w, -0.05, 1, 20.2, 21); }
ledge(10.7, 1.9, 0.45); ledge(21, 1.7, 0.35);
const f = front(0.6); box("stone #a89e8e", 5, 8, 0.2, 1, 1.2, 5.9); window(f, 6.5, 1.9, 1.2, 4.7, { glass: "paint #3a3029" }); c.flat(LEDGE, front(0.15), [[4.7, 5.9], [8.3, 5.9], [6.5, 7.1]]);
window(f, 6.5, 1.5, 7.2, 9.6, { frame: CREAM, arch: false }); for (const u of [2.55, 10.45]) { window(f, u, 0.75, 6, 8.2, { frame: CREAM }); window(f, u, 0.75, 14.6, 17, { frame: CREAM }); } window(f, 6.5, 1.9, 14, 18.4, { frame: CREAM });
box(PINK, 2.1, 10.9, 0.5, 1.3, 22.6, 27.6); box(CREAM, 2, 2.9, 0.3, 1.3, 22.6, 27.2); box(CREAM, 10.1, 11, 0.3, 1.3, 22.6, 27.2); box(CREAM, 4.4, 5, 0.3, 1.3, 22.6, 27.2); box(CREAM, 8, 8.6, 0.3, 1.3, 22.6, 27.2); ledge(27.2, 0.9, 0.1, 2, 11); window(front(0.5), 6.5, 1.5, 23.6, 26.4, { frame: CREAM });
for (const k of [0, 1]) { const m = (u) => (k ? W - u : u), p = [[0.3, 22.7], [2.1, 22.7], [2.1, 26.4], [1.4, 24.6]].map(([u, y]) => [m(u), y]); c.flat(CREAM, front(0.5), k ? p.reverse() : p); const q = [[2.6, 28.1], [4.3, 28.1], [4.3, 31], [3.4, 29.4]].map(([u, y]) => [m(u), y]); c.flat(CREAM, front(0.5), k ? q.reverse() : q); }
box(PINK, 4.2, 8.8, 0.5, 1.3, 28.1, 31.4); box(CREAM, 4.1, 4.8, 0.3, 1.3, 28.1, 31.2); box(CREAM, 8.2, 8.9, 0.3, 1.3, 28.1, 31.2); ledge(31.2, 0.7, 0.1, 4.1, 8.9); c.flat(LEDGE, front(0.2), [[4, 31.9], [9, 31.9], [6.5, 33.8]]);
turned(PINK, [6.5, 1.2], [[0.95, 31.9], [0.9, 35]], 8, 0.5); turned(GREEN, [6.5, 1.2], [[1.15, 35], [0.7, 35.7], [0.3, 36.8]], 8, 0.5); c.ball([6.5, 1.2], 37, 0.32); c.cross([6.5, 1.2], 37.3, 3);
for (const u of [0.9, W - 0.9]) turned("stone #8f887c", [u, 0.8], [[0.5, 22.7], [0.5, 23.6], [0.3, 23.8], [0.22, 25.6], [0.05, 26.4]], 4, 0.5); for (const u of [2.5, W - 2.5, 4.4, W - 4.4]) { const y = u > 3 && u < 10 ? 32 : 28.2; turned(LEDGE, [u, 0.8], [[0.25, y], [0.15, y + 0.9]], 8); c.ball([u, 0.8], y + 1.2, 0.3); }

// Tower: a plain square foot, then eight sides with tall openings.
const T = [-0.4, 27.6], O = 0.5, eight = (m, list) => turned(m, T, list, 8, O);
turned(PINK, T, [[5.6, -2], [5.6, 29]], 4, 0.06); turned(CREAM, T, [[5.7, 28.6], [5.8, 29.2]], 4, 0.06); eight(PINK, [[4.3, 29], [4.3, 33.4]]); eight(CREAM, [[4.35, 32.4], [4.75, 33.8], [4.75, 34.4]]); eight(LEAD, [[4.9, 34.4], [4.2, 35.2]]); eight(PINK, [[4.05, 35], [4.05, 44.8]]);
eight(CREAM, [[4.2, 35], [4.2, 35.6]]); eight(CREAM, [[4.2, 37], [4.2, 37.5]]); eight(CREAM, [[4.15, 42.9], [4.2, 43.3]]); eight(CREAM, [[4.15, 44.2], [4.7, 45], [4.7, 45.3]]);
for (let i = 0; i < 8; i++) {
  const [x, , z] = c.P(...T, 0), a = (i / 8) * 2 * Math.PI, r = 4.05 * Math.cos(Math.PI / 8), n = [Math.cos(a), -Math.sin(a)], side = [-n[1] * -1, n[0] * -1], wall = (u, y, out = 0) => [x + n[0] * (r + out) + side[0] * u, y, z + n[1] * (r + out) + side[1] * u];
  for (const u of [-1.35, 1.35]) c.flat(CREAM, (q, y) => wall(q, y, 0.12), [[u - 0.32, 37.4], [u + 0.32, 37.4], [u + 0.32, 43], [u - 0.32, 43]]); window(wall, 0, 1.45, 37.7, 42.4, { glass: "paint #37322f", frame: CREAM });
}
eight(GREEN, [[4.9, 45.2], [4.3, 46], [3.6, 46.6], [3.4, 48.6], [2.5, 49.5], [2.5, 50.2]]); for (let i = 0; i < 8; i++) { const a = ((i + O) / 8) * 2 * Math.PI, q = [T[0] + 2.1 * Math.cos(a), T[1] + 2.1 * Math.sin(a)]; turned(GREEN, q, [[0.42, 50], [0.42, 53.6]], 6); } turned("paint #26302c", T, [[1.2, 50], [1.2, 53.4]], 8);
eight(GREEN, [[2.4, 53.4], [3.2, 54.1], [3.2, 54.5], [2, 55], [1.1, 55.6], [1, 56.1], [1.35, 56.9], [1.2, 57.7], [0.5, 58.7], [0.18, 60]]); for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * 2 * Math.PI, q = [T[0] + 2.5 * Math.cos(a), T[1] + 2.5 * Math.sin(a)]; turned(GREEN, q, [[0.35, 54.4], [0.4, 55.4], [0.1, 57]], 6); }
c.ball(T, 60.3, 0.4); c.cross(T, 60.6, 3.6);

if (process.argv[2] === "--at") console.log(c.where); else c.save(process.argv[2] ?? "jesuit-church.glb");
