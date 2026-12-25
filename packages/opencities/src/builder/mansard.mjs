// Outlines and roofs for old, dense cities, where houses share walls, stand around courtyards and have steep metal or slate roofs.
import { area, boxOf, inside, simplify, tidy } from "./geo.mjs";

/** The smallest courtyard that is left open, in square meters. */
const YARD = 30;

/** Joins an outline to its courtyards by a slit too thin to see, because a building on the map is a single line. */
export function cut(ring, holes) {
  let out = ring;
  // A courtyard may touch the outline, so a few corners can fall on it.
  for (const h of holes.map((h) => tidy(simplify(h, 0.7))).filter((h) => h && h.length <= 1000 && area(h) > YARD && h.filter((q) => inside(q, ring)).length >= h.length * 0.9)) {
    let best = Infinity, at = [0, 0];
    out.forEach((p, i) => h.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) [best, at] = [d, [i, j]]; }));
    const [i, j] = at, back = [...h.slice(0, j + 1).reverse(), ...h.slice(j).reverse()];
    out = [...out.slice(0, i + 1), ...back, ...out.slice(i)];
  }
  return out;
}

/** The two sides of each slit, which are inside the building and never slope. */
export const slits = (ring) => ring.slice(0, 50).reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return ring.some((a, j) => j !== i && a[0] === q[0] && a[1] === q[1] && ring[(j + 1) % ring.length][0] === p[0] && ring[(j + 1) % ring.length][1] === p[1]) ? sum + 2 ** i : sum; }, 0);

const CELL = 80;
/** For each building, which of its sides touch a neighbor that is about as tall. Side `i` adds 2 to the power of `i`. */
export function sharedWalls(found) {
  const grid = new Map();
  for (const b of found) for (let x = Math.floor(b.box[0] / CELL); x <= Math.floor(b.box[2] / CELL); x++) for (let y = Math.floor(b.box[1] / CELL); y <= Math.floor(b.box[3] / CELL); y++) { const k = `${x},${y}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
  return (b) => {
    let sum = 0;
    const slit = slits(b.ring), height = b.official?.eaves ?? b.height;
    b.ring.slice(0, 50).forEach((p, i) => {
      const q = b.ring[(i + 1) % b.ring.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      // Two meters past the middle of the side.
      const at = (m) => [(p[0] + q[0]) / 2 + ((q[1] - p[1]) / len) * m, (p[1] + q[1]) / 2 - ((q[0] - p[0]) / len) * m], spot = at(3);
      if (Math.floor(slit / 2 ** i) % 2 || (grid.get(`${Math.floor(spot[0] / CELL)},${Math.floor(spot[1] / CELL)}`) ?? []).some((o) => o !== b && (o.official?.eaves ?? o.height) > height - 4 && inside(spot, o.ring))) sum += 2 ** i;
    });
    return sum;
  };
}

const ROOF = { zinc: ["#8b949b", "#959da2", "#7f8990", "#9aa0a3"], slate: ["#59616a", "#646b73"], tile: ["#96614a", "#8a5f4c"] }, WALL = { brick: "#a2684f", millstone: "#b59a72", concrete: "#c6c0b4" };

/** The pieces of a palace, as buildings of their own. */
export const piecesOf = (b) => (b.official?.pieces ?? []).flatMap((o) => {
  const half = (r) => r.map(([x, y]) => [Math.round(x * 2), Math.round(y * 2)]), outline = tidy(simplify(half(o.ring).slice(0, -1), 0.7));
  if (!outline || area(outline) < 20) return [];
  const { ring: _, holes, box: __, ...official } = o;
  return [{ ring: cut(outline, holes.map((h) => half(h).slice(0, -1))), size: area(outline), box: boxOf(outline), official: { ...official, roof: official.roof ?? b.official.roof, likely: b.official.likely }, typical: true, how: 2, height: o.eaves }];
});

/** Windows in a stone wall, for an old building whose roof is flat or too odd to shape. */
const plainRow = (b, wall) => [Math.round((b.how === 2 && !b.typical ? b.height : b.official.eaves) * 2), 0, 0, 0, 0, 4, WALL[wall] ?? "", ""];
/** A roof whose gutter, ridge and color were all measured. A house between two others keeps its walls straight there. */
function measuredRow(b, joined) {
  const { eaves, rise, shape, across, color } = b.official, sides = joined(b), low = b.how === 2 && !b.typical ? Math.max(3, b.height - rise) : eaves, kind = shape === 1 && sides ? 5 : shape;
  return [Math.round((low + rise) * 2), 0, kind, Math.round(rise * 2), kind === 5 ? sides : across, low < 30 ? 4 : 0, "", color];
}
/** A typical roof over a recorded gutter, or null for a flat one. Its color comes from the recorded material. */
export function roofRow(b, joined, roll) {
  if (b.official.rise) return measuredRow(b, joined);
  const { eaves, roof, likely, wall } = b.official, kind = roof ?? likely, wide = Math.min(b.box[2] - b.box[0], b.box[3] - b.box[1]) / 2;
  if (!ROOF[kind] || eaves < 6 || eaves > 45 || b.size < 45 || wide < 6 || (!roof && b.size > 1500)) return b.size > 400 && eaves > 6 && wall !== "concrete" && !(b.official.year >= 1940) ? plainRow(b, wall) : null;
  const rise = kind === "tile" ? 2.5 : eaves < 11 ? 2.5 : 3.2 + roll * 1.4, low = b.how === 2 && !b.typical ? b.height - rise : eaves;
  if (low < 4) return null;
  return [Math.round((low + rise) * 2), 0, 5, Math.round(rise * 2), joined(b), 4, WALL[wall] ?? "", ROOF[kind][Math.floor(roll * 97) % ROOF[kind].length]];
}
