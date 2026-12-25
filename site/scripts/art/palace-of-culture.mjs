// Draws the Palace of Culture and Science in Warsaw, for npm run landmark. Heights are meters above the sea, read from
// Poland's public laser scan, until the last step takes the ground away. Sources are in the notes in places/pl/warsaw.
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { box, grow, lift, masonry, sides } from "./masonry.mjs";

const { PI, cos, sin, abs } = Math, GROUND = 116.2, TIP = GROUND + 237;
const WALL = "ashlar #c3b290", TRIM = "stone #cbbc9d", PALE = "stone #ddd3bd", COLUMN = "stone #e2dac8", GLASS = "glass #3b4c55", FRAME = "paint #4a443b", DARK = "stone #38342e", LIT = "lamp #b8a276", ROOF = "slate #5f5e5a", COPPER = "copper #7d9a84", GOLD = "gold #c39a3c", IRON = "metal #4b4136";
const k = masonry(), { s } = k, squares = (r) => sides(box(-r, r, -r, r));
const swap = (plan) => plan.map(([x, y]) => [-x, y]).reverse(), flip = (plan) => plan.map(([x, y]) => [x, -y]).reverse();

// ---- Parts used all over ----
const pane = (f, u0, u1, y0, y1, d, cross = true) => { k.pane(GLASS, f, u0, u1, y0, y1, d); const c = (u0 + u1) / 2, h = y0 + (y1 - y0) * 0.68; k.pane(FRAME, f, c - 0.05, c + 0.05, y0, y1, d + 0.04); if (cross) k.pane(FRAME, f, u0, u1, h - 0.04, h + 0.04, d + 0.04); };
const window = (u, y0, y1, w, more) => ({ u0: u - w / 2, u1: u + w / 2, y0, y1, deep: 0.35, side: TRIM, ...more });
/** A tall groove in the wall, with a window on each floor and a carved panel under each window. The panels stand in front of one long pane, which keeps the shape light. */
const strip = (f, u, tops, y0, y1, ring) => ({
  u0: u - 1.02, u1: u + 1.02, y0, y1, deep: 0.55,
  fill: (h, d) => {
    const e = d + 0.25, panel = (a, b) => { k.pane(TRIM, f, h.u0, h.u1, a, b, e); s.quad(TRIM, f.at(h.u0, b, e), f.at(h.u1, b, e), f.at(h.u1, b, d), f.at(h.u0, b, d)); s.quad(TRIM, f.at(h.u0, a, d), f.at(h.u1, a, d), f.at(h.u1, a, e), f.at(h.u0, a, e)); };
    k.pane(GLASS, f, h.u0, h.u1, y0, y1, d); k.pane(FRAME, f, u - 0.05, u + 0.05, y0, y1, d + 0.04);
    for (const v of [-0.955, 0.955]) k.pane(TRIM, f, u + v - 0.065, u + v + 0.065, y0, y1, d + 0.2);
    panel(tops[0], y1);
    tops.forEach((t, i) => {
      panel(tops[i + 1] ?? y0, t - 2.4);
      if (t - 3.7 < y0) return;
      if (ring) k.hoop(TRIM, f, [u, t - 3.16], [[0.42, e], [0.36, e + 0.1], [0.24, e + 0.1], [0.18, e]], 10);
      else k.block(TRIM, f, u - 0.42, u + 0.42, t - 3.42, t - 2.92, e, e + 0.1);
    });
  },
});
/** A pointed stone on a pedestal. */
const obelisk = (x, n, y, tall, w, m = PALE) => { const h = (t) => y + tall * t; k.square(m, x, n, [[w * 0.62, y], [w * 0.62, h(0.2)], [w * 0.75, h(0.21)], [w * 0.75, h(0.25)], [w * 0.42, h(0.27)], [w * 0.42, h(0.33)], [w * 0.52, h(0.35)], [w * 0.36, h(0.86)], [w * 0.5, h(0.87)], [w * 0.5, h(0.9)], [0, h(1)]]); };
const ball = (x, n, y, r, m = PALE) => { k.square(m, x, n, [[r * 0.9, y], [r * 0.9, y + r], [r * 0.4, y + r * 1.4]]); k.turned(m, x, n, [[r * 0.4, y + r * 1.3], [r * 0.85, y + r * 1.65], [r, y + r * 2.3], [r * 0.85, y + r * 2.95], [r * 0.3, y + r * 3.25], [0, y + r * 3.7]], 8); };
const spot = (f, u, d) => { const [x, , z] = f.at(u, 0, d); return [x, -z]; };
/** A low wall on a roof's edge that dips between its stones. */
const scallop = (f, u0, u1, pitch, y, low, high, d0, d1, m = PALE) => {
  const n = Math.max(1, Math.round((u1 - u0) / pitch)), w = (u1 - u0) / n;
  for (let i = 0; i < n; i++) k.slab(m, f, [[u0 + i * w, y], [u0 + (i + 1) * w, y], ...[1, 0.8, 0.5, 0.2, 0].map((t) => [u0 + (i + t) * w, y + low + (high - low) * (2 * t - 1) ** 2])], d0, d1);
};
/** The carved crest in the middle of a tower's roof edge: a round-topped gable between scrolls. */
const crest = (f, u, y, w, h, d0, d1) => {
  const half = [[0.5, 0], [0.5, 0.14], [0.44, 0.16], [0.41, 0.3], [0.36, 0.38], [0.29, 0.38], [0.285, 0.55], [0.24, 0.62], [0.2, 0.62], [0.19, 0.74], [0.155, 0.87], [0.09, 0.96]];
  k.slab(PALE, f, [...half.map(([a, b]) => [u + a * w, y + b * h]), [u, y + h], ...half.map(([a, b]) => [u - a * w, y + b * h]).reverse()], d0, d1);
  k.hoop(TRIM, f, [u, y + h * 0.66], [[w * 0.15, d1], [w * 0.13, d1 + 0.18], [w * 0.1, d1 + 0.18], [w * 0.085, d1]], 14);
  k.block(PALE, f, u - w * 0.075, u + w * 0.075, y, y + h * 0.5, d1, d1 + 0.3);
  const [x, n] = spot(f, u, (d0 + d1) / 2 + 0.25); k.turned(PALE, x, n, [[w * 0.05, y + h * 0.5], [w * 0.07, y + h * 0.7], [w * 0.03, y + h * 0.85], [w * 0.06, y + h * 0.98], [w * 0.02, y + h * 1.06], [0, y + h * 1.18]], 8);
};
const rail = (f, u0, u1, y, tall, d, m = PALE) => { k.block(m, f, u0, u1, y, y + tall * 0.14, d - 0.16, d + 0.16); k.block(m, f, u0, u1, y + tall * 0.84, y + tall, d - 0.18, d + 0.18); k.row(m, f, u0, u1, 0.42, 0.18, y + tall * 0.14, y + tall * 0.84, d - 0.08, d + 0.08); };
/** A round column with a leafy capital. */
const column = (x, n, y0, y1, r) => { const c = r * 1.75; k.square(COLUMN, x, n, [[r * 1.3, y0], [r * 1.3, y0 + 0.3]]); k.turned(COLUMN, x, n, [[r * 1.22, y0 + 0.3], [r * 1.22, y0 + 0.5], [r, y0 + 0.65], [r * 0.98, y0 + (y1 - y0) * 0.4], [r * 0.86, y1 - c], [r * 0.98, y1 - c + 0.06], [r * 0.9, y1 - c + 0.15], [r * 1.12, y1 - c * 0.55], [r * 0.95, y1 - c * 0.5], [r * 1.35, y1 - 0.22]], 16); k.square(COLUMN, x, n, [[r * 1.3, y1 - 0.22], [r * 1.3, y1]]); };
/** The cornice of the lower buildings: stone brackets under a deep shelf. `y` is the top. */
const cornice = (plan, y, scale = 1) => {
  const q = (v) => y - v * scale;
  k.ledge(TRIM, plan, [[0, q(2.7)], [0.15, q(2.6)], [0.15, q(2.35)], [0.3, q(2.2)], [0.3, q(1.35)], [1.05, q(1.3)], [1.05, q(0.95)], [1.25, q(0.8)], [1.25, q(0.65)], [0.35, q(0.55)], [0.35, y], [-0.3, y], [-0.3, q(0.6)]]);
  for (const f of sides(plan)) if (f.long > 1.5) k.row(TRIM, f, -f.long / 2, f.long / 2, 1.25, 0.46, q(1.9), q(1.32), 0.3, 0.9);
};
/** A stone frame around a window, wider at its head. */
const frame = (f, u, w, y0, y1, deep = 0.32) => { for (const e of [-1, 1]) k.block(TRIM, f, u + e * (w / 2 + 0.15) - 0.15, u + e * (w / 2 + 0.15) + 0.15, y0, y1, 0, deep); k.block(TRIM, f, u - w / 2 - 0.42, u + w / 2 + 0.42, y1, y1 + 0.35, 0, deep + 0.08); k.block(TRIM, f, u - w / 2 - 0.42, u + w / 2 + 0.42, y0 - 0.22, y0, 0, deep + 0.05); };
/** A wall of the lower buildings: a small window over a ledge, and a tall one below it. */
const facade = (f, y, foot, { pitch = 5.6, tall = true, from = -f.long / 2, to = f.long / 2 } = {}) => {
  const n = Math.floor((to - from) / pitch + 0.25);
  for (let i = 0; i < n; i++) {
    const u = (from + to) / 2 + (i - (n - 1) / 2) * pitch;
    if (u - 1.4 < from || u + 1.4 > to) continue;
    // These windows are panes between raised frames, not holes, so that hundreds of them stay light.
    pane(f, u - 1, u + 1, y - 6.8, y - 4.8, 0.03); frame(f, u, 2, y - 6.8, y - 4.8);
    if (!tall) continue;
    pane(f, u - 1.2, u + 1.2, y - 17.4, y - 8.9, 0.03); frame(f, u, 2.4, y - 17.4, y - 8.9);
    for (const t of [0.34, 0.66]) k.pane(FRAME, f, u - 1.2, u + 1.2, y - 17.4 + 8.5 * t - 0.12, y - 17.4 + 8.5 * t + 0.12, 0.09);
  }
  k.wall(WALL, f, from, to, foot, y - 2.6, 0);
  k.mould(TRIM, f, from, to, [[0, y - 7.9], [0.2, y - 7.75], [0.2, y - 7.5], [0, y - 7.4]]);
  k.mould(TRIM, f, from, to, [[0.25, foot], [0.25, 118], [0, 118.2]]);
};

// ---- The clock ----
// Each dial is 6.3 m across, with its black rim. The hour hand is 2.7 m long and the minute hand 3.54 m, tails included.
const DIAL = 6.3, R = DIAL / 2, WHITE = 2.985, CLOCK = 287.4, FACE = 5.2, HOUR = 10, MINUTE = 10;
const numerals = () => {
  // Drawn one letter at a time, in meters. Every numeral stands with its foot toward the middle, so VI is upside down.
  const tall = 0.857, thick = 0.095, slab = 0.042, letter = {
    I: { w: 0.175, d: (x) => `M${x} 0h.175v${slab}h-.175zM${x + 0.0875 - thick / 2} 0h${thick}v${tall}h-${thick}zM${x} ${tall - slab}h.175v${slab}h-.175z` },
    V: { w: 0.35, d: (x) => `M${x} 0h.17v${slab}h-.17zM${x + 0.22} 0h.13v${slab}h-.13zM${x + 0.035} 0h.1L${x + 0.215} ${tall}h-.05zM${x + 0.27} 0h.035L${x + 0.215} ${tall}h-.05z` },
    X: { w: 0.35, d: (x) => `M${x} 0h.17v${slab}h-.17zM${x + 0.21} 0h.14v${slab}h-.14zM${x} ${tall - slab}h.14v${slab}h-.14zM${x + 0.18} ${tall - slab}h.17v${slab}h-.17zM${x + 0.03} 0h.105L${x + 0.32} ${tall}h-.105zM${x + 0.262} 0h.036L${x + 0.088} ${tall}h-.036z` },
  };
  return ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"].map((n, i) => {
    let x = -[...n].reduce((t, c) => t + letter[c].w, 0) / 2; const d = [...n].map((c) => { const p = letter[c].d(x); x += letter[c].w; return p; }).join("");
    return `<g transform="rotate(${i * 30})"><path fill="#15140f" d="${d}" transform="translate(0 ${-0.914 * WHITE})"/></g>`;
  }).join("");
};
// The Warsaw mermaid, in gold on every dial: a simple outline of our own, with her sword raised and her shield out.
const mermaid = `<g fill="#bf9526" stroke="#bf9526" stroke-linejoin="round" stroke-linecap="round" stroke-width=".02"><circle cx=".0" cy=".5" r=".062"/><path d="M-.05 .56C-.1 .62-.09 .7-.07 .76C-.17 .84-.19 .98-.1 1.07C-.02 1.15.1 1.14.12 1.06C.13 1.02.1 .99.06 1C.1 .93.17 .96.2 1.0C.25 1.13.12 1.27-.03 1.25C-.24 1.22-.27 .98-.15 .84C-.13 .8-.14 .74-.12 .69C-.13 .63-.1 .57-.05 .56Z M-.06 .56L.05 .56C.08 .63.06 .7.07 .76C.09 .86.04 .92-.01 1.0L-.12 .86Z"/><path d="M.13 1.0L.24 .9L.2 1.0L.27 1.06L.16 1.07Z"/><circle cx=".15" cy=".67" r=".075"/><path fill="none" stroke-width=".035" d="M-.05 .59L-.16 .56L-.17 .45"/><path fill="none" stroke-width=".022" d="M-.21 .47L-.13 .45M-.17 .47L-.2 .24"/></g>`;
const picture = (svg) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
const dial = k.addPicture(await picture(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${-R} ${-R} ${DIAL} ${DIAL}"><rect x="${-R}" y="${-R}" width="${DIAL}" height="${DIAL}" fill="#12110e"/><circle r="${WHITE}" fill="#f3f1e8"/>${Array.from({ length: 13 }, (_, i) => { const y = -2.7 + i * 0.45, x = Math.sqrt(WHITE ** 2 - y * y); return `<path d="M${-x} ${y}H${x}" stroke="#e2dfd3" stroke-width=".012"/>`; }).join("")}<circle r="${0.517 * WHITE}" fill="none" stroke="#15140f" stroke-width=".034"/>${numerals()}${mermaid}</svg>`), "lamp");
const black = k.addPicture(await picture(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#14130f"/></svg>`));
/** One hand, from its flat tail to its point. `far` and `back` are measured from the middle. */
const hand = (f, turns, d, far, back) => {
  const a = -turns * 2 * PI, draw = (points, e = d) => k.picture(black, f, [0, CLOCK], e, points, [8, 8], -a);
  draw([[0.055, 0], [0.17, far * 0.57], [0.14, far * 0.68], [0, far], [-0.14, far * 0.68], [-0.17, far * 0.57], [-0.055, 0]]);
  draw([[-0.07, 0], [-0.1, -back * 0.3], [-0.19, -back], [0.19, -back], [0.1, -back * 0.3], [0.07, 0]]);
  // Its edges, so that it is a plate and not a sheet of paper.
  const c = cos(a), e = sin(a), edge = [[0, far], [-0.17, far * 0.57], [-0.055, 0], [-0.19, -back], [0.19, -back], [0.055, 0], [0.17, far * 0.57]].map(([x, y]) => [x * c - y * e, CLOCK + x * e + y * c]);
  edge.forEach((p, i) => { const q = edge[(i + 1) % edge.length]; s.quad("paint #14130f", f.at(...p, d - 0.06), f.at(...q, d - 0.06), f.at(...q, d), f.at(...p, d)); });
};
const clock = (f) => {
  k.picture(dial, f, [0, CLOCK], 0.06, Array.from({ length: 64 }, (_, i) => [R * cos((i / 32) * PI), R * sin((i / 32) * PI)]), [DIAL, DIAL]);
  // The stone ring around it, in twelve pieces with thin joints.
  const ring = (e) => [[3.72 - e, 0], [3.7 - e, 0.15], [3.6 - e, 0.28], [3.45, 0.35 - e], [3.3, 0.31 - e], [3.18 + e, 0.18], [3.15 + e, 0]];
  k.hoop("stone #8d7a60", f, [0, CLOCK], ring(0.02), 72);
  for (let i = 0; i < 12; i++) k.hoop("stone #d3b793", f, [0, CLOCK], ring(0), 6, (i + 0.012) / 12, (i + 0.988) / 12);
  hand(f, (HOUR + MINUTE / 60) / 12, 0.24, 0.64 * WHITE, 2.7 - 0.64 * WHITE);
  hand(f, MINUTE / 60, 0.34, 0.91 * WHITE, 3.54 - 0.91 * WHITE);
  k.picture(black, f, [0, CLOCK], 0.4, Array.from({ length: 20 }, (_, i) => [0.19 * cos((i / 10) * PI), 0.19 * sin((i / 10) * PI)]), [8, 8]);
  k.hoop("paint #14130f", f, [0, CLOCK], [[0.19, 0.06], [0.19, 0.4]], 20);
};

// ---- The main tower ----
{
  const E = 20.6, M = 10.7, IN = -0.9, quarter = [[M - 21.4, -E], [M - 21.4, -E - IN], [M, -E - IN], [M, -E], [E, -E]], plan = [0, 1, 2, 3].flatMap((i) => quarter.map(([x, y]) => [[x, y], [-y, x], [-x, -y], [y, -x]][i]));
  const tops = (first, n, step) => Array.from({ length: n }, (_, i) => first - i * step), rows = tops(224.1, 14, 3.92), low = tops(168.9, 8, 3.95);
  for (const f of squares(E)) {
    for (const e of [-1, 1]) {
      s.quad(WALL, ...(e > 0 ? [f.at(M, 134, IN), f.at(M, 134, 0), f.at(M, 246, 0), f.at(M, 246, IN)] : [f.at(-M, 134, 0), f.at(-M, 134, IN), f.at(-M, 246, IN), f.at(-M, 246, 0)]));
      const u = e * 15.5, [a, b] = e > 0 ? [M, E] : [-E, -M];
      k.wall(WALL, f, a, b, 134, 246, 0, [strip(f, u, rows, 170.7, 225.3, true), strip(f, u, low, 138.6, 169.6, true),
        window(u, 240.8, 242.2, 1.4, { fill: (h, d) => k.pane(GLASS, f, h.u0, h.u1, h.y0, h.y1, d) }), window(u, 228.2, 229.6, 0.95, { fill: (h, d) => k.pane(GLASS, f, h.u0, h.u1, h.y0, h.y1, d) }),
        window(u, 233.1, 238.9, 2.1, { arch: true, deep: 1.6, fill: (h, d) => k.pane(LIT, f, h.u0, h.u1, h.y0, h.y1, d) })]);
      k.block(TRIM, f, u - 1.5, u + 1.5, 232.6, 233.1, 0, 0.5); rail(f, u - 1.05, u + 1.05, 233.1, 1.1, -0.3);
      for (const t of [-1, 1]) k.block(TRIM, f, u + t * 1.35 - 0.2, u + t * 1.35 + 0.2, 233.1, 239.6, 0, 0.2);
      k.block(TRIM, f, u - 1.8, u + 1.8, 239.6, 240, 0, 0.35);
      for (const t of [a + 0.75, b - 0.75]) k.block(TRIM, f, t - 0.45, t + 0.45, 231.9, 243, 0, 0.18);
    }
    const five = [-9.15, -4.57, 0, 4.57, 9.15];
    k.wall(WALL, f, -M, M, 134, 246, IN, five.flatMap((u) => [strip(f, u, rows, 170.7, 225.3, true), strip(f, u, low, 138.6, 169.6, true), window(u, 228.2, 229.6, 0.95, { fill: (h, d) => k.pane(GLASS, f, h.u0, h.u1, h.y0, h.y1, d) }),
      window(u, 239.1, 241.3, 2.3, { fill: (h, d) => pane(f, h.u0, h.u1, h.y0, h.y1, d) }), window(u, 232, 238.2, 2.3, { deep: 1.8, fill: (h, d) => k.pane(LIT, f, h.u0, h.u1, h.y0, h.y1, d) })]));
    for (const u of five) { rail(f, u - 1.15, u + 1.15, 232, 1.1, IN - 0.3); k.block(TRIM, f, u - 1.3, u + 1.3, 238.35, 238.95, IN, IN + 0.15); }
    for (const u of [-6.86, -2.29, 2.29, 6.86]) {
      // The grooved piers between the tall openings, and lower down the four half columns with pale caps.
      for (const t of [-0.55, 0.55]) k.block(TRIM, f, u + t - 0.32, u + t + 0.32, 231.9, 242, IN, IN + 0.25);
      k.block(TRIM, f, u - 1, u + 1, 242, 242.6, IN, IN + 0.4);
      k.block(WALL, f, u - 0.85, u + 0.85, 142, 170, IN, IN + 0.75); k.block(TRIM, f, u - 1.05, u + 1.05, 170, 170.9, IN, IN + 0.95);
      k.block(WALL, f, u - 0.62, u + 0.62, 170.9, 172.6, IN, IN + 0.75); k.block(PALE, f, u - 0.8, u + 0.8, 172.6, 173.1, IN, IN + 0.9); k.block(PALE, f, u - 0.62, u + 0.62, 173.1, 174, IN, IN + 0.75); k.block(PALE, f, u - 0.8, u + 0.8, 174, 174.3, IN, IN + 0.9);
    }
    // Three short grooves over each pier, under the top cornice's ledge.
    for (const u of [-19.2, -18.1, -12.9, -11.8, 11.8, 12.9, 18.1, 19.2]) k.block(TRIM, f, u - 0.32, u + 0.32, 228, 230, 0, 0.16);
    for (const u of [-6.86, -2.29, 2.29, 6.86]) for (const t of [-0.8, 0, 0.8]) k.block(TRIM, f, u + t - 0.25, u + t + 0.25, 228, 230, IN, IN + 0.16);
  }
  const line = (y0, y1, out) => k.ledge(TRIM, plan, [[0, y0], [out * 0.6, y0 + 0.08], [out, (y0 + y1) / 2], [out, y1 - 0.05], [0, y1 + 0.12]]);
  line(231.1, 231.8, 0.45); line(230.2, 230.6, 0.2); line(227.1, 227.8, 0.4); line(225.7, 226.1, 0.2); line(170, 170.6, 0.35); line(242.7, 243.2, 0.25);
  k.ledge(TRIM, plan, [[0, 244.6], [0.2, 244.8], [0.2, 245.1], [0.3, 245.2], [0.3, 247.2], [1.05, 247.35], [1.05, 247.9], [1.25, 248.05], [1.25, 248.4], [-0.6, 248.5]]);
  for (const f of sides(plan)) if (f.long > 2) k.row(TRIM, f, -f.long / 2 + 0.1, f.long / 2 - 0.1, 1.45, 0.62, 245.4, 247.25, 0.3, 0.98);
  k.lid(ROOF, box(-E, E, -E, E), 248.45); s.skin(WALL, [248.4, 250].map((y) => lift(box(-18, 18, -18, 18), y)), { cap: false }); k.lid(ROOF, box(-18, 18, -18, 18), 250);
  for (const f of squares(E)) {
    for (const e of [-1, 1]) { const u = e * 15.6; scallop(f, u - 4.4, u + 4.4, 2.2, 248.45, 1.5, 2.3, -0.75, -0.35); crest(f, u, 248.45, 6.2, 5.7, -0.8, -0.3); obelisk(...spot(f, e * 11.5, -0.6), 248.45, 9.5, 0.95); for (const t of [12.9, 18.2]) ball(...spot(f, e * t, -0.6), 250, 0.75); }
    for (let i = 0; i < 9; i++) rail(f, -9.9 + i * 2.2, -7.7 + i * 2.2, 248.45, 1.9, IN - 0.5);
    for (const u of [-6.9, -2.3, 2.3, 6.9]) obelisk(...spot(f, u, IN - 0.5), 248.45, 4.2, 0.62);
    for (const u of [-9.3, -4.6, 0, 4.6, 9.3]) ball(...spot(f, u, IN - 0.5), 248.45, 0.75);
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) obelisk(a * 19.7, b * 19.7, 248.45, 9.5, 1.05);
}

// ---- The part above the main tower, with the open arches ----
{
  const E = 8.55, plan = box(-E, E, -E, E), arches = [-6.17, -3.62, 0, 3.62, 6.17];
  for (const f of sides(plan)) {
    k.wall(WALL, f, -E, E, 250, 281, 0, [...arches.map((u) => window(u, 270.8, 275.4, 1.55, { arch: true, deep: 1.7, fill: (h, d) => k.pane(DARK, f, h.u0, h.u1, h.y0, h.y1, d) })),
      ...[-5.6, 0, 5.6].map((u) => ({ u0: u - 1.9, u1: u + 1.9, y0: 252.5, y1: 265.2, deep: 0.25, fill: (h, d) => { k.pane(WALL, f, h.u0, h.u1, h.y0, h.y1, d); k.block(WALL, f, u - 1.1, u + 1.1, 253.4, 264.2, d, d + 0.16); } })),
      ...arches.map((u) => ({ u0: u - 0.72, u1: u + 0.72, y0: 278.2, y1: 279.5, deep: 0.18, fill: (h, d) => k.pane(TRIM, f, h.u0, h.u1, h.y0, h.y1, d) }))]);
    for (const [u, w] of [[-8.05, 0.45], [-4.9, 0.28], [-2.1, 0.62], [2.1, 0.62], [4.9, 0.28], [8.05, 0.45]]) { k.block(TRIM, f, u - w, u + w, 270.4, 276.3, 0, 0.3); k.block(TRIM, f, u - w - 0.12, u + w + 0.12, 276, 276.6, 0, 0.42); k.block(TRIM, f, u - w, u + w, 278, 279.7, 0, 0.2); }
    for (const u of arches) if (u) rail(f, u - 0.77, u + 0.77, 270.8, 1, -0.25);
    k.row(TRIM, f, -E, E, 1.1, 0.5, 267.8, 269.4, 0, 0.62);
    // The balcony under the middle arch.
    k.block(TRIM, f, -1.3, 1.3, 270, 270.45, 0, 1.6); k.slab(TRIM, f, [[-0.9, 268.2], [0.9, 268.2], [1.1, 270], [-1.1, 270]], 0.4, 1.1); rail(f, -1.3, 1.3, 270.45, 1.25, 1.45);
    for (const u of [-6.9, -3.4, 0, 3.4, 6.9]) rail(f, u - 1.5, u + 1.5, 280.95, 1.05, 0.15);
    for (const u of [-4.9, -2, 2, 4.9]) obelisk(...spot(f, u, 0.15), 280.95, 3.6, 0.5);
  }
  k.ledge(TRIM, plan, [[0, 267.4], [0.25, 267.6], [0.25, 267.9]]); k.ledge(TRIM, plan, [[0, 269.3], [0.7, 269.4], [0.85, 269.7], [0.85, 270.2], [0, 270.45]]);
  k.ledge(TRIM, plan, [[0, 276.6], [0.35, 276.8], [0.7, 277.3], [0.7, 277.7], [0, 277.95]]); k.ledge(TRIM, plan, [[0, 279.7], [0.35, 279.9], [0.6, 280.5], [0.6, 280.9], [-0.4, 280.95]]);
  k.lid(ROOF, plan, 280.95);
  for (const a of [-1, 1]) for (const b of [-1, 1]) obelisk(a * 8.3, b * 8.3, 280.95, 5.1, 0.85);
}

// ---- The clock stage, its copper roof and the spire ----
{
  const plan = box(-FACE, FACE, -FACE, FACE), PINK = "ashlar #d0b08c", base = grow(plan, 0.35);
  s.skin("ashlar #a89a7e", [279, 283.3].map((y) => lift(base, y)), { cap: false }); k.ledge(TRIM, base, [[0, 283.1], [0.2, 283.25], [0.2, 283.5], [-0.4, 283.65]]);
  for (const f of sides(plan)) {
    k.pane(PINK, f, -FACE, FACE, 283.5, 291.3, 0); clock(f);
    for (const e of [-1, 1]) k.block("stone #d6cab4", f, e * (FACE - 0.425) - 0.425, e * (FACE - 0.425) + 0.425, 283.6, 291.2, 0, 0.15);
    // The carved band over the clock: five short piers, and a pointed ornament in each gap.
    k.pane(WALL, f, -FACE, FACE, 292.2, 296.8, 0.1);
    const piers = [-4.75, -2.4, 0, 2.4, 4.75];
    for (const u of piers) { k.block(TRIM, f, u - 0.42, u + 0.42, 292.4, 296.5, 0.1, 0.45); k.block(TRIM, f, u - 0.52, u + 0.52, 296, 296.5, 0.1, 0.55); }
    for (let i = 0; i < 4; i++) { const u = (piers[i] + piers[i + 1]) / 2; for (const e of [-1, 1]) k.slab(TRIM, f, e > 0 ? [[u + 0.36, 292.6], [u + 0.62, 292.6], [u + 0.13, 296], [u - 0.02, 295.4]] : [[u - 0.62, 292.6], [u - 0.36, 292.6], [u + 0.02, 295.4], [u - 0.13, 296]], 0.1, 0.32); k.block(TRIM, f, u - 0.35, u + 0.35, 293.7, 293.95, 0.1, 0.26); }
    k.row(TRIM, f, -FACE - 0.3, FACE + 0.3, 0.8, 0.36, 296.75, 297.3, 0.1, 0.75);
    const R1 = 0.95; for (const y of [298.65, 299.05]) k.block(IRON, f, -FACE - R1, FACE + R1, y - 0.03, y + 0.03, R1 - 0.03, R1 + 0.03); k.row(IRON, f, -FACE - R1, FACE + R1, 1.1, 0.05, 298.2, 299.05, R1 - 0.03, R1 + 0.03);
  }
  k.ledge(TRIM, plan, [[0, 291.2], [0.25, 291.35], [0.35, 291.8], [0.6, 291.95], [0.6, 292.25], [0.1, 292.4]]);
  k.ledge(TRIM, plan, [[0.1, 296.4], [0.35, 296.6], [0.35, 297.2], [0.85, 297.35], [0.85, 297.75], [1.1, 297.95], [1.1, 298.2], [0, 298.25]]); k.lid(COPPER, grow(plan, 0.9), 298.24);
  k.square(COPPER, 0, 0, [[5.6, 298.2], [5.45, 298.6], [4.4, 299.7], [3.5, 301.1], [2.75, 302.7], [2.2, 304.1], [1.95, 304.9], [2.2, 304.95], [2.2, 305.15]]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const at = [[5.55, 298.5], [4.45, 299.75], [3.55, 301.15], [2.8, 302.75], [2, 304.95]].map(([r, y]) => [a * r, y, b * r]); for (let i = 0; i < 4; i++) s.bar(COPPER, at[i], at[i + 1], 0.22); }
  // A lattice of gilded steel around a dark core.
  k.turned(IRON, 0, 0, [[1.1, 305], [0.95, 310.6]], 12);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const p = (n, l) => { const a = (n / 8) * 2 * PI, r = 1.95 - l * 0.12; return [r * cos(a), 305.1 + l * 1.35, r * sin(a)]; }; s.bar(GOLD, p(i, j), p(i, j + 1), 0.13); s.bar(GOLD, p(i, j), p(i + 1, j + 1), 0.08); s.bar(GOLD, p(i, j + 1), p(i + 1, j + 1), 0.1); }
  k.turned(IRON, 0, 0, [[1.3, 310.4], [2.1, 311], [2.55, 311.8]], 24); k.turned("glass #8a5a2a", 0, 0, [[2.55, 311.8], [2.65, 312.4], [2.55, 313]], 24); k.turned(IRON, 0, 0, [[2.6, 313], [2.2, 313.8], [1.7, 314.3], [1.5, 315], [2.05, 315.2], [2.05, 315.5]], 24);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, p = (y) => [1.95 * cos(a), y, 1.95 * sin(a)], q = ((i + 1) / 12) * 2 * PI; s.bar(IRON, p(315.5), p(316.5), 0.05); s.bar(IRON, p(316.5), [1.95 * cos(q), 316.5, 1.95 * sin(q)], 0.05); }
  k.turned(GOLD, 0, 0, [[0.85, 315.5], [0.82, 318], [0.92, 318.1], [0.92, 318.4], [0.78, 318.5], [0.72, 323], [0.85, 323.1], [0.85, 323.4], [0.66, 323.5], [0.6, 332.6], [0.8, 332.7], [0.8, 333], [0.56, 333.1], [0.5, 339.4]], 16);
  // Four flat blades hidden inside the mast. Without them the shape for far away loses it, because so thin a tube is simplified to nothing.
  for (const [y0, y1, w0, w1] of [[315, 339.4, 0.76, 0.48], [339.4, 348.4, 0.4, 0.4]]) for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const p = (e, y, w) => [a * 0.03 + b * e * w, y, b * 0.03 - a * e * w]; s.quad(GOLD, p(-1, y0, w0), p(1, y0, w0), p(1, y1, w1), p(-1, y1, w1)); }
  // The square cage of antennas, the round lattice, and the five panels under the tip.
  for (let j = 0; j < 7; j++) { const y = 323.6 + j * 1.45; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { s.bar(GOLD, [a * 0.5, y, b * 0.5], [a * 1.2, y, b * 1.2], 0.09); s.bar(GOLD, [a * 1.2 - b * 0.55, y, b * 1.2 - a * 0.55], [a * 1.2 + b * 0.55, y, b * 1.2 + a * 0.55], 0.1); s.bar("metal #d8d6cf", [a * 1.22, y - 0.5, b * 1.22], [a * 1.22, y + 0.5, b * 1.22], 0.12); } }
  const RUST = "metal #7a5632"; for (let i = 0; i < 10; i++) { const p = (n, y, r) => { const a = (n / 10) * 2 * PI; return [r * cos(a), y, r * sin(a)]; }, l = [[0.55, 339.3], [1.2, 340], [1.35, 340.9], [1.2, 341.8], [0.55, 342.5]]; for (let j = 0; j < 4; j++) { s.bar(RUST, p(i, l[j][1], l[j][0]), p(i, l[j + 1][1], l[j + 1][0]), 0.1); s.bar(RUST, p(i, l[j][1], l[j][0]), p(i + 1, l[j][1], l[j][0]), 0.1); } }
  k.turned(GOLD, 0, 0, [[0.45, 339.3], [0.42, 342.9]], 12);
  for (let i = 0; i < 5; i++) { const y = 342.9 + i * 1.09; k.turned("gold #d3a945", 0, 0, [[0.4, y], [0.575, y + 0.05], [0.575, y + 0.95], [0.4, y + 1]], 8); }
  k.turned(GOLD, 0, 0, [[0.2, 348.3], [0.16, 349.3], [0.07, 349.4], [0.05, TIP]], 8);
}

// ---- The four lower towers at its corners ----
for (const a of [-1, 1]) for (const b of [-1, 1]) {
  const plan = a > 0 ? (b > 0 ? box(13.9, 32, 17.3, 35.6) : flip(box(13.9, 32, 17.3, 35.6))) : b > 0 ? swap(box(13.9, 32, 17.3, 35.6)) : flip(swap(box(13.9, 32, 17.3, 35.6)));
  const tops = Array.from({ length: 7 }, (_, i) => 168.3 - i * 3.93), cx = a * 22.95, cy = b * 26.45, glass = (f) => (h, d) => k.pane(GLASS, f, h.u0, h.u1, h.y0, h.y1, d);
  for (const f of sides(plan)) {
    const out = f.out[0] * cx + f.out[1] * cy > 0, L = f.long / 2;
    k.wall(WALL, f, -L, L, 141.6, 180, 0, [-3.73, 0, 3.73].flatMap((u) => [strip(f, u, tops, 142.2, 168.9, false), window(u, 170.4, 171.2, 0.8, { fill: glass(f) }), window(u, 173, 178.4, 1.95, { deep: 1.7, fill: (h, d) => k.pane(LIT, f, h.u0, h.u1, h.y0, h.y1, d) })]));
    k.pane(WALL, f, -L - 0.5, L + 0.5, 134, 141.4, 0.5);
    for (const u of [-3.73, 0, 3.73]) { rail(f, u - 0.97, u + 0.97, 173, 1.1, -0.3); for (const e of [-1, 1]) k.block(TRIM, f, u + e * 1.2 - 0.14, u + e * 1.2 + 0.14, 173, 178.7, 0, 0.14); k.block(TRIM, f, u - 1.4, u + 1.4, 178.6, 178.95, 0, 0.22); }
    // Stones along the edge, with the crest in the middle.
    scallop(f, -L, L, 2.35, 182.2, 0.7, 1.5, -0.55, -0.15); crest(f, 0, 182.2, 7.6, 5.8, -0.65, -0.1);
    for (const e of [-1, 1]) { obelisk(...spot(f, e * 5.5, -0.35), 182.2, 5.7, 0.75); ball(...spot(f, e * 3.95, -0.35), 183, 0.62); if (out) obelisk(...spot(f, e * 7.1, -0.35), 182.2, 4.2, 0.6); }
  }
  k.ledge(TRIM, plan, [[0.5, 141.2], [0.7, 141.4], [0.7, 141.7], [0, 142.1]]); k.ledge(TRIM, plan, [[0, 169.5], [0.25, 169.65], [0.25, 169.95], [0, 170.1]]); k.ledge(TRIM, plan, [[0, 172.2], [0.4, 172.4], [0.4, 172.8], [0, 173]]);
  k.ledge(TRIM, plan, [[0, 179.2], [0.15, 179.35], [0.15, 180.8], [0.35, 181], [0.75, 181.4], [0.75, 181.8], [0.9, 181.9], [0.9, 182.15], [-1.2, 182.2]]);
  s.skin(WALL, [182.2, 174].map((y) => lift(grow(plan, -1.2), y)), { cap: false }); k.lid(ROOF, plan, 174);
  for (const [x, y] of plan) obelisk(cx + (x - cx) * 0.955, cy + (y - cy) * 0.955, 182.2, 5.7, 0.8);
}

// ---- The lower buildings ----
/** Columns under a stone beam in front of a side. */
const portico = (f, wide, deep, us, y, foot, r, { plinth = 0.8, name } = {}) => {
  const plan = [f.at(-wide / 2, 0, 0), f.at(-wide / 2, 0, deep), f.at(wide / 2, 0, deep), f.at(wide / 2, 0, 0)].map(([x, , z]) => [x, -z]), beam = y - 4.7, floor = foot + plinth;
  s.skin(COLUMN, [y - 4.7, y - 2.4].map((h) => lift(grow(plan, -0.35), h)), { cap: false }); k.lid(TRIM, grow(plan, -0.35), beam, true); k.lid(ROOF, plan, y - 0.35);
  for (const g of sides(plan)) if (g.out[0] * f.out[0] + g.out[1] * f.out[1] > -0.5) k.row(TRIM, g, -g.long / 2, g.long / 2, 0.8, 0.4, y - 1.85, y - 1.3, -0.1, 0.55);
  k.ledge(COLUMN, plan, [[-0.35, y - 3.35], [-0.2, y - 3.25], [-0.2, y - 3.1], [-0.35, y - 3]]); k.ledge(COLUMN, plan, [[-0.35, y - 2.5], [-0.1, y - 2.3], [-0.1, y - 1.3], [0.7, y - 1.2], [0.7, y - 0.8], [0.85, y - 0.7], [0.85, y - 0.5], [0, y - 0.4], [0, y], [-0.4, y], [-0.4, y - 0.4]]);
  for (const u of us) { column(...spot(f, u, deep - 0.35 - r * 1.15), floor, beam, r); }
  for (const u of [us[0], us.at(-1)]) for (let d = deep - 0.35 - r * 1.15 - 4.2; d > r * 2; d -= 4.2) column(...spot(f, u, d), floor, beam, r);
  for (let i = 0; i < Math.round(plinth / 0.16); i++) { const e = (Math.round(plinth / 0.16) - i) * 0.34; k.block("stone #b9b2a2", f, -wide / 2 - 0.2, wide / 2 + 0.2, foot, foot + (i + 1) * 0.16, 0, deep + e); }
  if (name) { const w = name.wide, h = (w * name.size[1]) / name.size[0]; k.picture(name.id, f, [0, y - 3.0], deep - 0.18, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], [w, h]); }
};
/** Tall doors in the wall behind a portico. */
const doors = (f, us, foot, tall) => { for (const u of us) { k.block(TRIM, f, u - 1.7, u + 1.7, foot, foot + tall + 0.5, 0, 0.2); k.pane(GLASS, f, u - 1.25, u + 1.25, foot, foot + tall, 0.24); for (const t of [-1.25, 0, 1.25]) k.pane(FRAME, f, u + t - 0.07, u + t + 0.07, foot, foot + tall, 0.28); for (const t of [0.35, 0.7]) k.pane(FRAME, f, u - 1.25, u + 1.25, foot + tall * t - 0.07, foot + tall * t + 0.07, 0.28); } };
/** A raised box on a roof, with stones along its edge. */
const crown = (plan, from, y, { pitch = 3.4, tall = 2.2, crested = [] } = {}) => {
  s.skin(WALL, [from, y].map((h) => lift(plan, h)), { cap: false }); k.lid(ROOF, plan, y - 0.25);
  k.ledge(TRIM, plan, [[0, y - 1.7], [0.25, y - 1.55], [0.25, y - 1.1], [0.7, y - 0.95], [0.7, y - 0.6], [0, y - 0.45], [0, y], [-0.5, y], [-0.5, y - 0.25]]);
  sides(plan).forEach((f, i) => {
    const L = f.long / 2, n = Math.round(f.long / pitch);
    k.row(TRIM, f, -L, L, 0.9, 0.4, y - 1.5, y - 1, 0.2, 0.6); scallop(f, -L, L, pitch, y, 0.35, 1.1, -0.45, -0.1);
    const c = crested.includes(i); if (c) crest(f, 0, y, 8, 5, -0.6, -0.05);
    for (let j = 0; j < n; j++) { const u = -L + (j * f.long) / n + (j ? 0 : 0.35); if (!c || abs(u) > 4) obelisk(...spot(f, u, -0.3), y, j ? tall : tall * 1.5, j ? 0.5 : 0.7); }
  });
};
const FOOT = 114.4, LOW = 136.9;
{
  const arc = Array.from({ length: 25 }, (_, i) => { const a = PI / 2 + (i / 24) * PI; return [-87 + 37 * cos(a), 37 * sin(a)]; });
  const half = [[37.5, 37], [35, 37], [35, 64], [87.5, 64], [87.5, 126], [49, 126], [49, 124.5], [44, 124.5], [44, 110], [49, 110], [49, 77], [16.5, 77], [16.5, 36], [-16.5, 36], [-16.5, 77], [-49, 77], [-49, 110], [-44, 110], [-44, 124.5], [-49, 124.5], [-49, 126], [-87.5, 126], [-87.5, 64], [-37, 64], [-37, 35], [-49, 35], [-49, 38], [-67, 38], [-67, 42], [-87, 42]];
  const plan = [...half, ...arc, ...flip(half)];
  k.lid(ROOF, plan, LOW - 0.5); cornice(plan, LOW);
  for (const f of sides(plan)) if (f.long < 5 && f.mid[0] < -86) facade(f, LOW, 128, { tall: false, pitch: 4.8 }); else facade(f, LOW, FOOT);
  // The outer ring of the Congress Hall is one step lower.
  const outer = Array.from({ length: 37 }, (_, i) => { const a = PI / 2 + (i / 36) * PI; return [-87 + 40.3 * cos(a), 40.3 * sin(a)]; }), shut = [...outer, [-86, -40.3], [-86, 40.3]];
  k.lid(ROOF, shut, 130.4);
  k.ledge(TRIM, shut, [[0, 127.6], [0.2, 127.8], [0.2, 128.9], [0.6, 129.2], [0.6, 129.7], [0.8, 129.8], [0.8, 130.1], [0, 130.2], [0, 130.7], [-0.4, 130.7], [-0.4, 130.3]]);
  const doorways = [8, 9, 17, 18, 26, 27];
  sides(shut).slice(0, 36).forEach((f, i) => {
    const L = f.long / 2;
    if (doorways.includes(i)) { k.pane(DARK, f, -L, L, FOOT, 127.7, -2.4); k.pane(GLASS, f, -L + 0.4, L - 0.4, FOOT + 1, 125.4, -2.35); for (const t of [-1, 0, 1]) k.pane(FRAME, f, t - 0.06, t + 0.06, FOOT + 1, 125.4, -2.3); for (const y of [118.5, 121.5]) k.pane(FRAME, f, -L + 0.4, L - 0.4, y - 0.06, y + 0.06, -2.3); for (const t of [-0.75, 0.75]) column(...spot(f, t, -0.7), FOOT + 0.8, 127.6, 0.55); }
    else k.wall(WALL, f, -L, L, FOOT, 127.7, 0, i % 3 ? [] : [window(0, 118.5, 125.2, 1.8, { fill: (h, d) => pane(f, h.u0, h.u1, h.y0, h.y1, d) })]);
    if (!doorways.includes(i)) k.block(TRIM, f, -L - 0.25, -L + 0.25, FOOT, 127.7, 0, 0.18);
  });
  // The drum over the hall, in rings.
  k.lid(ROOF, box(-81.7, -65.8, -34, 34), 140.6); s.skin(WALL, [136, 140.2].map((y) => lift(box(-81.7, -65.8, -34, 34), y)), { cap: false }); k.ledge(TRIM, box(-81.7, -65.8, -34, 34), [[0, 139.6], [0.5, 140], [0.5, 140.4], [0, 140.5], [0, 141.4], [-0.5, 141.4], [-0.5, 140.6]]);
  k.lid(ROOF, box(-66, -56.2, -19.7, 19.7), 140.55); s.skin(WALL, [136, 140.6].map((y) => lift(box(-66, -56.2, -19.7, 19.7), y)), { cap: false }); k.ledge(TRIM, box(-66, -56.2, -19.7, 19.7), [[0, 139.6], [0.5, 140], [0.5, 140.4], [0, 140.5], [0, 141.4], [-0.5, 141.4], [-0.5, 140.6]]);
  for (const b of [-1, 1]) for (const x of [-81.2, -66.3]) obelisk(x, b * 33.4, 141.4, 4, 0.8);
  k.turned(WALL, -87.3, 0, [[26.5, 136], [26.5, 139.6]], 72); k.turned(TRIM, -87.3, 0, [[26.5, 139.5], [27, 139.9], [27, 140.4], [26.5, 140.5], [26.5, 141.2], [26, 141.2], [26, 140.6], [23.4, 140.6]], 72);
  k.turned(WALL, -87.3, 0, [[23.4, 140.5], [23.4, 143.4]], 72); k.turned(TRIM, -87.3, 0, [[23.4, 143.3], [23.9, 143.6], [23.9, 144], [22, 144.1], [22, 145.3], [21.3, 145.3], [21.3, 144.5]], 72); k.turned(ROOF, -87.3, 0, [[21.4, 144.5], [2.6, 145]], 72); k.turned("metal #b9bcba", -87.3, 0, [[2.6, 144.9], [2.6, 146.4], [0.3, 147]], 20);
  // The glass roof between the hall and the tower.
  s.skin("metal #a9adab", [136, 139].map((y) => lift(box(-47, -22, -18.5, 18.5), y)), { cap: false }); for (let i = 0; i < 9; i++) { const y0 = -18.5 + i * (37 / 9), y1 = y0 + 37 / 9, m = (y0 + y1) / 2, p = (x, h, y) => [x, h, -y]; s.quad("glass #6d8588", p(-47, 139, y0), p(-22, 139, y0), p(-22, 140.9, m), p(-47, 140.9, m)); s.quad("glass #6d8588", p(-22, 139, y1), p(-47, 139, y1), p(-47, 140.9, m), p(-22, 140.9, m)); s.tri("glass #6d8588", p(-22, 139, y0), p(-22, 139, y1), p(-22, 140.9, m)); s.tri("glass #6d8588", p(-47, 139, y1), p(-47, 139, y0), p(-47, 140.9, m)); }
}
for (const b of [1, -1]) {
  const way = (plan) => (b > 0 ? plan : flip(plan)), out = b > 0 ? 2 : 0;
  // The two links beside the Congress Hall.
  const link = sides(way(box(-82.5, -69, 40, 65)));
  for (const f of link.filter((g) => abs(g.out[0]) > 0.5)) { facade(f, LOW, FOOT); k.mould(TRIM, f, -f.long / 2, f.long / 2, [[0, LOW - 2.7], [0.3, LOW - 2.3], [0.3, LOW - 1.35], [1.05, LOW - 1.3], [1.05, LOW - 0.9], [0.35, LOW - 0.5], [0.35, LOW - 0.45]]); }
  k.lid(ROOF, box(-82.8, -68.7, b > 0 ? 40 : -65, b > 0 ? 65 : -40), LOW - 0.45);
  // The four corner blocks: theaters, the museum of technology and the youth palace.
  for (const a of [1, -1]) {
    const at = (plan) => (a > 0 ? way(plan) : b > 0 ? swap(plan) : flip(swap(plan))), block = sides(at(box(49, 87.5, 64, 126)));
    crown(at(box(54.4, 82, 70.5, 121.8)), 136, 142.2);
    const front = block.find((f) => f.out[1] * b > 0.5), rim = block.find((f) => f.out[0] * a > 0.5), porch = [-9.4, -5.64, -1.88, 1.88, 5.64, 9.4];
    const shift = (f, u, d = 0) => ({ ...f, mid: spot(f, u, d), at: (v, y, e = 0) => f.at(v + u, y, d + e) });
    portico(shift(front, 0), 24.6, 7.6, porch, 130.7, FOOT, 0.78, { plinth: 1.6 }); doors(shift(front, 0), [-7.5, -3.76, 0, 3.76, 7.5], FOOT + 1.6, 6.5);
    // Smaller porches stand on the outer side, near both ends, and one looks at the court.
    const right = rim.at(1, 0)[2] < rim.at(0, 0)[2] ? 1 : -1;
    for (const y of [118, 73]) { const f = shift(rim, (y - 95) * right); portico(f, 12.4, 4.2, [-4.9, -1.65, 1.65, 4.9], 130.7, FOOT, 0.62, { plinth: 1.6 }); }
    const court = block.find((f) => f.out[0] * a < -0.5), side = court.at(1, 0)[2] < court.at(0, 0)[2] ? 1 : -1, g = shift(court, (117.3 - 95) * side, 5);
    portico(g, 12.4, 4.4, [-4.9, -1.65, 1.65, 4.9], 130.7, FOOT + 1, 0.62, { plinth: 1 });
  }
  // The side wing, with its own small tower and entrance.
  const neck = way(box(-15.2, 15.2, 20, 48)), wide = way(box(-18.7, 18.7, 47, 62.8)), head = way(box(-13, 13, 52, 67));
  const upper = (plan, y, sideways) => { k.lid(ROOF, plan, y - 0.6); cornice(plan, y, 0.75); for (const f of sides(plan)) { const L = f.long / 2, n = sideways ? 2 : Math.floor(f.long / 5); k.wall(WALL, f, -L, L, FOOT, y - 1.9, 0, Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 5).flatMap((u) => [y - 5.4, y - 12.4, y - 18.5, y - 24.5].map((t) => window(u, t - 2.4, t, 1.7, { fill: (h, d) => pane(f, h.u0, h.u1, h.y0, h.y1, d, false) })))); k.mould(TRIM, f, -L, L, [[0, LOW - 0.4], [0.3, LOW - 0.2], [0.3, LOW + 0.2], [0, LOW + 0.4]]); } };
  upper(neck, 147); upper(wide, 147.4, true);
  crown(head, 147, 151.6, { tall: 3.2, pitch: 3.25, crested: [0, 2] }); cornice(head, 148.4, 0.8);
  const f = sides(head)[out], L = f.long / 2;
  k.wall(WALL, f, -L, L, FOOT, 146.5, 0, [-4.6, 0, 4.6].map((u) => window(u, 139.6, 143.4, 2.2, { fill: (h, d) => pane(f, h.u0, h.u1, h.y0, h.y1, d) }))); for (const u of [-4.6, 0, 4.6]) { k.block(TRIM, f, u - 1.5, u + 1.5, 139.1, 139.6, 0, 0.4); k.block(TRIM, f, u - 1.5, u + 1.5, 143.4, 143.9, 0, 0.35); for (const e of [-1, 1]) k.block(TRIM, f, u + e * 1.3 - 0.18, u + e * 1.3 + 0.18, 139.6, 143.4, 0, 0.2); }
  for (const g of [sides(head)[1], sides(head)[3]]) k.pane(WALL, g, -g.long / 2, g.long / 2, FOOT, 146.5, 0);
  portico(f, 17.4, 5.6, [-7.2, -2.7, 2.7, 7.2], 137.2, 117, 0.88, { plinth: 1.4 }); doors(f, [-5, 0, 5], 118.4, 9);
}

// ---- The main entrance, toward the square ----
{
  const words = [1024, 72], name = { id: k.addPicture(await picture(`<svg xmlns="http://www.w3.org/2000/svg" width="${words[0]}" height="${words[1]}"><text x="512" y="60" text-anchor="middle" textLength="1000" font-family="Times New Roman, Times, serif" font-weight="bold" font-size="66" fill="#a5221c">PAŁAC KULTURY I NAUKI</text></svg>`)), wide: 25.6, size: words };
  const f = { ...sides(box(20, 37.5, -21, 21))[1] };
  portico(f, 42, 14.8, [-19.15, -15.1, -10.85, -6.5, -2.17, 2.17, 6.5, 10.85, 15.1, 19.15], 137.2, 116.2, 0.8, { plinth: 2.4, name }); doors(f, [-10.8, -6.5, -2.17, 2.17, 6.5, 10.8], 118.6, 7);
  k.block(TRIM, f, -13, 13, 126.6, 129.8, 0, 0.12); for (let i = 0; i < 13; i++) { const u = -12 + i * 2; k.turned(TRIM, ...spot(f, u, 0.12), [[0.3, 126.8], [0.42, 127.9], [0.2, 128.8], [0.24, 129.2], [0, 129.5]], 6); }
  crown(box(25.5, 45.5, -12.2, 12.2), 136, 142.9, { pitch: 3.05, tall: 1.9 });
  // The coat of arms over the entrance is only a shield between two urns here.
  const g = sides(box(25.5, 45.5, -12.2, 12.2))[1]; k.block(PALE, g, -4.6, 4.6, 136.8, 137.7, 0.5, 2.2); k.slab(PALE, g, [[-0.6, 137.7], [0.6, 137.7], [1.4, 138.6], [1.5, 140.4], [0.9, 141.1], [0, 141.5], [-0.9, 141.1], [-1.5, 140.4], [-1.4, 138.6]], 0.9, 1.7); for (const e of [-1, 1]) { ball(...spot(g, e * 3.6, 1.4), 137.7, 0.65); k.slab(PALE, g, [[e * 2.3 - 0.8, 137.7], [e * 2.3 + 0.8, 137.7], [e * 2 + 0.4, 139.4], [e * 2 - 0.4, 139.4]], 0.9, 1.6); }
}

// ---- Save ----
k.lower(GROUND); k.turn(20.2);
const out = process.argv[2]; if (!out) { console.log("Say where the .glb file goes."); process.exit(1); }
writeFileSync(out, k.save());
let count = 0, top = 0; for (const [m, p] of s.sets) { count += p.length / 9; if (p.some((v) => !Number.isFinite(v))) console.log(`${m} has a broken corner.`); for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]); }
console.log(`${count} triangles, ${top.toFixed(2)} m`);
