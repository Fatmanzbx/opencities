// Reads heights, roofs, colors and materials that OpenStreetMap records for a building or one of its sections.
import { area } from "./geo.mjs";

export const LEVEL = 3.4;
/**
 * What differs from most of the world, by country code.
 * `home`: the height of a floor in homes. In Hong Kong, 3.2 m is the middle value of 259 residential towers whose height and floors are both on the map. In Poland, 3.3 m came closest to the heights of 295 homes in Warsaw with both.
 * `lush`: open hillsides are green all year, so scrub and grassland are drawn as green ground. In a desert the same words mean bare earth.
 * `leafy`: scrub, allotments and village greens are full of trees, so they are drawn green, with a tree under each treetop in the aerial photo. Around the Dívčí hrady fields in Prague, the photo shows treetops over 59% of the scrub and 93% of the allotments.
 * `towers`: most recorded heights are towers, so a building without one is compared only with its own kind.
 */
export const LOCAL = { ae: { towers: true }, hk: { home: 3.2, lush: true, towers: true }, iq: { towers: true }, pl: { home: 3.3 }, it: { home: 3.7 }, cz: { leafy: true } };
/** Above this many meters over the sea no trees are planted, by place. Fuji's tree line is at 2,400 to 2,500 m (https://doi.org/10.3390/plants9111537, read December 24, 2026). */
export const TREELINE = { "jp/mount-fuji": 2500 };
export const ROOFS = { pyramidal: 1, cone: 1, hipped: 1, side_hipped: 1, "half-hipped": 1, dome: 2, onion: 2, gabled: 3, skillion: 4, mansard: 5 };
const NAMES = { black: "#1d1f22", white: "#f0eeea", grey: "#8c8f92", gray: "#8c8f92", lightgray: "#c9c9c6", lightgrey: "#c9c9c6", darkgray: "#6b6e71", darkgrey: "#6b6e71", brown: "#7a5a46", red: "#9c4a3c", beige: "#d9ccb2", tan: "#c8b08c", yellow: "#d8bf73", orange: "#c47a4a", green: "#6f8a6a", blue: "#6a86a3", silver: "#b4b9bd", maroon: "#6e3530", cream: "#e8dfc8", pink: "#d3a69c", lightcoral: "#b5765f" };
const MATERIALS = { brick: "#97604e", limestone: "#cfc5b0", stone: "#cdc6b8", marble: "#e8e4db", concrete: "#bdb8ae", cement_block: "#b3afa6", masonry: "#bfb29f", metal: "#9aa3aa", steel: "#98a1a8", bronze: "#5d5344", granite: "#a9a39c", sandstone: "#c2a37f", wood: "#93765a", timber_framing: "#d8cdb9", plaster: "#dcd4c4", stucco: "#dcd0bb", copper: "#7fa08c", slate: "#5e6468", roof_tiles: "#a5654c", tile: "#a5654c" };

export const number = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? (/['′]|ft/.test(v) ? n * 0.3048 : n) : null; };
/** Mappers often pick a pure color for a painted or tinted wall. In daylight the same wall looks calmer. */
const calm = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(...c), lo = Math.min(...c), mid = (hi + lo) / 2, full = hi === lo ? 0 : (hi - lo) / (1 - Math.abs(2 * mid - 1));
  if (full <= 0.45 || hi - lo < 0.2) return hex;
  const light = Math.min(0.8, Math.max(0.3, mid)), k = ((1 - Math.abs(2 * light - 1)) * 0.42) / (hi - lo);
  return "#" + c.map((v) => Math.round(Math.min(1, Math.max(0, light + (v - mid) * k)) * 255).toString(16).padStart(2, "0")).join("");
};
/** Nothing in daylight is pure black, and a tower drawn that way looks like a hole in the city. */
const visible = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), hi = Math.max(...c); return hi >= 60 ? hex : "#" + c.map((v) => Math.round(v * 0.5 + 60 - hi * 0.5).toString(16).padStart(2, "0")).join(""); };
const plainColor = (v) => { const s = (v ?? "").toLowerCase().split(";")[0].trim(); return NAMES[s] ?? (/^#[0-9a-f]{6}$/.test(s) ? s : /^#[0-9a-f]{3}$/.test(s) ? "#" + [...s.slice(1)].map((c) => c + c).join("") : ""); };
/** Mappers paint slate roofs navy blue, old copper bright turquoise and clay tiles pure red. */
export const roofColor = (v) => {
  const c = color(v);
  if (!c) return "";
  const raw = plainColor(v), [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), [red, ...rest] = [1, 3, 5].map((i) => parseInt(raw.slice(i, i + 2), 16));
  if (red > 200 && Math.max(...rest) < 90) return MATERIALS.roof_tiles;
  return b > r + 24 && Math.max(r, g, b) < 130 ? MATERIALS.slate : g > r + 24 && g >= b - 4 && g > 185 ? "#8fae9f" : c;
};
/** What is left of an old building. */
export const isRuin = (t) => /^(ruins|archaeological_site)$/.test(t.historic ?? "") || t.building === "ruins" || t.ruins === "yes";
/** Churches, arches, monuments, ruins, old city walls and aqueducts: bare stone, never rows of office windows. */
export const solemn = (t) => /^(cathedral|church|chapel|basilica|triumphal_arch|monument|pyramid|obelisk|tomb|temple|city_?walls?|aqueduct)$/.test(t.building ?? "") || /^(church|monument|memorial|tomb|city_?walls?|aqueduct)$/.test(t.historic ?? "") || t.barrier === "city_wall" || isRuin(t) || t.amenity === "place_of_worship";
export const STONE = "#cfc3ac";
export const color = (v) => { const c = plainColor(v); return c && visible(calm(c)); };
const material = (v) => MATERIALS[(v ?? "").toLowerCase().split(/[;/]/)[0]] ?? "";

/** How tall, and how we know: 2 recorded, 1 worked out from its floors, 0 a guess. */
export function heightOf(t, guess, home = LEVEL) {
  const recorded = number(t.height);
  if (recorded > 0) return [recorded, 2];
  const floors = number(t["building:levels"]);
  if (floors > 0) return [floors * (/^(apartments|residential|house|dormitory)$/.test(t.building ?? t["building:part"] ?? "") ? home : LEVEL) + (number(t["roof:height"]) ?? 0) + 0.6, 1];
  return [guess, 0];
}

/** How far above the ground a whole building starts, such as a deck across the tops of towers. 0 when it stands on the ground. */
export function underside(t, top) {
  const base = number(t.min_height) ?? (number(t["building:min_level"]) ?? 0) * LEVEL;
  return base >= 2.5 && base < top - 0.5 ? base : 0;
}

/** One section: [top, base, roof shape, roof height, slope bearing or 1 for a ridge across, look, wall color, roof color]. Heights are half meters. */
export function rowOf(t, ring, top, base = 0, bare = solemn(t)) {
  const roof = ROOFS[t["roof:shape"]] ?? 0, size = area(ring);
  let rise = roof ? number(t["roof:height"]) ?? (roof === 5 ? Math.min((top - base) * 0.3, 4.5) : Math.min((top - base) * 0.4, Math.sqrt(size) * 0.3)) : 0;
  // Some mappers give the height without its tall roof.
  if (rise > top - base + 1) { if (rise > 40) top = base + rise; else rise = top - base; }
  rise = Math.min(rise, top - base);
  const turn = roof === 4 ? Math.round(number(t["roof:direction"]) ?? 0) : t["roof:orientation"] === "across" ? 1 : 0;
  // 0 picks a facade by height, 1 glass, 2 ribbon windows, 3 no windows.
  const m = (t["building:material"] ?? "").toLowerCase(), slim = size < 45 || top - base < 2.6 || /monument|memorial|obelisk/i.test(`${t.name} ${t.historic} ${t.man_made}`);
  // Metal with many floors is the cladding of a tower with windows. Without them it is a spire or a roof.
  const look = slim || bare || (/metal|bronze|copper/.test(m) && !(number(t["building:levels"]) >= 10 && top - base > 30)) ? 3 : /concrete.*glass|glass.*concrete/.test(m) ? 2 : /glass/.test(m) ? 1 : 0;
  return [Math.round(top * 2), Math.round(base * 2), roof, Math.round(rise * 2), turn, look, color(t["building:colour"]) || material(m) || (bare ? STONE : ""), roofColor(t["roof:colour"]) || material(t["roof:material"])];
}
