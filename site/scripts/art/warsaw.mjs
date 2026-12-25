// Corrections to Warsaw's best-known buildings, written to places/pl/warsaw/buildings. Most sections come from OpenStreetMap, as they stand in scene.json.
// What is added: masts the map stops short of, and published heights.
// Run with: node site/scripts/art/warsaw.mjs, after every `npm run new` for Warsaw. Then look at the buildings again, because the map may have changed.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const { cos, sin, PI, min, max, hypot, round } = Math, PLACE = "places/pl/warsaw", BY = "pablo-mano", DAY = "2026-12-25";
const read = (f) => JSON.parse(readFileSync(`${PLACE}/${f}.json`, "utf8")), scene = read("scene"), [LAT, LON] = read("place").center, KX = 111320 * cos((LAT * PI) / 180);
/** Meters east and north of the map's center, as [latitude, longitude]. */
const spot = ([x, y]) => [LAT + y / 111320, LON + x / KX].map((v) => round(v * 1e7) / 1e7), cm = (v) => round(v * 100) / 100;
const ROOF = ["flat", "pointed", "dome", "gable", "slope"], LOOK = ["auto", "glass", "bands", "none"];

/** A building's sections on the map, with corners in meters. */
function sectionsOf(id) {
  const pairs = (l) => Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2] / 2, l[i * 2 + 1] / 2]), whole = scene.buildings.find((b) => b[0] === id);
  const parts = scene.parts.filter((p) => p[9] === id).map(([top, base, roof, rise, turn, look, wall, roofColor, , , ...l]) => ({ ring: pairs(l), base: base / 2, top: top / 2, roof: ROOF[roof], roofHeight: rise / 2, ...(roof === 4 && { slopeToward: ((turn % 360) + 360) % 360 }), ...(roof === 3 && turn && { ridge: "short" }), windows: LOOK[look], wall, roofColor }));
  if (parts.some((p) => !p.roof)) throw new Error(`${id} has a roof that a contributed building can't have`);
  if (!parts.length && !whole) throw new Error(`${id} isn't on the map any more`);
  return parts.length ? parts : [{ ring: pairs(whole.slice(2)), base: 0, top: whole[1] / 2, windows: "auto" }];
}
const middle = (ring) => { let a = 0, x = 0, y = 0; ring.forEach(([p, q], i) => { const [r, s] = ring[(i + 1) % ring.length], c = p * s - r * q; a += c; x += (p + r) * c; y += (q + s) * c; }); return [x / (3 * a), y / (3 * a)]; };
const size = (ring) => Math.abs(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + x * b - a * y; }, 0)) / 2;
const round8 = ([x, y], r, n = 8, turn = 0) => Array.from({ length: n }, (_, i) => [x + r * cos(turn + ((i + 0.5) * 2 * PI) / n), y + r * sin(turn + ((i + 0.5) * 2 * PI) / n)]);
const grown = (ring, k) => { const m = middle(ring); return ring.map((p) => p.map((v, i) => m[i] + (v - m[i]) * k)); };
/** At most 200 corners, as the check allows. The ones that change the shape least go first. */
const few = (ring) => { const r = [...ring], turn = (i) => { const a = r.at(i - 1), b = r[i], c = r[(i + 1) % r.length]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); }; while (r.length > 200) { let k = 0; for (let i = 1; i < r.length; i++) if (turn(i) < turn(k)) k = i; r.splice(k, 1); } return r; };
/** A thin pole of round pieces, from [height, radius] to the next, with a tip. */
const pole = (at, steps, wall) => steps.slice(1).map(([top, r], i) => ({ ring: round8(at, r, 6), base: steps[i][0], top, windows: "none", wall, roofColor: wall, ...(i === steps.length - 2 && { roof: "pointed", roofHeight: min(6, top - steps[i][0]) }) }));

const tall = (path) => `https://www.skyscrapercenter.com/${path}`, photo = (f) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.replaceAll(" ", "_"))}`, osm = (id) => `https://www.openstreetmap.org/${id[0] === "r" ? "relation" : "way"}/${id.slice(1)}`;
mkdirSync(`${PLACE}/buildings`, { recursive: true });
function save(id, name, facts, sections, { photos = [], notes }) {
  const out = sections.map(({ ring, base, top, roof, roofHeight, slopeToward, ridge, windows, wall, roofColor }) => ({ outline: few(ring).map(spot), ...(base && { base: cm(base) }), top: cm(top), ...(roof && roof !== "flat" && { roof, roofHeight: cm(min(roofHeight, top - base)) }), ...(slopeToward !== undefined && { slopeToward }), ...(ridge && { ridge }), windows, ...(wall && { wall }), ...(roofColor && { roofColor }) }));
  const known = Object.fromEntries(Object.entries(facts).map(([k, [value, source, corrects]]) => [k, { value, source, checked: DAY, ...(corrects && { corrects }) }]));
  const { sections: list, ...head } = { id, name, by: BY, facts: known, shapeSources: [osm(id), ...photos.map(photo)], notes, sections: out };
  writeFileSync(`${PLACE}/buildings/${id}.json`, `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "sections": [\n${list.map((s) => `    ${JSON.stringify(s)}`).join(",\n")}\n  ]\n}\n`);
  console.log(`${name}: ${out.length} sections, ${max(...out.map((s) => s.top))} m`);
}

// Varso Tower. The map has the rings of its spire, but the spire itself stops at 260 m, so the upper rings hang in the air.
{
  const id = "w693894333", all = sectionsOf(id), stub = all.find((s) => s.base === 234 && s.top === 260), rings = all.filter((s) => s.top - s.base < 1 && s.top > 235), at = middle(rings[0].ring), METAL = "#8b949b", VARSO = "https://varso.com/en/about", DONE = "https://varso.com/en/location/amenities/stories-news/news-list/hb-reavis-completes-its-record-breaking-varso-tower";
  save(id, "Varso Tower", { height: [310, VARSO], floors: [53, VARSO], year: ["2022", DONE], architect: ["Foster + Partners", VARSO] },
    [...all.filter((s) => s !== stub), ...pole(at, [[230, 0], [262, 1.1], [286, 0.75], [300, 0.45], [310, 0.25]], METAL)],
    { photos: ["Varso, July 2024.jpg", "Varso 05.2022.jpg"], notes: "310 m includes the spire. The roof is at 230 m. The tower and the rings on the spire are from OpenStreetMap. How thick the spire is at each height is estimated from photos." });
}

// The Palace of Culture and Science is a 3D model now, drawn in palace-of-culture.mjs.

// The Royal Castle and St. John's Archcathedral are 3D models too, made by sections.mjs from their own sections, measured from GUGiK's surface model.

/** A tower whose map height stops at the roof, with the mast the photo shows. */
function mast(id, name, total, roof, source, facts, photos, at, r = 0.6, wall = "#b9b3b0") {
  const all = sectionsOf(id), top = max(...all.map((s) => s.top)), from = at?.(all) ?? middle(all.filter((s) => s.top > top - 6).sort((a, b) => size(b.ring) - size(a.ring))[0].ring), stands = max(...all.filter((s) => size(s.ring) > 30).map((s) => s.top));
  save(id, name, { height: [total, source], ...facts }, [...all, ...pole(from, [[stands, 0], [stands + (total - stands) * 0.55, r], [total, r * 0.6]], wall)], { photos, notes: `${total} m includes the mast. ${roof} The tower is from OpenStreetMap. The mast's thickness and exact place on the roof are estimated from a photo.` });
}
mast("w389796182", "Q22", 195, "The roof is at 159 m on the map, and the same page gives 155 m.", tall("warsaw/q22-tower/15468"), { floors: [42, tall("warsaw/q22-tower/15468")], year: ["2016", tall("warsaw/q22-tower/15468")] }, ["Q22 Warszawa 2016.jpg", "Q22 z WTT.jpg"], (all) => middle(all.find((s) => s.top === 159).ring));
mast("w30621990", "Rondo 1", 192, "The roof is at 159 m on the same page.", "https://rondo1.pl/en/about-building/", { floors: [40, tall("building/rondo-1/3416")], year: ["2006", tall("building/rondo-1/3416")] }, ["Rondo 1 Warszawa - widok z Prostej.jpg"]);
mast("w25742823", "LIM Center", 170, "The roof is at 140 m on the same page.", tall("building/centrum-lim/4308"), { floors: [43, tall("building/centrum-lim/4308")], year: ["1989", tall("building/centrum-lim/4308")] }, ["Warszawa Hotel Marriott 2011.jpg", "Widok z PKiN na hotel Marriott i Dworzec Centralny w Warszawie 2008.jpg"], undefined, 1.3);

// Chałubińskiego 8. The map gives the roof as 140 m, and the lattice mast on it was missing.
{
  const CH8 = tall("building/oxford-tower/4367");
  mast("r19745206", "Chałubińskiego 8", 150, "The roof is at 140 m on the map and at 139 m on the same page.", CH8, {}, ["Chałubińskiego 8 w Warszawie 2022.jpg", "Warszawa - Chałubińskiego 8 - 23.09.2026 08-28-50.jpg"], (all) => middle(all.filter((s) => s.top === 140).sort((a, b) => size(b.ring) - size(a.ring))[0].ring));
}

// Warsaw Financial Center. The map stops at the roof. Its red and white mast stands at the north edge, near the west end.
{
  const id = "w30621656", all = sectionsOf(id), WFC = tall("building/warsaw-financial-center/2996"), at = [-660, -722.5], ROOF_AT = 144, TIP = 166, BANDS = 6, band = (TIP - ROOF_AT) / BANDS;
  const bands = Array.from({ length: BANDS }, (_, i) => ({ ring: round8(at, 0.45, 8), base: ROOF_AT + i * band, top: ROOF_AT + (i + 1) * band, windows: "none", wall: i % 2 ? "#c23a34" : "#ece9e4", roofColor: i % 2 ? "#c23a34" : "#ece9e4" }));
  save(id, "Warsaw Financial Center", { height: [TIP, WFC] }, [...all, ...bands],
    { photos: ["2022 Warszawa widok z PKiN na Warsaw Financial Center, wierzchołek, 1.jpg", "2025 Warszawa widok z Varso na wierzchołek Warsaw Financial Center, 1.jpg"], notes: "166 m includes the mast. The roof is at 143.9 m on the same page. Another list gives 165 m. The tower is from OpenStreetMap. The mast's place was worked out from two photos, and its thickness and bands are estimated from them." });
}

// Warsaw Trade Tower. Its shape on the map already has the mast up to 208 m, so only its height is given.
{
  const WTT = tall("building/warsaw-trade-tower/1524"), known = { height: { value: 208, source: WTT, checked: DAY } };
  writeFileSync(`${PLACE}/buildings/w239006640.json`, `${JSON.stringify({ id: "w239006640", name: "Warsaw Trade Tower", by: BY, facts: known, notes: "208 m includes the mast. The same page gives 187.2 m without it, and an engineering paper gives 184 m for the building: https://zenodo.org/record/1316554. The owner also gives 208 m." }, null, 2)}\n`);
}

/** A tower whose upper roofs move together to the published height. What is lower than `from` stays. */
function lift(id, name, height, from, facts, notes) {
  const all = sectionsOf(id), top = max(...all.map((s) => s.top)), up = (v) => (v <= from ? v : from + ((v - from) * (height - from)) / (top - from));
  save(id, name, facts, all.map((s) => ({ ...s, base: up(s.base), top: up(s.top), roofHeight: min(s.roofHeight ?? 0, up(s.top) - up(s.base)) })), { notes });
}
const RAISED = "The outline is from OpenStreetMap, whose height was worked out or lower, so the upper part was raised to the published height.", NOVOTEL = tall("building/novotel-warsawa-centrum/4986"), STUDIO = tall("building/studio-a/46752");
lift("w25911058", "Novotel Warszawa Centrum", 106, 10, { height: [106, NOVOTEL], floors: [33, NOVOTEL], year: ["1974", NOVOTEL] }, `${RAISED} Other pages give 100 to 111 m.`);
lift("w1456269648", "Studio A", 105, 30, { height: [105, STUDIO], floors: [27, STUDIO], year: ["2025", "https://www.skanska.com/pl/en/press-releases/2026/studio-a-secures-occupancy-permit-and-leases-over-20000-sqm"] }, `${RAISED} Its owner counts 26 floors.`);
const TOWAROWA = { height: [105, "https://www.gleeds.com/en/projects/towarowa-towers/"], floors: [29, "https://asbud.com/en/investments/towarowa-towers/"], year: ["2024", "https://www.whitemad.pl/en/towarowa-towers-two-new-residential-towers-in-warsaw/"] };
for (const [id, letter] of [["w1186516012", "A"], ["w1186516013", "B"]]) lift(id, `Towarowa Towers, building ${letter}`, 105, 10, TOWAROWA, `${RAISED} 105 m includes the technical part on top. The roof is at 95 m.`);
const POINT = "https://www.strabag.pl/databases/internet/_public/content.nsf/web/AC3BC6AF2DD435E4C12588D7002BA958";
lift("w924778878", "Central Point", 93, 30, { height: [93, POINT], floors: [25, POINT, "the site said 24, from while it was being built"], year: ["2021", "https://www.immobelgroup.com/en/news/central-point-with-occupancy-permit"] }, `${RAISED} Height and floors are from its builder, after it was finished. While it was being built, the builder gave 94.7 m with 24 floors. Others give 86 m, with 21 or 22 floors.`);

// St. Augustine's Church. The map draws one block, 18.5 m high, without the tower that once was the tallest in Warsaw.
{
  const id = "w91942135", [whole] = sectionsOf(id), CHURCH = "https://przewodnik.wola.waw.pl/page/3499,kosciol-sw-augustyna.html", BRICK = "#b8694a", TRIM = "#a55a40", COPPER = "#8fb3a0", TIN = "#7d7f80", GOLD = "#b08f4a";
  // The front runs from its southwest corner, where the tower stands, to its southeast one. `at` counts meters along it and into the church.
  const south = [...whole.ring].sort((a, b) => a[1] - b[1])[0], east = whole.ring.filter((p) => hypot(p[0] - south[0], p[1] - south[1]) < 32 && p[0] > south[0] + 20).sort((a, b) => a[1] - b[1])[0], wide = hypot(east[0] - south[0], east[1] - south[1]), u = [(east[0] - south[0]) / wide, (east[1] - south[1]) / wide], v = [-u[1], u[0]];
  const at = (a, b) => [0, 1].map((k) => south[k] + u[k] * a + v[k] * b), box = (a, b, c, d) => [at(a, b), at(c, b), at(c, d), at(a, d)], deep = max(...whole.ring.map((p) => (p[0] - south[0]) * v[0] + (p[1] - south[1]) * v[1]));
  const compass = ([x, y]) => (Math.atan2(x, y) * 180 / PI + 360) % 360, T = [4.6, 4.6], tower = (r) => box(T[0] - r, T[1] - r, T[0] + r, T[1] + r), turn = Math.atan2(u[1], u[0]), brick = { windows: "separate", wall: BRICK, roofColor: TIN }, plain = { windows: "none", wall: TRIM, roofColor: TRIM };
  const nave = [9.2, 22.6], end = deep - 9, apse = at((nave[0] + nave[1]) / 2, end);
  save(id, "St. Augustine's Church", { height: [76.5, CHURCH], year: ["1896", CHURCH], architect: ["Edward Cichocki and Józef Huss", CHURCH] }, [
    { ...whole, ...brick, top: 10.5, roof: "flat" },
    { ring: box(0.8, 9.2, nave[0], end - 8), base: 10.5, top: 13, roof: "slope", roofHeight: 2.5, slopeToward: round(compass(u.map((q) => -q))), ...brick, windows: "none" },
    { ring: box(nave[1], 0.6, wide - 0.8, end - 8), base: 10.5, top: 13, roof: "slope", roofHeight: 2.5, slopeToward: round(compass(u)), ...brick, windows: "none" },
    { ring: box(nave[0], 0, nave[1], end), base: 0, top: 26, roof: "gable", roofHeight: 5, ...brick },
    { ring: round8(apse, 6.6, 8, turn), base: 0, top: 23, roof: "pointed", roofHeight: 4, ...brick },
    { ring: tower(4.6), base: 0, top: 23.5, ...brick },
    { ring: tower(4.1), base: 23.5, top: 47, ...brick },
    ...[23.2, 38.6, 47].map((h) => ({ ring: tower(4.45), base: h, top: h + 0.6, ...plain })),
    { ring: tower(3.9), base: 47.6, top: 53, ...brick },
    { ring: round8(at(...T), 3.8, 8, turn), base: 53, top: 57.6, ...brick },
    { ring: round8(at(...T), 4.1, 8, turn), base: 57.6, top: 58.5, ...plain },
    { ring: round8(at(...T), 3.5, 8, turn), base: 58.5, top: 70.4, roof: "pointed", roofHeight: 11.9, windows: "none", wall: COPPER, roofColor: COPPER },
    { ring: round8(at(...T), 0.68), base: 70, top: 71.35, windows: "none", wall: GOLD, roofColor: GOLD },
    { ring: box(T[0] - 0.15, T[1] - 0.15, T[0] + 0.15, T[1] + 0.15), base: 71.35, top: 76.5, windows: "none", wall: "#4a4d4f", roofColor: "#4a4d4f" },
    { ring: box(T[0] - 1.2, T[1] - 0.15, T[0] + 1.2, T[1] + 0.15), base: 74.4, top: 74.75, windows: "none", wall: "#4a4d4f", roofColor: "#4a4d4f" },
  ], { photos: ["Kościół św. Augustyna w Warszawie 2016.jpg", "St Augustine church Warsaw 01.jpg"], notes: "76.5 m is the 70 m tower with its ball of 1.35 m and cross of 5.1 m, all from the district's own guide. A photo of the front, measured against the outline, agrees. A history of the church gives 78.91 m, from its builders. The outline is from OpenStreetMap. The tower's steps, the nave, the roofs' slopes and all colors are estimated from photos, and the back and the roof color are typical." });
}
