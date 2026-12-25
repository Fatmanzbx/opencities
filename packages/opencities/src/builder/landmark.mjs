// Puts someone's own 3D model on the map: a light shape in the scene, and a detailed one that waits until someone comes close.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkModel, lowestOf, outlinesOf } from "../check.mjs";
import { groundFrom } from "./bridges.mjs";
import { lightShape, packNear } from "./detail.mjs";
import { inside, project } from "./geo.mjs";
import { readGlb } from "./glb.mjs";
import { placeModel, replacedBy } from "./models.mjs";

/** Puts a model into a finished scene, in place of its plain blocks. Everything else stays as it is, so this works for every place. */
export function addToScene(scene, model, center) {
  const ids = replacedBy([model]), gone = [...(scene.gone ?? [])], old = new Set(gone), placed = placeModel(model, center, groundFrom(scene.hills));
  // Remember where the blocks were, so every other building keeps its look.
  let at = -1;
  for (const [id] of scene.buildings) { do at++; while (old.has(at)); if (ids.has(id)) gone.push(at); }
  // An open stadium is drawn as a plain bowl without a map id, so it is found by where the model stands.
  const [east, north] = [(model.at[1] - center[1]) * 222640 * Math.cos((center[0] * Math.PI) / 180), (model.at[0] - center[0]) * 222640], under = ([, ...r]) => inside([east, north], Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]));
  const models = [...(scene.models ?? [])], same = models.findIndex((m) => m.name === model.id || (m.id === model.building && !model.partly));
  if (same < 0) models.push(placed); else models[same] = placed;
  return { ...scene, buildings: scene.buildings.filter(([id]) => !ids.has(id)), ...(scene.parts && { parts: scene.parts.filter((p) => !ids.has(p[9])) }), ...(scene.stadiums && !model.partly && !model.road && { stadiums: scene.stadiums.filter((b) => !under(b)) }), ...(gone.length && { gone: gone.sort((a, b) => a - b) }), models };
}

/** Turns, scales and moves loose triangles. Turning is clockwise, in degrees. */
export function moved(s, { scale = 1, turn = 0, by = [0, 0, 0] }) {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), d = Math.sin(a), spin = (list, k, plus) => { const out = new Array(list.length); for (let i = 0; i < list.length; i += 3) { const [x, y, z] = [list[i], list[i + 1], list[i + 2]]; out[i] = (x * c - z * d) * k + plus[0]; out[i + 1] = y * k + plus[1]; out[i + 2] = (x * d + z * c) * k + plus[2]; } return out; };
  return { ...s, position: spin(s.position, scale, by), normal: spin(s.normal, 1, [0, 0, 0]) };
}
const boxOf = (p) => { const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]; p.forEach((v, i) => { low[i % 3] = Math.min(low[i % 3], v); high[i % 3] = Math.max(high[i % 3], v); }); return { low, high }; };

export async function addLandmark(folder, file, o, say = () => {}) {
  for (const k of ["building", "name", "by", "source", "license"]) if (!o[k]) throw new Error(`Add --${k}. See "Add a 3D model of a landmark" in AGENTS.md.`);
  const json = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = json("place.json"), scene = json("scene.json"), outlines = outlinesOf(scene), facts = existsSync(join(folder, "facts.json")) ? json("facts.json") : {};
  // The map draws some towers and monuments without calling them buildings. Those need a spot of their own.
  if (!outlines.has(o.building) && o.at) outlines.set(o.building, []);
  if (!outlines.has(o.building)) throw new Error(`${o.building} isn't on this map. Click the building on the site to find its id, or add --at "lat, lon" if the map doesn't count it as a building.`);
  if (existsSync(join(folder, "buildings", `${o.building}.json`)) && json(`buildings/${o.building}.json`).sections?.length) throw new Error(`Someone already shaped this building in buildings/${o.building}.json, and its sections would hide the model. Take out its sections first, and say so in the pull request.`);
  const id = o.id ?? o.name.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const { soup, ...pictures } = await readGlb(readFileSync(file)), turned = moved(soup, { scale: o.scale, turn: o.turn }), first = boxOf(turned.position), p = project(place.center);
  let at = o.at, by = [0, 0, 0];
  if (!at) {
    // Without a spot, the model's middle goes on the building's middle, and its lowest corner on the street.
    const corners = outlines.get(o.building).flat(), xs = corners.map((q) => q[0]), ys = corners.map((q) => q[1]), spot = p.from([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]);
    at = [spot.lat, spot.lon];
    by = [-(first.low[0] + first.high[0]) / 2, -first.low[1], -(first.low[2] + first.high[2]) / 2];
  }
  const s = moved(turned, { by }), box = boxOf(s.position), size = [0, 1, 2].map((j) => box.high[j] - box.low[j]);
  const { corners, faces } = await lightShape(s), model = { id, name: o.name, building: o.building, by: o.by, at: at.map((n) => Math.round(n * 1e6) / 1e6), source: o.source, license: o.license, near: true, ...(o.partly && { partly: true }), replaces: o.replaces ?? [], ...(o.road && { road: o.road }), notes: o.notes ?? "Shape from the author's own 3D model, simplified for this map.", corners, faces };
  const bad = checkModel(model, `${id}.json`, { center: place.center, reach: scene.reach, outlines, low: lowestOf(scene.hills) });
  if (bad.length) throw new Error(bad.join("\n"));
  const { full, small, faces: count } = await packNear(s, pictures);
  for (const f of ["models", "near"]) mkdirSync(join(folder, f), { recursive: true });
  writeFileSync(join(folder, "near", `${id}.bin`), full);
  writeFileSync(join(folder, "near", `${id}-small.bin`), small);
  saveModel(folder, model);
  writeFileSync(join(folder, "scene.json"), JSON.stringify(addToScene(scene, model, place.center)));
  // The map often names only one part of a landmark, or gives the height of its lowest roof.
  const known = (facts[o.building] = { ...facts[o.building], name: o.name }), height = known.height;
  if (height && Math.abs(height - box.high[1]) > box.high[1] * 0.1) delete known.height;
  writeFileSync(join(folder, "facts.json"), `{\n${Object.entries(facts).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  if (!place.sources.some((q) => o.source.startsWith(q.url))) { place.sources.push({ name: o.credit ?? o.by, license: o.license, url: o.source, used: `Shape of ${o.name}` }); writeFileSync(join(folder, "place.json"), `${JSON.stringify(place, null, 2)}\n`); }
  say(`${o.name} is on the map: ${Math.round(size[0])} by ${Math.round(size[2])} meters, and ${Math.round(box.high[1])} meters tall.`);
  if (height && Math.abs(height - box.high[1]) > height * 0.1) say(`The map says it is ${height} meters tall. Check which is right, and use --scale if the model isn't in meters.`);
  say(`The detailed version has ${count.toLocaleString("en")} triangles and downloads ${Math.round(full.length / 1024)} KB up close, or ${Math.round(small.length / 1024)} KB on a phone.`);
  return model;
}
export function saveModel(folder, { corners, faces, ...rest }) { writeFileSync(join(folder, "models", `${rest.id}.json`), `${JSON.stringify(rest, null, 2).slice(0, -2)},\n  "corners": ${JSON.stringify(corners)},\n  "faces": ${JSON.stringify(faces)}\n}\n`); }
