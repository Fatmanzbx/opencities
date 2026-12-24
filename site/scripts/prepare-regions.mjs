import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { survey, frameFor, regionMembers } from "./regions.mjs";
import { mergeGeometry } from "./region-geometry.mjs";
import { regionHills, regionPhotos, regionTrees } from "./region-scenery.mjs";
import { prepareScenery } from "./scenery.mjs";
import { PHOTO_BANDS } from "../../packages/opencities/src/engine/scenery-format.mjs";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const optional = (file, fallback) => existsSync(file) ? read(file) : fallback;

/** Regional maps are only opened for exploration. Each source stays a normal city in the catalog. */
export async function prepareRegions(root, to, list, { applyEdits, squares }) {
  const dir = join(root, "regions");
  const regions = readdirSync(dir).filter(f => f.endsWith(".json")).map(f => ({ ...read(join(dir, f)), id: f.slice(0,-5) }));
  regionMembers(regions);
  for (const { id, cities, connectors = [], tunnels = [], bounds = {} } of regions) {
    const members = cities.map(city => {
      const listed = list.find(p => p.id === city);
      if (!listed) throw new Error("Unknown regional city " + city);
      return listed;
    });
    const key = "regions/" + id, target = join(to, key);
    mkdirSync(target, { recursive: true });
    const save = (file, data) => writeFileSync(join(target, file + ".json"), JSON.stringify(data));
    const facts = {}, shops = new Map(), credits = new Map();
    const sources = [...connectors, ...cities.map(city => ({folder:"places/" + city}))].map(input => {
      const folder = join(root, input.folder), place = read(join(folder, "place.json"));
      const edits = optional(join(to, place.id, "edits.json"), { buildings:{}, businesses:[] });
      const scene = applyEdits(read(join(folder, "scene.json")), edits, place.center);
      const street = optional(join(folder, "street.json"), {});
      for (const shop of street.shops ?? []) shops.set(shop.id, shop);
      for (const source of place.sources) credits.set(source.name, source);
      Object.assign(facts, optional(join(folder, "facts.json"), {}));
      for (const [id, item] of Object.entries(edits.buildings)) facts[id] = { ...facts[id], name: item.name };
      return { folder, place, scene, bounds: survey(place, input.bounds ?? bounds[place.id]), zone:street.timeZone };
    });
    const frame = frameFor(sources), { center, reach, low } = frame;
    const local = ([lat,lon]) => [(lon-center[1])*111320*Math.cos(center[0]*Math.PI/180), (center[0]-lat)*111320];
    const scene = mergeGeometry(sources, frame);
    scene.hills = regionHills(sources, frame);
    scene.coverage = sources.map(({bounds:[w,s,e,n]}) => [...local([n,w]), ...local([s,e])]);
    if (tunnels.length) scene.hills.tunnels = tunnels.map(({from,to,width,levels}) => ({
      from:[...local(from),from[2]-low], to:[...local(to),to[2]-low], width, levels
    }));
    const first = sources[connectors.length], photos = await regionPhotos(sources, frame, target);
    const scenery = await prepareScenery(target, regionTrees(sources, frame), photos && PHOTO_BANDS.map(b => join(target,b+".webp")));
    const place = { id: first.place.id.split("/")[0] + "/region-" + id, name: members.map(p => p.name).join(" / "), kind: "city", country:first.place.country, region:null,
      style:first.place.style, center, reach, view:first.place.view, photos, maintainers:[], sources:[...credits.values()] };
    const edits = { buildings:{}, businesses:[] };
    save("edits", edits);
    save("facts", facts);
    save("street", { timeZone:first.zone, shops:[...shops.values()] });
    save("place", { ...place, squares:{ ...squares(target, place, scene, facts, edits, true), scenery } });
    for (const member of members) {
      member.roam = key;
      member.reach = sources.find(s => s.place.id === member.id).place.reach;
    }
    console.log(key, cities.join(" + "), reach, "m reach");
  }
}
