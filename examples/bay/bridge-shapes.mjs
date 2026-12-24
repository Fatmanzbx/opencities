import { groundFrom, shapeBridge } from "../../packages/opencities/src/builder/bridges.mjs";
import { project } from "../../packages/opencities/src/builder/geo.mjs";

// Keep the actual OSM centerlines, but replace the builder's estimated generic
// overpass heights across this crossing and its immediate approaches.
const westEastbound = [661905443, 739661211, 50690291, 661905446, 179235221, 52721870, 50691047];
const westWestbound = [11415208, 23874736, 8921938, 1343738800, 120813417];
const eastEastbound = [52527662, 1212176124, 237731428, 236348365];
const eastWestbound = [839972875, 236348361, 236348360, 929579737, 497579295];
export const bridgeWays = new Set([...westEastbound, ...westWestbound, ...eastEastbound, ...eastWestbound]);
const westTowers = [[432712476, 139.6], [432712477, 153], [432712478, 153], [432712479, 139.6]];
const eastTower = 237735191, centerAnchor = 236374789;
export const modeledSupports = new Set([...westTowers.map(([id]) => id), eastTower, centerAnchor]);

const west = [
  [-122.391849, 29], [-122.3905, 43], [-122.3860, 56], [-122.3806, 66],
  [-122.37786, 68], [-122.37508, 66], [-122.36990, 60], [-122.36447, 55],
];
const east = [
  [-122.36633, 55], [-122.36378, 54], [-122.35851, 56], [-122.3538, 55],
  [-122.3440, 42], [-122.3355, 23], [-122.3277, 6],
];
const westSteel = "#88949f", darkSteel = "#64717f", concrete = "#b4b0a5", white = "#d8dddc", cable = "#c2c9c9";
const round = v => Math.round(v * 10) / 10;
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function height(profile, lon) {
  if (lon <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    const [lo, a] = profile[i - 1], [hi, b] = profile[i];
    if (lon <= hi) return a + (b - a) * (lon - lo) / (hi - lo);
  }
  return profile.at(-1)[1];
}

export function addBridge(scene, center, features) {
  const { to, from } = project(center), { decks = [], deckColors = [], beams = [], parts } = scene;
  Object.assign(scene, { decks, deckColors, beams });
  const beam = (color, half, a, z, b, w) => beams.push([color, half, ...a.map(round), round(z * 2), ...b.map(round), round(w * 2)]);
  const feature = id => {
    const line = features.get(id)?.geometry;
    if (!line?.length || line.some(point => !point)) throw new Error(`Bridge feature w${id} is missing or cut off.`);
    return line;
  };
  const middle = id => {
    const ring = feature(id).slice(0, -1);
    return { lat: ring.reduce((sum, p) => sum + p.lat, 0) / ring.length, lon: ring.reduce((sum, p) => sum + p.lon, 0) / ring.length };
  };

  const westLower = lon => height(west, lon), westUpper = lon => westLower(lon) + 10.5, eastLower = lon => height(east, lon);
  // Preserve connected approaches and the two portal grades while the East
  // Span returns to side-by-side decks. The exact road stations come from OSM.
  const tie = (profile, lon, up, ramp) => x => profile(x) + (up - profile(lon)) * Math.max(0, 1 - Math.abs(x - lon) / ramp);
  const eastboundPortal = feature(50691047).at(-1).lon, westboundPortal = feature(11415208)[0].lon;
  const atGround = groundFrom(scene.hills);
  const approach = (profile, point, ramp = 0.002) => {
    const at = to(point), locked = [];
    for (const [width, ...line] of decks) if (width > 6) {
      for (let i = 0; i < line.length; i += 3) if (line[i] === at[0] && line[i + 1] === at[1]) locked.push(line[i + 2] / 2);
    }
    locked.sort((a, b) => Math.abs(a - profile(point.lon)) - Math.abs(b - profile(point.lon)));
    return tie(profile, point.lon, locked[0] ?? atGround(at), ramp);
  };
  const fromCity = approach(westLower, feature(westEastbound[0])[0]);
  const toCity = approach(westUpper, feature(westWestbound.at(-1)).at(-1));
  const toOakland = approach(tie(eastLower, eastboundPortal, westLower(eastboundPortal), 0.003), feature(eastEastbound.at(-1)).at(-1));
  const fromOakland = approach(tie(lon => eastLower(lon) + 2, westboundPortal, westUpper(westboundPortal), 0.004), feature(eastWestbound[0])[0]);

  function road(ids, profile, width, color) {
    for (const id of ids) {
      const line = feature(id), points = [];
      // Keep collision segments short even across the 3.2 km OSM line on the West Span.
      for (let j = 0; j < line.length - 1; j++) {
        const [a, b] = [line[j], line[j + 1]], p = to(a), q = to(b);
        const n = Math.max(1, Math.ceil(distance(p, q) / 44));
        for (let i = 0; i < n; i++) points.push([...lerp(p, q, i / n).map(Math.round), round(profile(a.lon + (b.lon - a.lon) * i / n) * 2)]);
      }
      const last = line.at(-1);
      points.push([...to(last), round(profile(last.lon) * 2)]);
      decks.push([width, ...points.flat()]);
      deckColors.push(color);
    }
  }
  road(westEastbound, fromCity, 20, darkSteel);
  road(westWestbound, toCity, 20, darkSteel);
  road(eastEastbound, toOakland, 23, white);
  road(eastWestbound, fromOakland, 23, white);

  const w1 = middle(1136339258), w4 = middle(centerAnchor), w7 = middle(1136339259);
  const towers = westTowers.map(([id, top]) => { const { lat, lon } = middle(id); return { at: [lat, lon], top }; });
  const ends = [w1, w4, w7].map(({ lat, lon }) => [lat, lon]);
  const aboveWest = p => toCity(from(p).lon);
  for (let i = 0; i < 2; i++) {
    const detail = shapeBridge({
      type: "suspension", deck: 77, towerWidth: 23, width: 22, legThickness: 2.15, color: westSteel, towerColor: darkSteel,
      towers: towers.slice(i * 2, i * 2 + 2), ends: ends.slice(i, i + 2), crossbars: [84, 104, 131], braced: true, lowest: 4,
    }, center, aboveWest);
    beams.push(...detail.beams);
    decks.push(...detail.cables);
    for (const _ of detail.cables) deckColors.push(westSteel);
  }

  // Two stacked decks share a stiffening truss. The central concrete pier
  // stops below them and its anchor blocks stand clear of the carriageway.
  const a = to(w1), b = to(w7), span = distance(a, b);
  const cross = [-(b[1] - a[1]) / span, (b[0] - a[0]) / span];
  const offset = (p, m) => [p[0] + cross[0] * m * 2, p[1] + cross[1] * m * 2];
  const trussPanels = Math.round(span / 35);
  for (const side of [-10.5, 10.5]) {
    const start = offset(a, side), end = offset(b, side);
    for (let i = 0; i < trussPanels; i++) {
      const p = lerp(start, end, i / trussPanels), q = lerp(start, end, (i + 1) / trussPanels);
      const h = aboveWest(p), j = aboveWest(q);
      beam(darkSteel, 0.25, p, h - 0.4, q, j - 0.4);
      beam(darkSteel, 0.24, p, h - 11.1, q, j - 11.1);
      beam(westSteel, 0.22, p, i % 2 ? h - 11.1 : h - 0.4, q, i % 2 ? j - 0.4 : j - 11.1);
    }
  }
  const anchor = to(w4);
  for (const side of [-19, 19]) beam(concrete, 6, offset(anchor, side), 0, offset(anchor, side), 88);
  const footprint = feature(centerAnchor).slice(0, -1).flatMap(to);
  parts.push([124, 0, 0, 0, 0, 3, concrete, concrete, centerAnchor, `w${centerAnchor}`, ...footprint]);
  for (const [id] of westTowers) {
    const p = to(middle(id));
    for (const side of [-11.5, 11.5]) beam(concrete, 4, offset(p, side), 0, offset(p, side), 16);
  }

  // The East Span's tower is a four-shaft mast. Its single cable loops
  // around the short west end and anchors at the long east end on both sides.
  const tower = to(middle(eastTower)), axisEnd = to({ lat: 37.81735, lon: -122.35502 });
  const axisLength = distance(tower, axisEnd);
  const along = [(axisEnd[0] - tower[0]) / axisLength, (axisEnd[1] - tower[1]) / axisLength];
  const at = (s, side) => [tower[0] + 2 * (s * along[0] - side * along[1]), tower[1] + 2 * (s * along[1] + side * along[0])];
  for (const s of [-3, 3]) for (const side of [-3, 3]) beam(white, 1.9, at(s, side), 8, at(s * 0.75, side * 0.75), 160);
  beam(concrete, 11, tower, 0, tower, 11);
  for (const z of [30, 55, 82, 110, 137, 157]) beam(white, 0.8, at(0, -4.3), z, at(0, 4.3), z);
  for (const side of [-1, 1]) {
    const line = [];
    for (const [end, direction] of [[180, -1], [385, 1]]) {
      const count = Math.ceil(end / 13), stroke = [];
      for (let i = 0; i <= count; i++) {
        const t = i / count, s = end * t * direction;
        const p = at(s, side * (3 + 27 * t)), floor = height(east, from(p).lon) + 2;
        const upper = floor + (160 - floor) * (1 - t) ** 2;
        stroke.push([...p.map(Math.round), round(upper * 2)]);
        if (i > 0 && upper - floor > 2) beam(cable, 0.20, p, floor, p, upper);
      }
      if (direction < 0) line.push(...stroke.reverse());
      else line.push(...stroke.slice(1));
    }
    decks.push([1, ...line.flat()]);
    deckColors.push(cable);
  }
  beam(cable, 0.43, at(-180, -30), height(east, from(at(-180, -30)).lon) + 2, at(-180, 30), height(east, from(at(-180, 30)).lon) + 2);

  for (const id of [1034692519, 1034692520, 862431300, 862431305, 862431294]) {
    const p = to(middle(id)), up = height(east, from(p).lon) - 2;
    beam(concrete, 4.2, p, 0, p, up);
  }
  for (const id of [237731428, 236348361]) {
    const line = feature(id).map(to);
    let remaining = 170;
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1], q = line[i], run = distance(p, q) / 2;
      while (remaining < run) {
        const pier = lerp(p, q, remaining / run), { lon } = from(pier);
        if (lon > -122.3536 && lon < -122.3285) {
          const up = height(east, lon) - 2;
          beam(concrete, 3.05, pier, 0, pier, up);
        }
        remaining += 128;
      }
      remaining -= run;
    }
  }
}
