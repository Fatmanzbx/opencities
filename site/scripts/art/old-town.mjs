// Draws the townhouses of Warsaw's Old Town, written to places/pl/warsaw/buildings.
// Roofs, chimneys and the raised lanterns over the stairs are measured from GUGiK's 0.5 m surface model and kept in old-town.json, in meters from the map's center.
// Fronts on the market square are measured from straight-on photos on Wikimedia Commons: every number in FRONTS is a pixel of the photo it names.
// Run with: node site/scripts/art/old-town.mjs, after every `npm run new` for Warsaw.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Vector2 } from "three";
import { footing, groundOf } from "../../../packages/opencities/src/engine/hills.ts";

const { cos, PI, min, max, hypot, round, atan2, abs } = Math, PLACE = "places/pl/warsaw", BY = "pablo-mano", DAY = "2026-12-25";
const read = (f) => JSON.parse(readFileSync(f, "utf8")), [LAT, LON] = read(`${PLACE}/place.json`).center, KX = 111320 * cos((LAT * PI) / 180), ground = groundOf(read(`${PLACE}/scene.json`).hills);
const spot = ([x, y]) => [round((LAT + y / 111320) * 1e7) / 1e7, round((LON + x / KX) * 1e7) / 1e7], cm = (v) => round(v * 100) / 100;
const photo = (f) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.replaceAll(" ", "_"))}`;
const LASER = "https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/GRID1/WCS/DigitalSurfaceModel?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=DSM_PL-EVRF2007-NH&CRS=EPSG:2180&BBOX=637050,488650,637600,489300&WIDTH=1100&HEIGHT=1300&FORMAT=image/x-aaigrid";
const size = (r) => abs(r.reduce((n, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return n + x * b - a * y; }, 0)) / 2;
const DARK = "#3a2e29", WHITE = "#e8e6df", STONE = "#cfc4ae", IRON = "#34383c", TILE = "#a8553a", PANE = "#46525c", PLASTER = "#e6e2d8", ZINC = "#6f746f";

/** A house front: u runs right along it as seen from the street, y up from the street, and depth is out from the wall. */
function front({ o, t }) {
  const n = [-t[1], t[0]], at = (u, d) => [o[0] + t[0] * u - n[0] * d, o[1] + t[1] * u - n[1] * d], out = [];
  const f = {
    out, at,
    box(u0, u1, y0, y1, d, wall, more = {}) { if (u1 - u0 > 0.05 && y1 - y0 > 0.04) out.push({ ring: [at(u0, d), at(u1, d), at(u1, more.back ?? -0.55), at(u0, more.back ?? -0.55)], base: y0, top: y1, wall, roofColor: more.roofColor ?? wall, windows: "none", ...more }); },
    /** An opening with a round top, built from steps. */
    arch(u, w, y0, y1, d, wall, more) { const r = w / 2, k = min(r, y1 - y0 - 0.1), n = w > 1.6 ? 6 : 4; f.box(u - r, u + r, y0, y1 - k, d, wall, more); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n, q = r * Math.sqrt(1 - a * a); f.box(u - q, u + q, y1 - k + (k * i) / n, y1 - k + (k * (i + 1)) / n, d, wall, more); } },
    /** A window: its surround, its wooden frame and its panes. */
    window(u, w, y0, y1, { trim, sash = DARK, hood, sill = true, plain }) {
      if (trim) f.box(u - w / 2 - 0.17, u + w / 2 + 0.17, y0 - 0.1, y1 + 0.17, 0.05, trim);
      if (sill) f.box(u - w / 2 - 0.25, u + w / 2 + 0.25, y0 - 0.2, y0 - 0.06, 0.16, sill === true ? "#6d655c" : sill);
      if (hood) f.box(u - w / 2 - 0.28, u + w / 2 + 0.28, y1 + 0.24, y1 + 0.38, 0.2, hood);
      f.box(u - w / 2, u + w / 2, y0, y1, 0.08, sash);
      if (plain) return f.box(u - w / 2 + 0.09, u + w / 2 - 0.09, y0 + 0.09, y1 - 0.09, 0.1, PANE, { windows: "glass" });
      const h = y1 - y0, bar = y0 + h * 0.64;
      for (const [a, b] of [[u - w / 2 + 0.08, u - 0.04], [u + 0.04, u + w / 2 - 0.08]]) for (const [c, e] of [[y0 + 0.08, bar - 0.03], [bar + 0.03, y1 - 0.08]]) f.box(a, b, c, e, 0.1, PANE, { windows: "glass" });
    },
    /** A roof window with its own small gable. `foot` is the roof's height where the window stands. */
    dormer(u, w, d, foot, high, wall, sash = WHITE) {
      out.push({ ring: [at(u - w / 2, -d), at(u + w / 2, -d), at(u + w / 2, -d - 2.4), at(u - w / 2, -d - 2.4)], base: foot - 0.4, top: foot + high, roof: "gable", roofHeight: 0.45, wall, roofColor: wall, windows: "none" });
      const p = (a, b, c, e, x, m, more) => out.push({ ring: [at(a, -d + x), at(b, -d + x), at(b, -d - 0.3), at(a, -d - 0.3)], base: c, top: e, wall: m, roofColor: m, windows: "none", ...more });
      p(u - w / 2 + 0.14, u + w / 2 - 0.14, foot + 0.15, foot + high - 0.5, 0.04, sash); p(u - w / 2 + 0.24, u - 0.03, foot + 0.25, foot + high - 0.6, 0.06, PANE, { windows: "glass" }); p(u + 0.03, u + w / 2 - 0.24, foot + 0.25, foot + high - 0.6, 0.06, PANE, { windows: "glass" });
    },
    /** A flat triangle standing on the wall. */
    gable(u0, u1, y0, y1, d, wall, back = -0.5) { out.push({ ring: [at(u0, d), at(u1, d), at(u1, back), at(u0, back)], base: y0, top: y1, roof: "gable", roofHeight: y1 - y0 - 0.02, ...((u1 - u0 > d - back) && { ridge: "short" }), wall, roofColor: wall, windows: "none" }); },
    finial(u, y0, y1, wall, w = 0.36) { out.push({ ring: [at(u - w / 2, 0.02), at(u + w / 2, 0.02), at(u + w / 2, 0.02 - w), at(u - w / 2, 0.02 - w)], base: y0, top: y1, roof: "pointed", roofHeight: (y1 - y0) * 0.6, wall, roofColor: wall, windows: "none" }); },
  };
  return f;
}

/** Walls and roof of one house from its measured strips. */
function body(m, { wall, back = wall, roof = TILE, lantern = PLASTER, chimney = PLASTER, dormers = [] }) {
  const out = [], n = [-m.t[1], m.t[0]], strips = m.strips.map((s) => ({ ...s, n: s.n ?? n }));
  // Dormers in a row lift the measured foot of the roof, so the slope above them is carried on down to the gutter.
  const [a, b] = strips;
  if (dormers.length && b && !m.strips[0].n && abs(a.h1 - a.h0) / (a.d1 - a.d0) < 0.2 && abs(b.h0 - a.h1) < 0.1 && b.h1 > b.h0) { const k = (b.h1 - b.h0) / (b.d1 - b.d0); a.h0 = b.h0 - k * (a.d1 - a.d0); a.h1 = b.h0; }
  for (const [i, s] of strips.entries()) {
    const high = max(s.h0, s.h1), rise = abs(s.h1 - s.h0), up = s.h1 > s.h0, face = up ? [-s.n[0], -s.n[1]] : s.n;
    out.push({ ring: s.ring, base: 0, top: high, ...(rise > 0.25 && { roof: "slope", roofHeight: rise, slopeToward: (round((atan2(face[0], face[1]) * 180) / PI) + 360) % 360 }), wall: i && !m.strips[0].n && strips[i - 1].h1 < s.h0 - 1.8 ? lantern : i ? back : wall, roofColor: roof, windows: "none" });
  }
  for (const [u0, u1, d0, d1, top] of m.chimneys) {
    const f = front(m), w = max(u1 - u0, 0.5), e = max(d1 - d0, 0.5), u = (u0 + u1) / 2, d = (d0 + d1) / 2;
    out.push({ ring: [f.at(u - w / 2, -d + e / 2), f.at(u + w / 2, -d + e / 2), f.at(u + w / 2, -d - e / 2), f.at(u - w / 2, -d - e / 2)], base: max(1, min(12, top - 4)), top, wall: chimney, roofColor: "#8d8880", windows: "none" });
  }
  return { sections: out, strips };
}
/** The roof's height at a depth behind the front. */
const roofAt = (strips, d) => { const s = strips.find((q) => d >= q.d0 && d <= q.d1) ?? strips[0]; return s.h0 + ((s.h1 - s.h0) * (d - s.d0)) / max(s.d1 - s.d0, 0.1); };

const P = { D2: "Strona Dekkerta Warszawa 01.jpg", K: "Strona Kołłątaja Warszawa 01.jpg", K2: "Warszawa, Rynek Starego Miasta 15-31 20170518 001.jpg", K3: "Warszawa, Rynek Starego Miasta 27-31, 42-34 20170518 001.jpg", D: "Rynek Starego Miasta w Warszawie Strona Dekerta 2020a.jpg", B: "Rynek Starego Miasta w Warszawie Strona Barssa 2020.jpg", B2: "Rynek Starego Miasta w Warszawie Strona Barssa 2020a.jpg", B3: "Warsaw - Old Town Market Square - Barss' Side.jpg", Z: "Rynek Starego Miasta w Warszawie strona Zakrzewskiego 2018.jpg" };
const row = (...r) => r, W = WHITE;
// x: left and right end of the front. y: foot and gutter. rows: [top, bottom, column middles?]. doors: [middle, width, top, kind, color, surround]. bands: ledges at a height. panels: [left, right, top, bottom, color].
const FRONTS = {
  // Dekert's side, northwest
  42: { p: ["K3", "D2"], x: [75, 608], y: [1384, 330], wall: "#5f6770", trim: "#e2ddcf", cols: [203, 344, 484], w: 62, rows: [[518, 608], [722, 820], [938, 1064]], top: [[335, 415, [352, 496]]], bands: [450], bandColor: "#a4604a", panels: [[75, 108, 478, 1040, "#ddd6c6"], [575, 608, 478, 1040, "#ddd6c6"], [250, 295, 278, 440, "#ddd6c6"], [400, 440, 278, 440, "#ddd6c6"], [575, 608, 278, 440, "#ddd6c6"]], gable: [245, 455, 272, 178, "#646c75"], doors: [[490, 78, 1200, "arch", IRON, STONE], [268, 150, 1218, "window", DARK, "#d9d2c2"]] },
  40: { p: ["D"], x: [118, 400], y: [1005, 440], wall: "#e4d8c6", cols: [186, 264, 345], w: 50, rows: [[478, 543], [605, 682], [747, 827]], dormers: [205, 360], dw: 1.35, dc: "#3f3a37", ds: "#3f3a37", panels: [[163, 207, 562, 588, "#cbb795"], [242, 286, 562, 588, "#cbb795"], [322, 366, 562, 588, "#cbb795"], [163, 207, 700, 728, "#cbb795"], [242, 286, 700, 728, "#cbb795"], [322, 366, 700, 728, "#cbb795"], [218, 232, 480, 800, "#cdb68f"], [298, 312, 480, 800, "#cdb68f"]], doors: [[166, 40, 903, "arch", IRON, STONE], [336, 42, 905, "arch", DARK, STONE], [230, 18, 912, "window", DARK, STONE]], chimney: "#a8705c" },
  38: { p: ["D"], x: [403, 733], y: [1003, 408], wall: "#b7bcc6", trim: "#e4dcc6", cols: [463, 539, 612, 687], w: 40, rows: [[466, 528], [597, 668], [735, 810]], bands: [578, 716, 440], panels: [[405, 731, 410, 436, "#d8c4a0"], [405, 414, 440, 830, "#d9c29c"], [722, 731, 440, 1000, "#d9c29c"]], dormers: [515, 648], dw: 1.4, dc: "#3f3a37", ds: "#3f3a37", doors: [[472, 68, 872, "arch", IRON, STONE], [566, 32, 942, "door", IRON, null], [662, 58, 880, "arch", DARK, "#dcb184"], [562, 28, 900, "arch", DARK, STONE]], pediment: [400, 542, 862, 828, STONE], chimney: "#a8705c" },
  36: { p: ["D"], x: [735, 999], y: [1000, 372], wall: "#e6c878", trim: "#666b72", cols: [785, 868, 952], w: 41, rows: [[412, 468], [515, 573], [628, 693], [755, 815]], panels: [[737, 997, 582, 610, "#c9a34f"], [737, 997, 703, 732, "#c9a34f"], [737, 997, 826, 868, "#c9a34f"], [815, 836, 495, 820, "#d3ae5c"], [900, 921, 495, 820, "#d3ae5c"], [835, 997, 888, 1000, "#575b63"]], hood: "#d8d0bc", doors: [[789, 56, 893, "arch", IRON, STONE], [917, 80, 903, "window", DARK, "#e4dfd2"]], lantern: "#e6c98c", lw: [820, 881, 942], chimney: "#a8705c" },
  34: { p: ["D"], x: [1000, 1224], y: [998, 483], wall: "#c98a86", trim: "#e2d9c4", hood: "#8b8175", cols: [1049, 1115, 1179], w: 38, rows: [[528, 580], [635, 688], [750, 818]], bands: [608, 727], panels: [[1001, 1011, 390, 850, "#e2c596"], [1213, 1223, 390, 850, "#e2c596"]], parapet: [1000, 1224, 483, 375, "#c98a86"], doors: [[1053, 72, 890, "arch", DARK, "#d9cdb6"], [1179, 40, 880, "arch", IRON, STONE], [1119, 46, 920, "door", "#55595c", null]] },
  32: { p: ["D"], x: [1226, 1557], y: [990, 372], wall: "#8f9b82", trim: "#e0d8c5", hood: "#857d70", cols: [1275, 1347, 1418, 1492], w: 42, rows: [[449, 500], [572, 634], [722, 793]], ovals: [1265, 1388, 1512], ovalY: 407, crest: true, doors: [[1479, 62, 868, "arch", IRON, STONE], [1405, 40, 925, "door", "#4c5052", STONE], [1407, 26, 882, "window", DARK, null]], pediment: [1425, 1543, 850, 818, STONE] },
  30: { p: ["D"], x: [1558, 1822], y: [990, 412], wall: "#de8b79", trim: "#f0e6dc", cols: [1601, 1684, 1766], w: 46, rows: [[474, 525], [612, 683], [748, 822]], panels: [[1574, 1630, 536, 570, "#ecc3b4"], [1657, 1713, 536, 570, "#ecc3b4"], [1740, 1796, 536, 570, "#ecc3b4"], [1580, 1625, 697, 727, "#c87866"], [1662, 1707, 697, 727, "#c87866"], [1745, 1790, 697, 727, "#c87866"]], dormers: [1585, 1665, 1747], dw: 1.4, dc: "#3f3a37", ds: "#3f3a37", doors: [[1637, 84, 892, "window", "#5d6f66", "#f0e6dc"], [1788, 32, 888, "arch", "#6a3029", STONE], [1728, 36, 915, "door", IRON, null]], lantern: "#dfb06c", lw: [1516, 1576, 1636].map((x) => x + 110) },
  28: { p: ["B", "D"], x: [0, 148], y: [815, 543], wall: "#cdd2c6", trim: "#eae7dc", sash: DARK, cols: [18, 65, 108], w: 20, rows: [[580, 615], [662, 698]], top: [[508, 540]], bands: [543], crest: true, doors: [[18, 24, 750, "arch", IRON, STONE], [98, 42, 748, "window", DARK, "#e4dfd2"]] },
  // Barss's side, northeast
  26: { p: ["B"], x: [152, 304], y: [798, 565], wall: "#e8b2a3", trim: "#eed5c6", sash: W, cols: [180, 213, 252, 287], w: 17, rows: [[588, 610, [214, 252, 287]], [643, 667], [693, 720]], bands: [628, 722], panels: [[152, 304, 724, 798, "#ad7f7c"]], doors: [[213, 18, 750, "arch", IRON, "#c5a79c"], [262, 50, 758, "window", DARK, "#c5a79c"]] },
  24: { p: ["B"], x: [306, 402], y: [798, 528], wall: "#b9a070", trim: "#d9c48f", sash: W, cols: [326, 353, 381], w: 15, rows: [[565, 592], [623, 652], [686, 720]], bands: [612, 672, 728], dormers: [343, 380], dw: 1.3, dc: "#454542", panels: [[306, 402, 598, 610, "#a58c60"], [306, 402, 657, 670, "#a58c60"]], doors: [[323, 16, 748, "arch", IRON, STONE], [371, 25, 752, "window", DARK, STONE]], lantern: "#ead2c4", lw: [330, 354, 378], chimney: "#b0a594" },
  22: { p: ["B2"], x: [130, 446], y: [1192, 415], wall: "#cda462", trim: "#dcb878", sash: W, cols: [181, 279, 376], w: 52, rows: [[517, 594], [684, 767], [854, 946]], bands: [485, 652, 820, 955], panels: [[145, 414, 606, 648, "#b8ab86"], [145, 414, 778, 818, "#b8ab86"], [130, 446, 966, 1192, "#dc9b6c"]], dormers: [230, 348], dw: 1.3, dc: "#454542", doors: [[372, 92, 1022, "arch", IRON, STONE], [205, 90, 1045, "arch", "#b9bfae", "#c9b9a0"]], lantern: "#e6a262", lw: [329, 405, 480].map((x) => x - 117) },
  20: { p: ["B2"], x: [450, 882], y: [1192, 455], wall: "#db735e", trim: "#c98f7a", hood: "#6b5148", cols: [538, 655, 780], w: 56, rows: [[505, 575], [668, 752], [858, 948]], bands: [610, 805, 985, 475], dormers: [557, 665, 774], dw: 1.3, dc: "#55595a", doors: [[554, 100, 1042, "arch", "#565a50", STONE], [795, 80, 1045, "arch", IRON, STONE], [671, 46, 1130, "door", "#4e5254", null]], lantern: "#e6cbbd", lw: [626, 712, 795].map((x) => x - 30) },
  18: { p: ["B2"], x: [888, 1332], y: [1190, 490], wall: "#ecdcb4", trim: "#e2cfa4", sash: W, hood: "#7f7059", cols: [943, 1050, 1162, 1272], w: 56, rows: [[533, 598], [676, 755], [858, 945]], bands: [992], pediment: [890, 1328, 488, 385, "#e8d7ae"], finials: [[940, 470, 390], [1108, 385, 305], [1272, 470, 390]], panels: [[985, 1235, 615, 640, "#d3b98e"], [905, 980, 768, 788, "#d9bf97"], [1012, 1088, 768, 788, "#d9bf97"], [1125, 1200, 768, 788, "#d9bf97"], [1235, 1310, 768, 788, "#d9bf97"]], doors: [[1001, 92, 1045, "arch", IRON, STONE], [1271, 74, 1048, "arch", IRON, STONE], [1143, 50, 1090, "door", "#4e5254", null]], lantern: "#efe0d4", lw: [963, 1037, 1113, 1187] },
  16: { p: ["B2"], x: [1338, 1642], y: [1190, 497], wall: "#c0917b", trim: "#c79f80", sash: W, hood: "#6f5346", cols: [1392, 1482, 1573], w: 52, rows: [[565, 636], [716, 796], [893, 980]], bands: [803, 990], dormers: [1427, 1516], dw: 1.2, dc: "#45413f", doors: [[1582, 48, 1080, "arch", "#7d5a3c", STONE], [1436, 86, 1075, "window", "#6a3029", "#c9ab94"]], lantern: "#e3c487", lw: [1300, 1373, 1446].map((x) => x + 110) },
  14: { p: ["B2", "B3"], x: [1646, 1944], y: [1190, 480], wall: "#ad807d", trim: "#a87672", sash: W, hood: "#6b4a48", cols: [1715, 1853], w: 74, rows: [[515, 596], [682, 776], [868, 965]], panels: [[1676, 1754, 608, 640, "#93706c"], [1814, 1892, 608, 640, "#93706c"], [1676, 1754, 795, 822, "#93706c"], [1814, 1892, 795, 822, "#93706c"], [1770, 1800, 500, 1000, "#936d69"]], dormers: [1700, 1833], dw: 1.3, dc: "#55504e", doors: [[1752, 86, 1070, "arch", "#5c3a2e", "#c9a899"], [1895, 60, 1060, "arch", "#7d5a3c", STONE]], lantern: "#ece2d6", lw: [1610, 1693].map((x) => x + 130) },
  12: { p: ["B", "B3"], x: [967, 1097], y: [798, 557], wall: "#dc9a68", trim: "#d9ab62", sash: W, hood: "#8f6a42", cols: [991, 1029, 1068], w: 20, rows: [[583, 608], [634, 660], [690, 718]], dormers: [992, 1029, 1066], dw: 1.35, dc: "#6a6663", balcony: [1010, 1048, 731], doors: [[1078, 20, 750, "arch", IRON, STONE], [990, 22, 752, "arch", "#5c3a2e", STONE], [1033, 18, 752, "arch", DARK, STONE]], lantern: "#e9c06a", lw: [1000, 1029, 1057] },
  10: { p: ["B", "B3"], x: [1100, 1237], y: [798, 542], wall: "#dde3dd", trim: "#f0f0ea", sash: W, hood: "#a7a9a2", cols: [1124, 1166, 1207], w: 19, rows: [[558, 587], [622, 650], [683, 712]], bands: [605, 668], dormers: [1166], dw: 1.7, dc: "#7b807c", balcony: [1101, 1236, 731], doors: [[1122, 20, 745, "arch", IRON, STONE], [1166, 20, 752, "arch", "#6a3029", STONE], [1207, 20, 745, "arch", IRON, STONE]], chimney: "#a86a52" },
  8: { p: ["B", "B3"], x: [1238, 1363], y: [798, 560], wall: "#e6c47a", trim: "#d9ac74", sash: W, hood: "#7d6248", cols: [1260, 1299, 1340], w: 19, rows: [[580, 602], [636, 662], [682, 711]], bands: [614, 726], panels: [[1239, 1251, 575, 611, "#a8925e"], [1270, 1289, 575, 611, "#a8925e"], [1310, 1330, 575, 611, "#a8925e"], [1239, 1362, 603, 612, "#a8925e"]], dormers: [1270, 1308], dw: 1.35, dc: "#6a6663", doors: [[1260, 18, 752, "arch", IRON, STONE], [1342, 18, 752, "arch", IRON, STONE], [1300, 12, 763, "window", DARK, STONE]] },
  6: { p: ["B"], x: [1366, 1463], y: [799, 529], wall: "#8ea5c0", trim: "#e6c6b4", sash: W, cols: [1394, 1437], w: 19, rows: [[547, 568], [588, 612], [638, 662], [692, 722]], bands: [576, 674], panels: [[1366, 1463, 531, 574, "#e8c0ad"], [1366, 1463, 737, 799, "#e6c4b4"], [1366, 1373, 576, 736, "#e6c6b4"], [1456, 1463, 576, 736, "#e6c6b4"]], doors: [[1439, 18, 752, "arch", IRON, "#c99383"], [1386, 30, 759, "window", DARK, STONE]] },
  4: { p: ["B"], x: [1464, 1562], y: [800, 531], wall: "#b7a392", trim: "#d2bfae", sash: W, hood: "#75675c", cols: [1482, 1523], w: 18, rows: [[547, 568], [588, 612], [638, 662], [692, 722]], bands: [576, 736], panels: [[1496, 1508, 540, 572, "#857d70"], [1536, 1558, 540, 572, "#857d70"]], dormers: [1473, 1508], dw: 1.3, dc: "#45413f", doors: [[1537, 19, 756, "arch", IRON, "#c99383"], [1482, 24, 758, "window", DARK, STONE]], lantern: "#aaa091", lw: [1487, 1520] },
  2: { p: ["B"], x: [1565, 1698], y: [803, 559], wall: "#e8d28c", trim: "#e2c67c", sash: "#8a5a2c", cols: [1585, 1623, 1661], w: 21, rows: [[575, 602], [632, 662], [692, 722]], panels: [[1600, 1609, 575, 670, "#c3b184"], [1638, 1647, 575, 670, "#c3b184"], [1574, 1672, 608, 626, "#cbb98a"]], doors: [[1633, 21, 757, "arch", IRON, STONE], [1589, 24, 762, "window", "#8a5a2c", STONE], [1667, 24, 772, "window", "#6a3f2c", STONE]] },
  // Zakrzewski's side, southeast
  J: { p: ["Z"], x: [65, 318], y: [872, 452], wall: "#8d8748", trim: "#dcc08c", sash: W, cols: [115, 190, 272], w: 28, rows: [[475, 512], [553, 605], [663, 718], [775, 833, [127, 200]]], bands: [540, 622, 742, 462], bandColor: "#dcc08c", panels: [[66, 98, 462, 868, "#dfc08e"], [138, 168, 462, 868, "#dfc08e"], [212, 244, 462, 868, "#dfc08e"], [296, 317, 462, 868, "#dfc08e"]], doors: [[280, 36, 788, "arch", IRON, "#8f7a4e"]] },
  1: { p: ["Z"], x: [320, 556], y: [878, 364], wall: "#c0b3a3", trim: "#e2c078", cols: [360, 428, 498], w: 30, rows: [[392, 420], [462, 514], [562, 614], [672, 732]], bands: [440, 540, 645, 756], panels: [[321, 555, 372, 437, "#d58062"], [321, 332, 440, 755, "#e6c078"], [545, 555, 440, 755, "#e6c078"], [320, 556, 758, 878, "#eeb48c"]], doors: [[479, 36, 795, "arch", IRON, STONE], [399, 50, 793, "arch", DARK, IRON]], lantern: "#efe8d4", lw: [396, 453, 508] },
  3: { p: ["Z"], x: [556, 757], y: [880, 462], wall: "#ece6da", cols: [592, 650, 706], w: 37, rows: [[493, 545], [583, 640], [690, 745]], panels: [[557, 755, 549, 576, "#e2ab4c"], [557, 755, 644, 672, "#e2ab4c"], [557, 755, 749, 773, "#e2ab4c"], [580, 607, 552, 573, "#7d7a5e"], [637, 664, 552, 573, "#7d7a5e"], [693, 720, 552, 573, "#7d7a5e"], [581, 606, 647, 670, "#6d7480"], [638, 663, 647, 670, "#6d7480"], [694, 719, 647, 670, "#6d7480"], [613, 626, 580, 745, "#b5aa92"], [671, 684, 580, 745, "#b5aa92"], [556, 757, 776, 880, "#84a0ba"]], doors: [[711, 40, 795, "arch", IRON, STONE], [636, 52, 800, "arch", DARK, STONE], [582, 28, 832, "door", IRON, null]] },
  5: { p: ["Z"], x: [759, 977], y: [880, 440], wall: "#8499ba", trim: "#93734a", sash: W, hood: "#7d6340", cols: [792, 861, 925], w: 30, rows: [[510, 556], [598, 650], [695, 748]], bands: [575, 665, 458, 780], bandColor: "#96764c", panels: [[760, 770, 460, 778, "#96764c"], [966, 976, 460, 778, "#96764c"], [775, 812, 470, 486, "#96764c"], [842, 879, 470, 486, "#96764c"], [906, 943, 470, 486, "#96764c"], [759, 977, 782, 880, "#c6ab78"], [845, 900, 782, 880, "#8499ba"]], dormers: [792, 861, 925], dw: 1.3, dc: "#7c8387", doors: [[805, 30, 803, "arch", IRON, STONE], [935, 30, 803, "arch", "#5c3a2e", STONE], [872, 30, 802, "window", DARK, STONE]] },
  7: { p: ["Z"], x: [978, 1169], y: [880, 460], wall: "#836750", trim: "#dcc684", cols: [1007, 1067, 1128], w: 31, rows: [[492, 537], [585, 637], [688, 742]], dormers: [1030, 1103], dw: 1.5, dc: "#5f5a55", ds: "#7a3a30", doors: [[1030, 46, 810, "arch", IRON, STONE], [1113, 44, 803, "arch", "#6a3a26", "#e2d3a4"]] },
  9: { p: ["Z"], x: [1171, 1373], y: [876, 462], wall: "#edb9b9", trim: "#c79292", cols: [1208, 1270, 1331], w: 30, rows: [[490, 535], [578, 628], [678, 732]], panels: [[1192, 1224, 541, 557, "#75856f"], [1254, 1286, 541, 557, "#8a6a5e"], [1315, 1347, 541, 557, "#75856f"], [1185, 1350, 637, 655, "#7f8f7a"], [1172, 1365, 738, 748, "#7f8f7a"]], dormers: [1244, 1322], dw: 1.5, dc: "#4c4440", doors: [[1332, 30, 792, "arch", IRON, STONE], [1234, 54, 800, "door", "#3a2626", "#d9a5a5"]] },
  11: { p: ["Z"], x: [1376, 1607], y: [872, 455], wall: "#aea6a7", trim: "#c4bcba", sash: W, cols: [1416, 1486, 1553], w: 33, rows: [[480, 522], [568, 617], [657, 715]], bands: [546, 636, 740], dormers: [1482], dw: 1.7, dc: "#4c4440", doors: [[1416, 46, 765, "arch", "#8f7a46", "#bdb5b2"], [1546, 46, 765, "arch", "#8f7a46", "#bdb5b2"], [1480, 30, 797, "door", "#7a4a2e", "#c4bcba"]] },
  13: { p: ["Z"], x: [1607, 1822], y: [868, 545], wall: "#e6bd62", trim: "#d9a94e", cols: [1655, 1747], w: 34, rows: [[582, 635], [688, 740]], top: [[490, 528, [1648, 1697]]], topWall: [1610, 1770, 545, 465, "#efd6b6"], gable: [1622, 1762, 468, 400, "#efd6b6"], bands: [545], panels: [[1684, 1722, 580, 635, "#8aa07a"], [1682, 1718, 684, 744, "#c98a5e"], [1607, 1822, 773, 868, "#eecbaa"]], doors: [[1643, 32, 795, "arch", IRON, STONE], [1732, 66, 800, "window", "#5c4a2e", STONE]], roof: TILE },
  // Kołłątaj's side, southwest
  15: { p: ["K"], x: [-10, 170], y: [795, 456], wall: "#a23440", trim: "#c45a5e", sash: W, cols: [40, 80, 128], w: 22, rows: [[478, 512], [550, 590], [628, 675]], bands: [535, 610, 690], doors: [[40, 26, 735, "arch", IRON, STONE], [115, 44, 735, "window", DARK, STONE]] },
  17: { p: ["K", "K2"], x: [172, 379], y: [795, 422], wall: "#dcb458", trim: "#b99a5e", hood: "#8f7848", cols: [219, 273, 327], w: 28, rows: [[442, 488], [524, 570], [615, 667]], bands: [512, 676], panels: [[172, 379, 678, 700, "#cfc09a"], [172, 379, 701, 795, "#96403a"], [173, 184, 424, 675, "#c98a68"], [367, 378, 424, 675, "#c98a68"]], dormers: [237, 292, 345], dw: 1.35, dc: "#3f3a37", ds: "#5a5550", doors: [[205, 30, 735, "arch", IRON, STONE], [290, 60, 738, "window", DARK, STONE], [352, 24, 735, "arch", IRON, STONE]] },
  19: { p: ["K", "K2"], x: [380, 638], y: [795, 415], wall: "#dd7862", trim: "#c4604c", hood: "#8a4a3c", cols: [427, 508, 588], w: 28, rows: [[443, 478], [525, 570], [612, 658]], bands: [588, 690], panels: [[381, 392, 415, 690, "#c4604c"], [627, 637, 415, 690, "#c4604c"], [456, 480, 527, 568, "#c9836e"], [536, 560, 527, 568, "#c9836e"]], balcony: [470, 545, 684], dormers: [441, 522, 600], dw: 1.4, dc: "#3f3a37", ds: "#5a5550", doors: [[425, 34, 730, "arch", IRON, STONE], [508, 34, 725, "arch", IRON, STONE], [588, 34, 730, "arch", DARK, STONE]] },
  21: { p: ["K", "K2"], x: [640, 806], y: [795, 440], wall: "#a5817a", trim: "#8a6a64", cols: [677, 726, 777], w: 27, rows: [[467, 500], [538, 582], [624, 670]], bands: [515], panels: [[694, 709, 465, 505, "#7f6a66"], [744, 760, 465, 505, "#7f6a66"]], dormers: [698, 745, 790], dw: 1.3, dc: "#3f3a37", ds: "#5a5550", doors: [[788, 34, 672, "arch", IRON, "#8a5a48"], [690, 48, 735, "window", DARK, STONE]] },
  "21A": { p: ["K", "K2"], x: [808, 1019], y: [795, 428], wall: "#eed3a4", trim: "#c98a72", cols: [845, 914, 984], w: 32, rows: [[463, 498], [540, 583], [628, 675]], bands: [505, 690], panels: [[809, 1018, 507, 523, "#cf8c78"], [809, 1018, 588, 608, "#d59a84"], [873, 886, 528, 675, "#d8ab8c"], [943, 956, 528, 675, "#d8ab8c"]], dormers: [865, 921, 975], dw: 1.35, dc: "#3f3a37", ds: "#5a5550", doors: [[900, 34, 728, "arch", IRON, STONE], [845, 34, 735, "window", DARK, STONE], [978, 34, 735, "window", DARK, STONE]], lantern: "#ece2c4", lw: [883, 943, 1002].map((x) => x - 28) },
  23: { p: ["K", "K2"], x: [1021, 1238], y: [795, 342], wall: "#e58f6c", trim: "#8f8a7a", hood: "#4c4844", cols: [1056, 1130, 1188], w: 35, rows: [[365, 402], [440, 482], [530, 578], [622, 670]], bands: [425, 692], panels: [[1021, 1238, 694, 795, "#c75848"]], doors: [[1070, 40, 735, "window", DARK, STONE], [1190, 36, 725, "arch", IRON, STONE], [1130, 34, 735, "window", DARK, STONE]], lantern: "#f0eee8", lw: [1092, 1170] },
  25: { p: ["K", "K2"], x: [1239, 1424], y: [795, 344], wall: "#dfa765", trim: "#8f6f48", cols: [1275, 1330, 1384], w: 33, rows: [[372, 405], [432, 482], [517, 570], [618, 675]], bands: [418, 500, 600], panels: [[1239, 1249, 345, 690, "#c98f52"], [1414, 1424, 345, 690, "#c98f52"]], dormers: [1322], dw: 1.3, dc: "#e4e0d6", doors: [[1330, 32, 728, "arch", IRON, STONE], [1272, 36, 735, "window", DARK, STONE], [1388, 36, 735, "window", DARK, STONE]], lantern: "#e6e6e0", lw: [1275, 1310, 1350, 1390] },
  27: { p: ["K", "K2", "K3"], x: [1426, 1687], y: [795, 420], wall: "#e6cd85", trim: "#d3b56a", hood: "#c9a95c", cols: [1493, 1562, 1635], w: 30, rows: [[443, 483], [527, 570], [618, 670]], peaks: "#dcc078", panels: [[1427, 1466, 425, 692, "#dd9a84"], [1518, 1538, 520, 670, "#d3b56a"], [1590, 1610, 520, 670, "#d3b56a"], [1426, 1687, 698, 795, "#b8564e"]], awning: [1445, 1680, 696, "#6e7f78"], dormers: [1482, 1555, 1622], dw: 1.3, dc: "#55504a", doors: [[1500, 38, 725, "arch", IRON, STONE], [1595, 60, 730, "door", "#4c5052", STONE]], lantern: "#ecd38e", lw: [1450] },
  29: { p: ["K", "K2", "K3"], x: [1688, 1898], y: [795, 458], wall: "#c9c4cd", trim: "#d8cfb4", cols: [1730, 1803, 1871], w: 31, rows: [[485, 520], [552, 595], [628, 680]], bands: [698], panels: [[1712, 1748, 527, 545, "#93a683"], [1785, 1821, 527, 545, "#93a683"], [1853, 1889, 527, 545, "#93a683"], [1712, 1748, 602, 620, "#a89a7c"], [1785, 1821, 602, 620, "#a89a7c"], [1853, 1889, 602, 620, "#a89a7c"], [1762, 1770, 460, 696, "#b7b1bd"], [1833, 1841, 460, 696, "#b7b1bd"]], doors: [[1803, 30, 732, "arch", IRON, STONE], [1735, 42, 735, "window", DARK, STONE], [1871, 42, 735, "window", DARK, STONE]], lantern: "#d6d2d8", lw: [1738, 1790, 1838] },
  31: { p: ["K2", "K3"], x: [1227, 1522], y: [962, 545], wall: "#eeede9", trim: "#d2c39a", hood: "#c9b98e", cols: [1290, 1363, 1437], w: 38, rows: [[630, 672], [715, 760], [793, 843]], panels: [[1230, 1520, 592, 612, "#868781"], [1230, 1515, 680, 697, "#868781"], [1228, 1512, 768, 780, "#868781"], ...[1267, 1308, 1350, 1395, 1440, 1490].map((x) => [x - 14, x + 14, 563, 588, "#dcdcd6"]), [1378, 1470, 853, 880, "#b0705c"]], bands: [550], doors: [[1256, 38, 893, "arch", IRON, "#d6c391"], [1413, 66, 888, "arch", DARK, "#dcd8cc"]] },
};

/** One front from its row in the list. */
function draw(m, s) {
  const { sections, strips } = body(m, s), f = front(m), eave = strips[0].n && m.strips[0].n ? min(...strips.filter((q) => q.d0 < 0.5).map((q) => q.h0)) : strips[0].h0, [x0, x1] = s.x, [foot, gutter] = s.y;
  const U = (x) => ((x - x0) / (x1 - x0)) * m.W, Y = (y) => ((foot - y) / (foot - gutter)) * eave, k = m.W / (x1 - x0), look = { trim: s.trim, sash: s.sash, hood: s.hood };
  for (const [a, b, top, low, color] of s.panels ?? []) f.box(max(0, U(a)), min(m.W, U(b)), max(0.02, Y(low)), Y(top), b - a > (x1 - x0) * 0.8 && low - top > (foot - gutter) * 0.1 ? 0.02 : 0.035, color);
  if (s.topWall) { const [a, b, low, top, c] = s.topWall; f.box(U(a), U(b), Y(low), Y(top), 0, c, { back: -0.6 }); }
  for (const [top, low, cols = s.cols] of [...s.rows, ...(s.top ?? [])]) for (const c of cols) { const y1 = Y(top); f.window(U(c), s.w * k, Y(low), y1, look); if (s.peaks && top > 500) f.gable(U(c) - 0.95, U(c) + 0.95, y1 + 0.38, y1 + 0.85, 0.18, s.peaks, -0.3); }
  for (const y of s.bands ?? []) f.box(0, m.W, Y(y) - 0.09, Y(y) + 0.09, 0.14, s.bandColor ?? "#9b8f80");
  // The gutter ledge.
  if (!s.gable && !s.topWall) { f.box(0, m.W, eave - 0.42, eave - 0.16, 0.2, s.trim ?? s.wall); f.box(0, m.W, eave - 0.18, eave + 0.04, 0.38, "#5c5049"); }
  for (const [u, w, top, kind, color, around] of s.doors ?? []) {
    const c = U(u), y1 = Y(top), wide = w * k;
    if (kind === "arch") { if (around) f.arch(c, wide + 0.55, 0.03, y1 + 0.28, 0.12, around); f.arch(c, wide, 0.04, y1, 0.15, color); }
    else if (kind === "door") { if (around) f.box(c - wide / 2 - 0.2, c + wide / 2 + 0.2, 0.03, y1 + 0.2, 0.06, around); f.box(c - wide / 2, c + wide / 2, 0.04, y1, 0.1, color); }
    else f.window(c, wide, max(0.7, y1 - max(0.7, min(1.7, wide * 1.1))), y1, { trim: around, sash: color, sill: false });
  }
  if (s.pediment) { const [a, b, low, top, c] = s.pediment; f.gable(U(a), U(b), Y(low), Y(top), 0.25, c, -0.3); f.box(U(a), U(b), Y(low) - 0.2, Y(low), 0.3, c); }
  if (s.gable) { const [a, b, low, top, c] = s.gable; f.gable(U(a), U(b), Y(low), Y(top), 0.05, c, -0.7); }
  if (s.parapet) { const [a, b, low, top, c] = s.parapet, y = Y(low), z = Y(top), w = (U(a) + U(b)) / 2; f.box(U(a), U(b), y, z, 0, c, { back: -0.5 }); f.arch(w, m.W * 0.72, y + 0.2, z - 0.7, 0.05, TILE, { back: -0.3 }); f.box(U(a), U(b), z, z + 0.15, 0.15, TILE, { back: -0.6 }); }
  if (s.crest) {
    // A white crest with scrolls, stone balls and points along the gutter.
    const c = "#e6e4da", w = m.W, e = eave;
    f.box(0, w, e, e + 0.75, 0.05, c, { back: -0.45 });
    for (const q of [0.1, 0.5, 0.9]) f.box(w * q - 0.4, w * q + 0.4, e + 0.75, e + 1.25, 0.05, c, { back: -0.45 });
    for (const q of [0.3, 0.7]) f.gable(w * q - 0.75, w * q + 0.75, e + 0.75, e + 1.3, 0.05, c, -0.45);
    for (const q of [0.04, 0.3, 0.5, 0.7, 0.96]) f.finial(w * q, e + 1.1, e + 2.2, q === 0.5 ? "#c9a94e" : c);
  }
  for (const u of s.ovals ?? []) { f.box(U(u) - 0.4, U(u) + 0.4, Y(s.ovalY) - 0.28, Y(s.ovalY) + 0.28, 0.06, s.trim); f.box(U(u) - 0.26, U(u) + 0.26, Y(s.ovalY) - 0.16, Y(s.ovalY) + 0.16, 0.09, PANE); }
  for (const [u, low, top] of s.finials ?? []) f.finial(U(u), Y(low), Y(top), "#7d7a6e", 0.5);
  if (s.balcony) {
    const [a, b, y] = s.balcony, h = Y(y), n = max(3, round((U(b) - U(a)) / 0.4));
    f.box(U(a), U(b), h - 0.2, h, 0.95, "#8d8478", { back: 0 }); f.box(U(a), U(b), h + 0.92, h + 1, 0.95, IRON, { back: 0.87 });
    for (let i = 0; i <= n; i++) { const u = U(a) + 0.08 + ((U(b) - U(a) - 0.16) * i) / n; f.box(u - 0.07, u + 0.07, h, h + 0.92, 0.95, IRON, { back: 0.3 }); }
  }
  if (s.awning) { const [a, b, y, c] = s.awning; f.out.push({ ring: [f.at(U(a), 1.3), f.at(U(b), 1.3), f.at(U(b), -0.2), f.at(U(a), -0.2)], base: Y(y) - 0.45, top: Y(y) + 0.1, roof: "slope", roofHeight: 0.4, slopeToward: (round((atan2(m.t[1], -m.t[0]) * 180) / PI) + 360) % 360, wall: c, roofColor: c, windows: "none" }); }
  for (const u of s.dormers ?? []) { const d = 0.7; f.dormer(U(u), s.dw, d, roofAt(strips, d) + 0.05, 1.95, s.dc, s.ds ?? WHITE); }
  // Windows in the raised lantern behind the front roof.
  if (s.lw) for (const [i, q] of strips.entries()) if (i && !m.strips[0].n && q.h0 > strips[i - 1].h1 + 1.8) {
    const low = strips[i - 1].h1, gap = q.h0 - low, h = min(1.35, gap - 0.8), g = { ...f, ...front({ o: f.at(0, -q.d0), t: m.t }) };
    for (const u of s.lw) g.window(U(u), min(0.95, s.w * k), low + (gap - h) / 2 + 0.1, low + (gap + h) / 2 + 0.1, { trim: s.trim, sash: s.sash ?? DARK, sill: false, plain: true });
    sections.push(...g.out);
  }
  // Every other wall that faces a street or a courtyard gets the same floors, with plainer windows.
  for (const [a, b, z] of m.walls) {
    const L = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], same = t[0] * m.t[0] + t[1] * m.t[1] > 0.9 && abs((a[0] - m.o[0]) * -m.t[1] + (a[1] - m.o[1]) * m.t[0]) < 2.5;
    if (z > 7 || same || L < 2.6) continue;
    const g = front({ o: a, t }), n = max(1, round(L / 2.7)), wall = min(...strips.map((q) => min(q.h0, q.h1)));
    for (const [top, low] of s.rows) { const y1 = Y(top), y0 = Y(low); if (y1 > wall - 0.3 || y0 < z) continue; for (let i = 0; i < n; i++) g.window((L * (i + 0.5)) / n, min(1.05, s.w * k), y0, y1, { trim: s.trim, sash: s.sash, sill: false, plain: true }); }
    g.box(0, L, wall - 0.3, wall - 0.05, 0.2, "#6b5f56");
    sections.push(...g.out);
  }
  return [...sections, ...f.out];
}

const NAMES = Object.fromEntries(Object.entries(read(`${PLACE}/facts.json`)).map(([id, f]) => [id, f.name]));
/** Heights so far are above the street at the front. A section's height is above the usual ground around the whole building, so the difference is added. */
function save(id, name, houses, sections, sources, notes) {
  const rings = sections.filter((s) => !s.base).map((s) => s.ring), { foot, rise } = footing(ground, rings.flat().map(([x, y]) => new Vector2(x, y))), [m] = houses, f = front(m).at(m.W / 2, 1.5), low = (m.walls ?? []).filter((w) => m.g && abs(w[2]) < 0.8).map(([a, b]) => ground((a[0] + b[0]) / 2, -(a[1] + b[1]) / 2)), up = (low.length ? low.reduce((x, y) => x + y) / low.length : ground(f[0], -f[1])) - foot - rise, tall = max(...sections.map((s) => s.top));
  const list = sections.map(({ ring, base, top, roof, roofHeight, slopeToward, ridge, windows, wall, roofColor }) => ({ outline: ring.map(spot), ...(base && { base: cm(max(0.05, base + up)) }), top: cm(max(0.1, top + up)), ...(roof && { roof, roofHeight: cm(roofHeight) }), ...(slopeToward !== undefined && { slopeToward }), ...(ridge && { ridge }), windows, wall, roofColor }));
  const above = cm(max(...list.map((q) => q.top))), high = abs(above - tall) > tall * 0.08 ? above : tall;
  const head = { id, name, by: BY, facts: { height: { value: round(high * 10) / 10, source: LASER, checked: DAY } }, shapeSources: [`https://www.openstreetmap.org/way/${id.slice(1)}`, LASER, ...sources.map(photo)], notes };
  writeFileSync(`${PLACE}/buildings/${id}.json`, `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "sections": [\n${list.map((s) => `    ${JSON.stringify(s)}`).join(",\n")}\n  ]\n}\n`);
  return list.length;
}

/** Plaster colors for a house nobody photographed well enough, chosen from the ones seen in the same streets. */
const PLASTERS = ["#e3d3b4", "#d9c39a", "#e6d8c8", "#cfc6b6", "#dcb99a", "#e8dfc6", "#c9b48e", "#d8c8b8"];
/** A plainer house on the other streets: measured walls, roof and chimneys, with evenly spaced windows. `seen` holds what its photos show. */
function plain(m, seen = {}) {
  const c = seen.c ?? [m.color ?? PLASTERS[m.key % PLASTERS.length]], wall = seen.back ?? c[0], tile = seen.roof ?? TILE, trim = seen.trim ?? "#ebe4d4", sash = seen.sash;
  const { sections, strips } = body(m, { wall, roof: tile, lantern: seen.lantern ?? wall, chimney: seen.chimney ?? PLASTER, dormers: seen.dormers ?? m.dormers }), along = (a) => (a[0] - m.o[0]) * m.t[0] + (a[1] - m.o[1]) * m.t[1], off = (a) => abs((a[0] - m.o[0]) * -m.t[1] + (a[1] - m.o[1]) * m.t[0]);
  const fronts = m.walls.filter(([a, b]) => { const L = hypot(b[0] - a[0], b[1] - a[1]); return ((b[0] - a[0]) * m.t[0] + (b[1] - a[1]) * m.t[1]) / L > 0.94 && off(a) < 2.5; });
  const corner = !!m.strips[0].n, eave = corner ? min(...m.walls.map((w) => w[3])) : max(3, strips[0].h0), floors = seen.floors ?? max(1, round((eave - 0.4) / (m.lv && abs((eave - 0.4) / m.lv - 3.4) < 0.7 ? (eave - 0.4) / m.lv : 3.35))), pitch = (eave - 0.4) / floors;
  const ends = fronts.flatMap(([a, b]) => [along(a), along(b)]), from = min(...ends), span = max(...ends) - from;
  for (const [nth, w] of m.walls.entries()) {
    const [a, b, z, high] = w, coat = seen.paint?.[nth], L = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], g = front({ o: a, t }), main = fronts.includes(w), street = main || (z < 1.5 && L > 5), top = corner ? min(eave, high) : min(eave, max(high, 2.5));
    const n = main && !coat ? c.length : 1, step = seen.step ?? 2.55;
    for (let k = 0; k < n; k++) {
      // Houses that share one outline each get their part of the front, also when it bends.
      const x0 = n > 1 ? max(0, from + (span * k) / n - along(a)) : 0, x1 = n > 1 ? min(L, from + (span * (k + 1)) / n - along(a)) : L;
      if (x1 - x0 < 0.4) continue;
      if (coat) g.box(x0, x1, 0, top, 0.02, coat);
      if (n > 1) g.box(x0, x1, 0, top, 0.02, c[k]);
      if (main && seen.shops?.[k]) g.box(x0, x1, 0.02, pitch - 0.1, 0.035, seen.shops[k]);
      const bays = max(1, round((x1 - x0 - 0.6) / step)), at = (i) => x0 + ((x1 - x0) * (i + 0.5)) / bays, door = main ? floorOf(bays / 2) : -1;
      for (let q = 0; q < floors; q++) {
        const y0 = q * pitch + pitch * (q ? 0.27 : 0.3), h = min(q === floors - 1 && floors > 2 ? 1.45 : 1.75, pitch * 0.55), y1 = y0 + h;
        if (y1 > top - 0.35 || y0 < z + 0.3 || x1 - x0 < 1.6) continue;
        for (let i = 0; i < bays; i++) {
          if (!q && i === door) { g.arch(at(i), 1.75, 0.03, min(3.1, pitch - 0.3), 0.06, "#a99d8a"); g.arch(at(i), 1.3, 0.04, min(2.85, pitch - 0.45), 0.09, seen.door ?? "#4a3a2e"); continue; }
          if (street) g.box(at(i) - 0.68, at(i) + 0.68, y0 - 0.14, y1 + 0.14, 0.05, trim);
          // One light surround does for the frame too. Courtyard windows are only panes, which keeps 127 houses light to load.
          const e = street ? 0.45 : 0.52, edge = street ? 0.06 : 0, d = street ? 0.08 : 0.05; g.box(at(i) - e, at(i) + e, y0 + edge, y1 - edge, d, PANE, { windows: "glass" });
          if (main) g.box(at(i) - 0.035, at(i) + 0.035, y0, y1, d + 0.03, sash ?? "#ded8ca");
        }
      }
    }
    if (street && z < 1.5) { if (floors > 1) g.box(0, L, pitch - 0.16, pitch + 0.02, 0.12, trim); g.box(0, L, top - 0.38, top - 0.14, 0.18, trim); }
    if (main && !corner) g.box(0, L, top - 0.16, top + 0.04, 0.34, "#5c5049");
    sections.push(...g.out);
  }
  const f = front(m);
  if (!corner && strips[0].h1 - strips[0].h0 > 1.5) for (const u of seen.dormers ?? m.dormers) f.dormer(u, 1.35, 0.8, roofAt(strips, 0.8) + 0.05, 1.8, "#4a4642");
  for (const [u, y] of m.attic ?? []) f.dormer(u, 1.35, 0.8, y + 0.05, 1.8, "#4a4642");
  return [...sections, ...f.out];
}
const floorOf = Math.floor;

/** The bell tower of the cathedral, over the passage from Dziekania Street. Its height follows the laser, and its openings a photo. */
function belfry() {
  const A = [175.5, 953.3], B = [169.6, 960.2], C = [162.4, 954], E = [168.5, 947.9], ring = [E, A, B, C], out = [], WALL = "#d8c9b2", UP = "#ddd3bd", LEDGE = "#8f8676", K = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2], grow = (k) => ring.map(([x, y]) => [K[0] + (x - K[0]) * k, K[1] + (y - K[1]) * k]);
  const add = (r, base, top, wall, more) => out.push({ ring: r, base, top, wall, roofColor: wall, windows: "none", ...more });
  add(ring, 0, 19.4, WALL); add(grow(1.05), 19.2, 19.6, LEDGE); add(grow(0.97), 19.6, 26.6, UP); add(grow(1.04), 26.3, 26.7, LEDGE); add(grow(1.07), 26.7, 31.2, "#8e4a34", { roof: "pointed", roofHeight: 4.4, roofColor: "#9a5038" });
  const dot = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => [K[0] + x, K[1] + y]); add(dot(0.16), 30.9, 33.3, IRON); add(dot(0.22), 31.5, 31.8, IRON); add([[K[0] - 0.4, K[1] - 0.5], [K[0] + 0.5, K[1] + 0.4], [K[0] + 0.4, K[1] + 0.5], [K[0] - 0.5, K[1] - 0.4]], 32.5, 32.6, IRON);
  for (const [i, [o, e]] of [[A, B], [B, C], [C, E], [E, A]].entries()) {
    const L = hypot(e[0] - o[0], e[1] - o[1]), t = [(e[0] - o[0]) / L, (e[1] - o[1]) / L], f = front({ o, t }), u = L / 2;
    f.box(u - 3.3, u + 3.3, 20.2, 20.32, 0, LEDGE); f.box(u - 3.3, u + 3.3, 24.4, 24.52, 0, LEDGE); f.arch(u, 2.3, 21.6, 25.3, -0.1, "#e8e0cc"); f.arch(u, 1.9, 21.7, 25.1, -0.06, "#3b3733"); for (let y = 21.9; y < 24.4; y += 0.45) f.box(u - 0.95, u + 0.95, y, y + 0.12, 0, "#5a544c");
    for (const y of [16.6, 11.6, 7]) f.window(u + 0.2, 1.1, y, y + 1.4, { trim: "#c6b79d", sash: DARK, sill: false, plain: true });
    if (i % 2 === 0) { f.arch(u + 0.9, 4.2, 0.03, 4.9, 0.06, "#c2b49b"); f.arch(u + 0.9, 3.7, 0.04, 4.6, 0.1, "#2a2623"); }
    out.push(...f.out);
  }
  return { m: { W: L0(A, B), o: A, t: [(B[0] - A[0]) / L0(A, B), (B[1] - A[1]) / L0(A, B)] }, sections: out };
}
const L0 = (a, b) => hypot(b[0] - a[0], b[1] - a[1]);

mkdirSync(`${PLACE}/buildings`, { recursive: true });
const { market, streets, seen } = read(new URL("old-town.json", import.meta.url).pathname), ids = [...new Set(market.map((m) => m.id))];
let total = 0;
for (const id of ids) {
  const own = market.filter((m) => m.id === id), sections = own.flatMap((m) => draw(m, FRONTS[m.key])).filter((s) => size(s.ring) > 0.085), files = [...new Set(own.flatMap((m) => FRONTS[m.key].p))].map((k) => P[k]);
  const number = own.map((m) => m.key).join(", ");
  total += save(id, NAMES[id] ?? (id === "w101331255" ? "Jezuicka 1/3" : `Rynek Starego Miasta ${number}`), own, sections, files, "Roof, chimneys and height follow the survey office's laser scan, 0.5 m grid. The height is the highest point above the street. Windows, doors, dormers and colors of the front follow the photos. The paintings and carvings are only flat patches of color, and the windows at the back and sides are estimated from the front.");
}
console.log(`${ids.length} buildings, ${total} sections`);
let more = 0, drawn = 0;
for (const m of streets) {
  const see = seen[m.key] ?? {}, sections = plain(m, see).filter((q) => size(q.ring) > 0.085 || q.top - q.base < 0.2 ? size(q.ring) > 0.085 : false);
  more += save(m.id, NAMES[m.id] || m.no || `Old Town house ${m.key}`, [m], sections, see.p ?? [], `Roof, chimneys and height follow the survey office's laser scan, 0.5 m grid. The height is the highest point above the street. ${see.p ? "Wall colors follow the photos." : "Wall colors are typical of the street, not checked."} Windows and doors are spaced evenly, not copied one by one.`); drawn++;
}
const tower = belfry(); more += save("w404050658", "St. John's Cathedral bell tower", [tower.m], tower.sections, ["Na dzwonnice.JPG"], "Height follows the survey office's laser scan. The height includes the cross, which is estimated. Openings and ledges follow the photo, and the sides that it doesn't show are estimated from it.");
console.log(`${drawn} other houses and the bell tower, ${more} sections`);
