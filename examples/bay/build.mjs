import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { readExtract } from "../../packages/opencities/src/builder/extract.mjs";
import { METERS, insideOf, project } from "../../packages/opencities/src/builder/geo.mjs";
import { believable, stepsOf } from "../../packages/opencities/src/builder/ground.mjs";
import { getBytes } from "../../packages/opencities/src/builder/net.mjs";
import { buildScene, halfOf, readMap } from "../../packages/opencities/src/builder/scene.mjs";
import { landFrom } from "../../packages/opencities/src/builder/shapes.mjs";
import { addBridge, bridgeWays, modeledSupports } from "./bridge-shapes.mjs";
import { box, byId, routeFrom } from "./route.mjs";

const outputs = new URL("bridge/", import.meta.url);
const read = path => JSON.parse(readFileSync(path, "utf8"));
const save = (name, content) => writeFileSync(new URL(name, outputs), content);
const saveJSON = (name, content) => save(name, JSON.stringify(content) + "\n");
const [berkeley, sanFrancisco, option] = process.argv.slice(2);
if (!berkeley || !sanFrancisco || option !== undefined && option !== "--refresh-elevation") {
  throw new Error("Usage: node examples/bay/build.mjs Berkeley.osm.pbf SanFrancisco.osm.pbf [--refresh-elevation]");
}
const extracts = [berkeley, sanFrancisco], place = read(new URL("place.json", outputs));
const { center, reach } = place, half = halfOf(reach), { to } = project(center);

async function elevation(coast) {
  const sceneFile = new URL("scene.json", outputs);
  if (option !== "--refresh-elevation" && existsSync(sceneFile)) {
    const { hills } = read(sceneFile);
    if (hills?.half === half) return hills;
  }
  // Use the 3DEP DEM directly. The usual percentile relief cutoff treats this
  // bay-heavy extent as flat and discards the hills on Yerba Buena.
  const across = Math.round(2 * half / 24) + 1, edge = half + half / (across - 1);
  const [lat, lon] = center, horizontal = METERS * Math.cos(lat * Math.PI / 180);
  const bbox = [lon - edge / horizontal, lat - edge / METERS, lon + edge / horizontal, lat + edge / METERS];
  const args = new URLSearchParams({ bbox: bbox.join(","), bboxSR: "4326", imageSR: "4326", size: `${across},${across}`, adjustAspectRatio: "false", format: "tiff", pixelType: "F32", interpolation: "RSP_BilinearInterpolation", f: "image" });
  const url = `https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?${args}`;
  const pixels = await getBytes(url, { timeout: 90_000 });
  const { data, info } = await sharp(pixels).toColourspace("b-w").raw({ depth: "float" }).toBuffer({ resolveWithObject: true });
  if (info.width !== across || info.height !== across || info.channels !== 1) throw new Error("Unexpected elevation grid size.");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength), cell = 2 * half / (across - 1);
  const onLand = coast.map(ring => insideOf(ring));
  const up = Array.from({ length: across ** 2 }, (_, i) => {
    const x = (i % across * cell - half) * 2, y = (half - Math.floor(i / across) * cell) * 2;
    return onLand.some(area => area([x, y])) ? view.getFloat32(i * 4, true) : 0;
  });
  if (!believable(up, across ** 2)) throw new Error("The elevation grid has gaps on land.");
  return { half, across, low: 0, steps: stepsOf(up, 0) };
}

const maps = await Promise.all(extracts.map(extract => readMap(center, reach, "city", { extract })));
const nativeShape = row => row.type !== "way" || !modeledSupports.has(row.id);
const map = {
  buildings: byId(maps.map(map => map.buildings)).filter(nativeShape),
  parts: byId(maps.map(map => map.parts)).filter(nativeShape),
  ground: byId(maps.map(map => map.ground)),
  beyond: false,
};
const coast = landFrom(map.ground.filter(row => row.tags.natural === "coastline").map(row => row.geometry.filter(Boolean).map(to)), half * 2);
if (!coast?.length) throw new Error("The extracts did not close the Bay shoreline.");
const hills = await elevation(coast);
const features = byId(extracts.map(file => readExtract(file, [['way["bridge:support"]', 'way["highway"="motorway"]["ref"="I 80"]']], box)[0]));
const featuresById = new Map(features.map(row => [row.id, row]));
const route = routeFrom(extracts);
map.ground = map.ground.filter(row => !bridgeWays.has(row.id));
const { scene, facts, trees, counts } = buildScene({ center, reach, kind: "city", map, hills, most: 12_000 });
addBridge(scene, center, featuresById);

saveJSON("scene.json", scene);
save("facts.json", "{\n" + Object.entries(facts).map(([key, value]) => JSON.stringify(key) + ":" + JSON.stringify(value)).join(",\n") + "\n}\n");
save("trees.bin", trees);
saveJSON("street.json", { timeZone: "America/Los_Angeles", shops: [] });
writeFileSync(new URL("route.json", import.meta.url), "[\n" + route.map(point => "  " + JSON.stringify(point)).join(",\n") + "\n]\n");
console.log(JSON.stringify({ ...counts, deckAndCableRows: scene.decks.length, beams: scene.beams.length, routePoints: route.length }, null, 2));
