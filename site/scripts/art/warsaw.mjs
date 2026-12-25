// Corrections to Warsaw's best-known buildings, written to places/pl/warsaw/buildings. Most sections come from OpenStreetMap, as they stand in scene.json.
// What is added: masts the map stops short of, published heights, and the towers of the Royal Castle.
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
  const known = Object.fromEntries(Object.entries(facts).map(([k, [value, source]]) => [k, { value, source, checked: DAY }]));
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

// The Palace of Culture and Science. The map's steps fit the photo, so they stay. Its shape is kept simple on purpose, as BUILDING.md explains.
{
  const id = "r1319250", all = sectionsOf(id), PKIN = "https://pkin.pl/trivia/", STONE = "#c6ae7f", PALE = "#d8cba9", shaft = all.find((s) => s.base === 67 && s.top === 139), belfry = all.find((s) => s.base === 139), clock = all.find((s) => s.base === 168 && s.top === 204), lower = all.find((s) => s.base === 18 && s.top === 67);
  const ring4 = (ring) => { const m = middle(ring), far = ring.map((p) => [hypot(p[0] - m[0], p[1] - m[1]), p]).sort((a, b) => b[0] - a[0]), out = []; for (const [, p] of far) if (out.length < 4 && out.every((q) => hypot(p[0] - q[0], p[1] - q[1]) > far[0][0] * 0.9)) out.push(p); return out; };
  /** Small pointed stones along the edge of a roof, as wide as `w`, standing just inside its corners. */
  const stones = (corners, m, from, tall, w) => corners.map((p) => { const d = hypot(m[0] - p[0], m[1] - p[1]), at = p.map((v, i) => v + ((m[i] - v) / d) * w * 0.9); return { ring: round8(at, w / 1.4, 4, PI / 9), base: from, top: from + tall, roof: "pointed", roofHeight: tall * 0.55, windows: "none", wall: PALE, roofColor: PALE }; });
  const convex = (ring) => ring.filter((p, i) => { const a = ring.at(i - 1), b = ring[(i + 1) % ring.length]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) > 1; });
  // Four clock faces, each 6.3 m across, as a stack of thin slabs.
  const m = middle(clock.ring), faces = clock.ring.flatMap((a, i) => {
    const b = clock.ring[(i + 1) % 4], c = [0, 1].map((k) => (a[k] + b[k]) / 2), long = hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], side = (c[0] - m[0]) * u[1] - (c[1] - m[1]) * u[0] > 0 ? 1 : -1, n = [u[1] * side, -u[0] * side], N = 9, R = 3.15, MID = 178;
    return Array.from({ length: N }, (_, k) => { const lo = -R + (2 * R * k) / N, hi = lo + (2 * R) / N, w = Math.sqrt(R * R - ((lo + hi) / 2) ** 2); return { ring: [[-w, 0], [w, 0], [w, 0.35], [-w, 0.35]].map(([s, t]) => [0, 1].map((q) => c[q] + u[q] * s + n[q] * t)), base: MID + lo, top: MID + hi, windows: "none", wall: "#f0ede2", roofColor: "#f0ede2" }; });
  });
  save(id, "Palace of Culture and Science", { height: [237, PKIN], floors: [44, PKIN], year: ["1955", PKIN], architect: ["Lev Rudnev", "https://zabytek.pl/en/obiekty/palac-kultury-i-nauki-warszawa"] },
    [...all, ...faces, ...stones(convex(shaft.ring), middle(shaft.ring), 139, 6, 1.6), ...stones(ring4(belfry.ring), middle(belfry.ring), 168, 5, 1.3), ...stones(convex(lower.ring), middle(lower.ring), 67, 5, 1.6)].map((s) => (s.wall ? s : { ...s, wall: STONE })),
    { photos: ["Pałac Kultury i Nauki 2019.jpg"], notes: "237 m includes the antenna base added to the spire in 1994. Of its 46 levels, 2 are underground. The main shape is from OpenStreetMap. The clock faces are 6.3 m across, as the Palace says. Their height above the ground, and the stones along the roofs, are estimated from a photo." });
}

// The Royal Castle. The map drew its clock tower 40 m high, and its walls bare brick.
{
  const id = "r64436", all = sectionsOf(id), TOWER = "http://mbc.cyfrowemazowsze.pl/Content/71889/PDF/00077414_-_Biuletyn-Zamek-R-2-1972-nr-34-79-15-XI-_Sygn-Vars-CIM-VI-7-.pdf", BUILT = "https://www.zamek-krolewski.pl/sites/default/files/2023/12/1967/zegary.pdf", REBUILT = "https://zamek-krolewski.pl/en/strona/1221-brief-history", RED = "#c4694d", CREAM = "#e3dac6", COPPER = "#7fa08c", yard = all.reduce((a, b) => (size(b.ring) > size(a.ring) || b.ring.length > a.ring.length ? b : a));
  const helmet = all.find((s) => s.top === 40), shaft = all.find((s) => s.top === 28), caps = all.filter((s) => s.base === 16 && s.top === 20);
  // The wings' roofs now stand on walls of their own, in place of one brick block under all of them.
  const wings = all.filter((s) => ![yard, helmet, shaft, ...caps].includes(s)).map((s) => ({ ...s, ...(s.roof === "slope" && { base: 0 }), wall: s.wall === "#d69f9a" ? RED : s.wall === "#eeeeee" ? "#e6e1d5" : s.wall }));
  const at = middle(helmet.ring), copper = (ring, base, top, roof, roofHeight) => ({ ring, base, top, roof, roofHeight, windows: "none", wall: COPPER, roofColor: COPPER });
  const tower = [{ ...shaft, base: 0, top: 37, roof: "flat", wall: RED, windows: "separate" }, { ring: grown(shaft.ring, 1.08), base: 36.6, top: 37.6, windows: "none", wall: CREAM, roofColor: COPPER }, { ring: grown(shaft.ring, 1.05), base: 27.6, top: 28.2, windows: "none", wall: CREAM, roofColor: CREAM },
    copper(round8(at, 3.5), 37.6, 44.5, "dome", 5.5), copper(round8(at, 1.5), 43.5, 48.5, "flat", 0), copper(round8(at, 1.9), 48.5, 51, "dome", 2.2), copper(round8(at, 0.7), 50.5, 60, "pointed", 9)];
  const corners = caps.flatMap((c) => { const p = middle(c.ring); return [{ ring: round8(p, 2.9, 4), base: 0, top: 18.6, windows: "none", wall: RED, roofColor: COPPER }, copper(round8(p, 2.1), 18.6, 22, "dome", 2.8), copper(round8(p, 0.8), 21.5, 23.5, "flat", 0), copper(round8(p, 0.5), 23.5, 27, "pointed", 3.3)]; });
  save(id, "Royal Castle", { height: [60, TOWER], year: ["1619", BUILT], renovated: ["1971–1984", REBUILT] }, [...wings, ...tower, ...corners],
    { photos: ["Warszawa-Zamek Królewski.jpg", "Poland-01104 - Castle Garden Side (30397740244).jpg"], notes: "60 m is the clock tower, Sigismund's Tower, from the bulletin of the committee that rebuilt the castle. 1619 is when the tower and the castle's enlargement were finished. The castle was blown up in 1944 and rebuilt from 1971 to 1984. The outline, the wings' heights and their roofs are from OpenStreetMap. The steps of the clock tower's copper top, the two corner towers and all colors are estimated from photos." });
}

/** A tower whose map height stops at the roof, with the mast the photo shows. */
function mast(id, name, total, roof, source, facts, photos, at, r = 0.6, wall = "#b9b3b0") {
  const all = sectionsOf(id), top = max(...all.map((s) => s.top)), from = at?.(all) ?? middle(all.filter((s) => s.top > top - 6).sort((a, b) => size(b.ring) - size(a.ring))[0].ring), stands = max(...all.filter((s) => size(s.ring) > 30).map((s) => s.top));
  save(id, name, { height: [total, source], ...facts }, [...all, ...pole(from, [[stands, 0], [stands + (total - stands) * 0.55, r], [total, r * 0.6]], wall)], { photos, notes: `${total} m includes the mast. ${roof} The tower is from OpenStreetMap. The mast's thickness and exact place on the roof are estimated from a photo.` });
}
mast("w389796182", "Q22", 195, "The roof is at 159 m on the map, and the same page gives 155 m.", tall("warsaw/q22-tower/15468"), { floors: [42, tall("warsaw/q22-tower/15468")], year: ["2016", tall("warsaw/q22-tower/15468")] }, ["Q22 Warszawa 2016.jpg", "Q22 z WTT.jpg"], (all) => middle(all.find((s) => s.top === 159).ring));
mast("w30621990", "Rondo 1", 192, "The roof is at 159 m on the same page.", "https://rondo1.pl/en/about-building/", { floors: [40, tall("building/rondo-1/3416")], year: ["2006", tall("building/rondo-1/3416")] }, ["Rondo 1 Warszawa - widok z Prostej.jpg"]);
mast("w25742823", "LIM Center", 170, "The roof is at 140 m on the same page.", tall("building/centrum-lim/4308"), { floors: [43, tall("building/centrum-lim/4308")], year: ["1989", tall("building/centrum-lim/4308")] }, ["Warszawa Hotel Marriott 2011.jpg", "Widok z PKiN na hotel Marriott i Dworzec Centralny w Warszawie 2008.jpg"], undefined, 1.3);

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
const POINT = "https://www.propertynews.pl/biura/ile-kosztuja-najlepsze-biurowce-w-polsce-niektore-sa-tansze-niz-apartamentowce-premium,203637.html";
lift("w924778878", "Central Point", 93, 30, { height: [93, POINT], floors: [24, POINT], year: ["2021", "https://www.immobelgroup.com/en/news/central-point-with-occupancy-permit"] }, `${RAISED} Sources disagree: others give 86 m with 22 floors, and 94.65 m with 24.`);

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
