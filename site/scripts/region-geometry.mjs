import { deckColor } from "../../packages/opencities/src/engine/scenery-format.mjs";
import { ShapeUtils, Vector2 } from "three";
import { area, boxOf, inside, METERS } from "../../packages/opencities/src/builder/geo.mjs";

const latitudeUnits = METERS * 2;
const longitudeUnits = (lat) => latitudeUnits * Math.cos(lat * Math.PI / 180);
const EPSILON = 1e-7;
// Regional reprojection otherwise writes up to 17 digits per coordinate. Five
// centimeters retains the source precision and keeps the streamed JSON small.
const rounded = (v) => Math.round(v * 10) / 10;
const coordinates = (line) => line.flat().map(rounded);
const samePoint = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < EPSILON);
const contains = ([west, south, east, north], [x, y]) =>
  x >= west - EPSILON && x <= east + EPSILON && y >= south - EPSILON && y <= north + EPSILON;
const intersects = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const centerOf = ([west, south, east, north]) => [(west + east) / 2, (south + north) / 2];
const at = (a, b, t) => t === 0 ? a : t === 1 ? b : a.map((v, i) => v + (b[i] - v) * t);

function points(flat, stride) {
  const out = [];
  for (let i = 0; i < flat.length; i += stride) out.push(flat.slice(i, i + stride));
  return out;
}

/** Divide the part of the first rectangle outside the second into at most four rectangles. */
function outside(rectangle, cover) {
  const [w, s, e, n] = rectangle;
  const west = Math.max(w, cover[0]), south = Math.max(s, cover[1]);
  const east = Math.min(e, cover[2]), north = Math.min(n, cover[3]);
  if (east <= west || north <= south) return [rectangle];
  return [[w, s, west, n], [east, s, e, n], [west, s, east, south], [west, north, east, n]]
    .filter(([left, bottom, right, top]) => left < right && bottom < top);
}

/** Portion of a segment inside a rectangle, as fractions of its original length. */
function segment(a, b, box) {
  let first = 0, last = 1;
  for (const i of [0, 1]) {
    const d = b[i] - a[i];
    if (Math.abs(d) < EPSILON) {
      if (a[i] < box[i] - EPSILON || a[i] > box[i + 2] + EPSILON) return null;
      continue;
    }
    const from = (box[i] - a[i]) / d, to = (box[i + 2] - a[i]) / d;
    first = Math.max(first, Math.min(from, to));
    last = Math.min(last, Math.max(from, to));
  }
  return first < last ? [first, last] : null;
}

function clipLine(line, index, boxes, owner) {
  const kept = [];
  let current;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const splits = [0, 1];
    for (const box of boxes) {
      const range = segment(a, b, box);
      if (range) splits.push(...range);
    }
    splits.sort((x, y) => x - y);
    const ranges = [];
    for (let j = 1; j < splits.length; j++) {
      const lo = splits[j - 1], hi = splits[j];
      if (hi - lo < EPSILON || owner(at(a, b, (lo + hi) / 2)) !== index) continue;
      if (ranges.at(-1)?.[1] === lo) ranges.at(-1)[1] = hi;
      else ranges.push([lo, hi]);
    }
    for (const [lo, hi] of ranges) {
      const from = at(a, b, lo), to = at(a, b, hi);
      if (samePoint(from, to)) continue;
      if (!current || !samePoint(current.at(-1), from)) kept.push(current = [from]);
      current.push(to);
    }
    if (ranges.at(-1)?.[1] !== 1) current = undefined;
  }
  return kept;
}

/** Reconnect survey cuts of the same road, using the preferred survey at the seam. */
function meetRoads(rows, owner) {
  const ends = rows.flatMap(({ line, width, index }) => [false, true].flatMap((last) => {
    const point = last ? line.at(-1) : line[0], inside = last ? line.at(-2) : line[1];
    const x = inside[0] - point[0], y = inside[1] - point[1], length = Math.hypot(x, y);
    if (length < EPSILON) return [];
    const dx = x / length, dy = y / length;
    // An outer map edge or a local intersection has no other owner to join.
    const across = owner([point[0] - dx * 0.1, point[1] - dy * 0.1]);
    if (across < 0 || across === index) return [];
    return [{ line, width, index, last, point, dx, dy, across }];
  }));
  const pairs = [];
  for (const preferred of ends) {
    for (const next of ends) {
      if (next.index <= preferred.index || next.index !== preferred.across || next.across !== preferred.index ||
        next.width !== preferred.width || preferred.dx * next.dx + preferred.dy * next.dy > -0.9) continue;
      const horizontal = Math.hypot(preferred.point[0] - next.point[0], preferred.point[1] - next.point[1]);
      const vertical = Math.abs((preferred.point[2] ?? 0) - (next.point[2] ?? 0));
      if (horizontal <= 2 && vertical <= 4) pairs.push({ preferred, next, distance: horizontal + vertical });
    }
  }
  const used = new Set();
  for (const { preferred, next } of pairs.sort((a, b) => a.distance - b.distance)) {
    if (used.has(preferred) || used.has(next) || samePoint(preferred.point, next.point)) continue;
    used.add(preferred);
    used.add(next);
    const line = next.line, startsHere = next.last ? [...line].reverse() : [...line];
    const shift = preferred.point.map((value, i) => value - next.point[i]);
    const fixed = [preferred.point];
    let distance = 0;
    // Decay the correction over 24 m, retaining the survey position and grade beyond it.
    const blend = 48;
    for (let i = 1; i < startsHere.length; i++) {
      const a = startsHere[i - 1], b = startsHere[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (distance < blend && distance + length > blend) fixed.push(at(a, b, (blend - distance) / length));
      distance += length;
      fixed.push(i === startsHere.length - 1 || distance >= blend
        ? b : b.map((v, j) => v + shift[j] * (1 - distance / blend)));
    }
    line.splice(0, line.length, ...(next.last ? fixed.reverse() : fixed));
  }
}

function clipRing(ring, box) {
  let out = ring;
  for (const [i, sign, edge] of [[0, 1, box[0]], [1, 1, box[1]], [0, -1, box[2]], [1, -1, box[3]]]) {
    const input = out, inside = (p) => (p[i] - edge) * sign >= 0;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const a = input[j], b = input[(j + 1) % input.length];
      if (inside(a)) out.push(a);
      if (inside(a) !== inside(b)) {
        const cross = at(a, b, (edge - a[i]) / (b[i] - a[i])).slice();
        cross[i] = edge;
        out.push(cross);
      }
    }
    out = out.filter((p, j) => !samePoint(p, out[(j + 1) % out.length]));
    if (out.length < 3) return [];
  }
  return Math.abs(area(out)) < EPSILON ? [] : [out];
}

function clipArea(ring, rectangles) {
  const bounds = boxOf(ring);
  const matches = rectangles.filter((box) => intersects(box, bounds));
  if (matches.some((box) => contains(box, bounds.slice(0, 2)) && contains(box, bounds.slice(2)))) return [ring];
  if (!matches.length) return [];
  // More than two crossings at one edge may leave separate islands. Triangulate
  // before clipping in that case, so the shoreline has no false connecting edge.
  const splits = (axis, edge) => ring.reduce((n, a, i) =>
    n + Number((a[axis] >= edge) !== (ring[(i + 1) % ring.length][axis] >= edge)), 0) > 2;
  const pieces = matches.some((box) => box.some((edge, i) => splits(i % 2, edge)))
    ? ShapeUtils.triangulateShape(ring.map(([x, y]) => new Vector2(x, y)), []).map((ids) => ids.map((i) => ring[i]))
    : [ring];
  return matches.flatMap((box) => pieces.flatMap((p) => clipRing(p, box)));
}

function placeModel(model, move, up) {
  let original = [0, 0, 0], previous = [0, 0, 0];
  const locations = [];
  const corners = points(model.corners, 3).flatMap((delta) => {
    original = original.map((v, i) => v + delta[i]);
    const [x, y] = move([original[0] / 5, original[2] / 5]);
    locations.push([x, y]);
    const now = [Math.round(x * 5), original[1] + up * 5, Math.round(y * 5)];
    const next = now.map((v, i) => v - previous[i]);
    previous = now;
    return next;
  });
  const spot = model.near?.map((v) => v / 5);
  return {
    anchor: spot ? move(spot) : centerOf(boxOf(locations)),
    model: {
      ...model, foot: model.foot + up * 5, corners,
      ...(spot && { near: move(spot).map((v) => Math.round(v * 5)) }),
    },
  };
}

function transform({ place, scene }, frame) {
  const east = longitudeUnits(frame.center[0]);
  const xOffset = (place.center[1] - frame.center[1]) * east;
  const yOffset = (place.center[0] - frame.center[0]) * latitudeUnits;
  const scale = east / longitudeUnits(place.center[0]);
  const move = ([x, y]) => [x * scale + xOffset, y + yOffset];
  return { move, up: 2 * ((scene.hills?.low ?? 0) - frame.low), scale };
}

/** Assemble geometry in one frame. Terrain, photography and trees are prepared separately. */
export function mergeGeometry(sources, frame) {
  const [lat, lon] = frame.center, east = longitudeUnits(lat);
  const boxes = sources.map(({ bounds: [w, s, e, n] }) =>
    [(w - lon) * east, (s - lat) * latitudeUnits, (e - lon) * east, (n - lat) * latitudeUnits]);
  const owner = (point) => boxes.findIndex((box) => contains(box, point));
  const transforms = sources.map((source) => transform(source, frame));
  const merged = {
    reach: frame.reach, buildings: [], parts: [], stadiums: [], roads: [], green: [],
    water: [], land: [], piers: [], islands: [], decks: [], deckColors: [], banks: [], posts: [],
    peaks: [], tapers: [], beams: [], models: [], gone: [],
    ...(sources.every(({ scene }) => scene.inland || !scene.land?.length) && { inland: true }),
  };

  // Keep the authored shape when the geometry provider at its address only has the plain block.
  const modelsById = new Map(), namedModels = new Map(), measuredTowers = [];
  sources.forEach(({ scene }, index) => {
    const { move, up } = transforms[index];
    for (const original of scene.models ?? []) {
      const { model, anchor } = placeModel(original, move, up);
      const named = namedModels.get(model.name) ?? [];
      if (owner(anchor) < 0 || (model.id && modelsById.has(model.id)) ||
        named.some(([x, y]) => Math.hypot(anchor[0] - x, anchor[1] - y) < 10)) continue;
      merged.models.push(model);
      if (model.id) modelsById.set(model.id, index);
      if (model.name) namedModels.set(model.name, [...named, anchor]);
    }
    for (const taper of scene.tapers ?? []) {
      const levels = taper.levels.map(([height, ...flat]) => [height, ...coordinates(points(flat, 2).map(move))]);
      const point = centerOf(boxOf(points(levels[0].slice(1), 2)));
      const top = levels.at(-1)[0];
      if (owner(point) >= 0 && !measuredTowers.some((other) => samePoint(point, other.point))) {
        measuredTowers.push({ point, top, index });
        merged.tapers.push({ ...taper, levels });
      }
    }
  });

  const solidSources = new Map(), joined = [];
  const roads = [], decks = [];
  let appearance = 0, nextGroup = 0;
  sources.forEach(({ scene }, index) => {
    if (scene.beyond || scene.falls?.length) throw new Error("Regional geometry does not support park mountains or waterfalls.");
    const { move, up, scale } = transforms[index];
    const boundary = boxes[index];
    const rectangles = boxes.slice(0, index).reduce((regions, box) => regions.flatMap((r) => outside(r, box)), [boundary]);
    const rings = (flat) => points(flat, 2).map(move);
    const xyu = (flat) => points(flat, 3).map(([x, y, u]) => [...move([x, y]), u + up]);
    const owns = (point) => owner(point) === index;
    // Older measured towers have no map ID. A block from another survey is the
    // same tower where its footprint contains the measured center at the same height.
    const matchingTowers = measuredTowers.filter((tower) => tower.index !== index);
    const measured = (height, ring) => matchingTowers.some(({ top, point }) => Math.abs(height - top) <= 12 && inside(point, ring));
    const open = (id, point) => {
      if (id && ((modelsById.has(id) && modelsById.get(id) !== index) || (solidSources.has(id) && solidSources.get(id) !== index))) return false;
      if (!owns(point)) return false;
      if (id) solidSources.set(id, index);
      return true;
    };

    // Keep a building's walls and roof together, even if its footprint crosses a seam.
    const anchors = new Map();
    for (const [id, , ...ring] of scene.buildings ?? []) {
      if (id) anchors.set(id, centerOf(boxOf(rings(ring))));
    }
    const removed = new Set(scene.gone);
    let local = 0;
    for (const row of scene.buildings ?? []) {
      while (removed.has(local)) {
        local++;
        merged.gone.push(appearance++);
      }
      const [id, height, ...ring] = row, place = rings(ring);
      const keep = !measured(height, place) && open(id, anchors.get(id) ?? centerOf(boxOf(place)));
      if (!keep || local >= (scene.joinedFrom ?? Infinity)) {
        merged.gone.push(appearance);
        if (keep) joined.push([id, height, ...coordinates(place)]);
      } else merged.buildings.push([id, height, ...coordinates(place)]);
      local++;
      appearance++;
    }

    const groups = new Map();
    for (const row of scene.parts ?? []) {
      const group = `${row[8]}:${row[9]}`;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(row);
    }
    for (const rows of groups.values()) {
      const id = rows[0][9], outlines = rows.map((row) => rings(row.slice(10)));
      if (!open(id, anchors.get(id) ?? centerOf(boxOf(outlines.flat())))) continue;
      const tower = rows.findIndex((row, i) => measured(row[0], outlines[i]));
      // Each source numbers sections independently. Equal group numbers must not share a footing here.
      rows.forEach((row, i) => {
        if (tower < 0 || Math.abs(row[0] - rows[tower][0]) > 12) merged.parts.push([...row.slice(0, 8), row[8] >= 1_000_000 ? row[8] : nextGroup, row[9], ...coordinates(outlines[i])]);
      });
      nextGroup++;
    }

    for (const [height, ...flat] of scene.stadiums ?? []) {
      const ring = rings(flat);
      if (owns(centerOf(boxOf(ring)))) merged.stadiums.push([height, ...coordinates(ring)]);
    }
    for (const [color, width, ...flat] of scene.beams ?? []) {
      const ends = xyu(flat);
      if (owns(at(...ends, 0.5))) merged.beams.push([color, width, ...coordinates(ends)]);
    }
    for (const [name, x, y, ...rest] of scene.peaks ?? []) {
      const point = move([x, y]);
      if (owns(point)) merged.peaks.push([name, ...point.map(rounded), ...rest]);
    }

    const bank = new Set(scene.banks);
    for (const [width, ...line] of scene.roads ?? []) {
      for (const kept of clipLine(rings(line), index, boxes, owner)) roads.push({ line: kept, width, index });
    }
    for (const [i, [width, ...line]] of (scene.decks ?? []).entries()) {
      const color = deckColor(scene.decks[i], scene.deckColors, i);
      for (const kept of clipLine(xyu(line), index, boxes, owner)) {
        if (bank.has(i)) merged.banks.push(decks.length);
        decks.push({ line: kept, width, index });
        merged.deckColors.push(color);
      }
    }
    for (const [x, y, height, turn, width] of scene.posts ?? []) {
      const point = move([x, y]);
      if (owns(point)) merged.posts.push([...point.map(rounded), rounded(height + up), Math.atan2(Math.sin(turn), scale * Math.cos(turn)), width]);
    }

    for (const key of ["land", "green", "water", "islands", "piers"]) {
      for (const flat of scene[key] ?? []) {
        for (const ring of clipArea(rings(flat), rectangles)) merged[key].push(coordinates(ring));
      }
    }
    if (!scene.land?.length) {
      for (const [w, s, e, n] of rectangles) merged.land.push([w, s, e, s, e, n, w, n].map(rounded));
    }
  });
  for (const [key, rows] of [["roads", roads], ["decks", decks]]) {
    meetRoads(rows, owner);
    merged[key] = rows.map(({ width, line }) => [width, ...coordinates(line)]);
  }
  if (joined.length) {
    merged.joinedFrom = appearance;
    merged.buildings.push(...joined);
  }
  return merged;
}
