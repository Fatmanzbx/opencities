import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { simplify } from "../../packages/opencities/src/builder/geo.mjs";
import { flatten } from "../../packages/opencities/src/engine/data.ts";
import { groundOf } from "../../packages/opencities/src/engine/hills.ts";
import { makeRoute } from "./journey.mjs";

const files = ["../../places/us/san-francisco/", "./bridge/", "../../places/us/oakland/"];
const PORTALS = [[37.8089273, -122.3663349], [37.8101361, -122.3650432]];
const BRIDGE_ENDS = [[37.7855817, -122.3915799], [37.8218389, -122.327611]];
const FIRST_STREET_SLIP = [37.7866418, -122.3936646];
const GRAND_SURFACE = [[37.8231008, -122.3018371], [37.8218295, -122.2985804]];
const HANDOFFS = [1400, 11600];
const OVERLAP = 240;
const STEP = 4;
const SURFACE_LIFT = 0.13;
const GRADE_LIMIT = 0.15;
const read = async (folder, file) => JSON.parse(await readFile(new URL(folder + file, import.meta.url), "utf8"));

function survey(place, scene) {
  // The Oakland DEM and decks are stored relative to its minimum elevation.
  // Convert every input to the same elevation reference before blending.
  const datum = scene.hills?.low ?? 0;
  const ground = groundOf(scene.hills), flat = flatten(place.center);
  const local = at => { const [x, y] = flat(at); return [x / 2, -y / 2]; };
  const decks = [];
  for (const [i, [width, ...line]] of (scene.decks ?? []).entries()) {
    if (width < 6) continue;
    const exact = place.id === "connector/bay-bridge" && ["#64717f", "#d8dddc"].includes(scene.deckColors[i]);
    for (let j = 0; j + 5 < line.length; j += 3) {
      const x = line[j] / 2, z = -line[j + 1] / 2;
      const dx = line[j + 3] / 2 - x, dz = -line[j + 4] / 2 - z;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) continue;
      decks.push({ x, z, dx, dz, length, up: line[j + 2] / 2 + datum, dy: (line[j + 5] - line[j + 2]) / 2, exact });
    }
  }
  return { center: place.center, datum, local, ground, decks };
}

function nearestDeck(decks, x, z, east, south, exactOnly) {
  let best, cost = Infinity;
  for (const span of decks) {
    if (exactOnly && !span.exact) continue;
    const vx = x - span.x, vz = z - span.z;
    if (Math.abs(vx) > Math.abs(span.dx) + 3 || Math.abs(vz) > Math.abs(span.dz) + 3) continue;
    const parallel = Math.abs((span.dx * east + span.dz * south) / span.length);
    if (parallel < 0.72) continue;
    const u = Math.max(0, Math.min(1, (vx * span.dx + vz * span.dz) / span.length ** 2));
    const away = Math.hypot(vx - u * span.dx, vz - u * span.dz);
    const limit = span.exact ? 0.72 : 0.78;
    if (away > limit) continue;
    const height = span.up + span.dy * u;
    const score = away + (1 - parallel) * 0.6;
    // The West Span is double-decked. The centerlines are nearly coincident.
    if (score < cost - 0.07 || Math.abs(score - cost) <= 0.07 && height < best) {
      cost = score;
      best = height;
    }
  }
  return best;
}

function surface(area, at, before, after, mode) {
  const [x, z] = area.local(at), [a, b] = area.local(before), [c, d] = area.local(after);
  const length = Math.hypot(c - a, d - b) || 1, east = (c - a) / length, south = (d - b) / length;
  const deck = mode === "ground" ? undefined : nearestDeck(area.decks, x, z, east, south, mode === "bridge");
  if (mode === "bridge") return deck;
  const ground = Math.max(...[-4.4, 0, 4.4].map(offset => area.ground(x - south * offset, z + east * offset))) + area.datum;
  return Math.max(ground, deck ?? -Infinity);
}

function blend(a, b, meters, seam) {
  const t = Math.max(0, Math.min(1, (meters - seam + OVERLAP) / (2 * OVERLAP)));
  // Stay above either surface through the crossfade. Away from it, only the
  // active scene matters, so the asphalt settles onto the local street.
  const delta = Math.max(0, 1 - Math.abs(2 * t - 1));
  const smooth = t * t * (3 - 2 * t);
  const joined = a + (b - a) * smooth;
  return joined + (Math.max(a, b) - joined) * delta;
}

export async function writeProfile(output) {
  const points = await read("./", "route.json"), route = makeRoute(points);
  const [sf, bay, oakland] = await Promise.all(files.map(async folder => survey(await read(folder, "place.json"), await read(folder, "scene.json"))));
  const tunnel = PORTALS.map(route.closest), rails = BRIDGE_ENDS.map(route.closest), slip = route.closest(FIRST_STREET_SLIP);
  const [grandEntry, grandExit] = GRAND_SURFACE.map(route.closest);
  const surfaceAt = (meters) => {
    const at = route.at(meters), before = route.at(meters - 3), after = route.at(meters + 3);
    // The First Street slip lane and the surface approach to West Grand
    // sit alongside elevated roads with nearly coincident centerlines.
    const lowApproach = meters >= slip && meters < rails[0] || meters > grandEntry && meters < grandExit;
    const mode = lowApproach ? "ground" : undefined;
    const from = area => surface(area, at, before, after, mode);
    // Here the specific eastbound deck wins even under the island. Nearby
    // generic bridge decks and ground samples must not lift this road.
    if (meters >= rails[0] && meters <= rails[1]) {
      const deck = surface(bay, at, before, after, "bridge");
      if (deck !== undefined) return deck;
    }
    if (meters < HANDOFFS[0] - OVERLAP) return from(sf);
    if (meters < HANDOFFS[0] + OVERLAP) return blend(from(sf), from(bay), meters, HANDOFFS[0]);
    if (meters < HANDOFFS[1] - OVERLAP) return from(bay);
    if (meters < HANDOFFS[1] + OVERLAP) return blend(from(bay), from(oakland), meters, HANDOFFS[1]);
    return from(oakland);
  };
  const marks = Array.from({ length: Math.ceil(route.total / STEP) }, (_, i) => i * STEP);
  marks.push(route.total);
  const samples = marks.map(meters => [meters, surfaceAt(meters) + SURFACE_LIFT]);
  // A missing short approach segment must not make the grade step down and up.
  for (let i = 1; i < samples.length; i++) {
    const [at, up] = samples[i], [prev, height] = samples[i - 1];
    samples[i][1] = Math.max(up, height - GRADE_LIMIT * (at - prev));
  }
  for (let i = samples.length - 2; i >= 0; i--) {
    const [at, up] = samples[i], [next, height] = samples[i + 1];
    samples[i][1] = Math.max(up, height - GRADE_LIMIT * (next - at));
  }
  const round = number => Math.round(number * 100) / 100;
  const areas = [
    { center: sf.center, datum: sf.datum, from: 0, to: HANDOFFS[0] + OVERLAP },
    { center: bay.center, datum: bay.datum, from: HANDOFFS[0] - OVERLAP, to: HANDOFFS[1] + OVERLAP },
    { center: oakland.center, datum: oakland.datum, from: HANDOFFS[1] - OVERLAP, to: route.total },
  ];
  const profile = { samples: simplify(samples, 0.03).map(pair => pair.map(round)), tunnel: tunnel.map(round), rails: rails.map(round), areas };
  await writeFile(join(output, "profile.json"), JSON.stringify(profile));
}
