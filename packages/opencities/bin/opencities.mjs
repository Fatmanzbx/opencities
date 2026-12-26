#!/usr/bin/env node
// opencities new "Portland, Maine"       build a place
// opencities measure [folder]             measure its heights with a public laser scan
// opencities roads [folder]               read its roads again, with overpasses at their right heights
// opencities street [folder]             read its shops and introductions again, for street level
// opencities landmark [folder] model.glb   put your own 3D model on the map, with full detail up close
// opencities border [folder]             read the city's real border again
// opencities elevation [folder]          work out how high above the sea its zero is
// opencities check [folder]               check places before you open a pull request
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const HELP = `OpenCities: build our cities in 3D, together.

  opencities new "Portland, Maine"       Build a city, town or national park from open map data
      --at "Yosemite Village"             Center the map on a spot, or on "lat, lon"
      --name London                       Call it this, if the map's name isn't the usual one
      --reach 3000                        Meters from the center to the edge (1000 to 15000)
      --extract city.osm.pbf              Read a downloaded map file instead of asking the free service
      --most 40000                        Draw up to this many buildings, for a dense city (at most 44200)
      --photo-year 2021                   Use an older aerial photo (France only)
      --approved "issue link"             Skip the size rule once a maintainer has agreed
  opencities measure places/us/portland  Measure its heights, ground and trees with a public laser scan (US and Turku)
      --extract city.osm.pbf              Read its roads from a downloaded map file instead of asking the free service
  opencities roads places/us/portland    Read its roads again, with overpasses and interchanges at their right heights
      --extract city.osm.pbf              Read a downloaded map file instead of asking the free service
  opencities street places/us/portland   Read its shops and introductions again, for street level ("new" already does this)
      --extract city.osm.pbf              Read a downloaded map file instead of asking the free service
  opencities about places/us/portland    Read what the building panel says: address, hours, record, website ("new" already does this)
      --extract city.osm.pbf              Read a downloaded map file instead of asking the free service
  opencities areas places/jp/tokyo        Find the neighborhood of each named building, where streets have no names ("new" already does this)
  opencities sights places/us/yosemite   Read what each named peak and waterfall in a park says when tapped ("new" already does this)
  opencities languages places/us/portland  Add names in the languages it doesn't have yet, and change nothing else
  opencities border places/us/portland   Read its real border, where roaming changes to the next city ("new" already does this)
  opencities elevation places/us/chicago Work out how high above the sea the map's zero is, for a map whose heights don't say ("new" already does this)
  opencities landmark places/us/portland model.glb
                                         Put your own 3D model on the map. Its full detail loads only up close
      --building w123456                  The map id of the building it replaces
      --name "Example Tower"  --by your-github-username
      --source "https://..."  --license MIT
      --at "lat, lon"                     Where the model's own origin goes (the building's middle if left out)
      --turn 30  --scale 1                Turn it clockwise in degrees, or resize it
      --replaces w1,w2  --partly          Other blocks it stands in for, or that it covers only one wing
      --credit "Project name"  --notes "What was estimated"
  opencities check [places/us/portland]   Check one place, or all of them
`;
const { values, positionals: [command, target, file] } = parseArgs({ allowPositionals: true, options: { at: { type: "string" }, reach: { type: "string" }, extract: { type: "string" }, approved: { type: "string" }, near: { type: "string" }, mid: { type: "string" }, most: { type: "string" }, "photo-year": { type: "string" }, name: { type: "string" }, ...Object.fromEntries(["building", "by", "source", "license", "turn", "scale", "replaces", "credit", "notes"].map((k) => [k, { type: "string" }])), partly: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
const say = (...m) => console.log(...m);

async function create(query) {
  const { fameOf, FURTHEST, lookUp, namesOf, qualifies, reachOf, slug, spot } = await import("../src/builder/places.mjs");
  const { buildScene, collegesIn, halfOf, includeCompleted, leaveOut, mostFor, parksIn, readMap } = await import("../src/builder/scene.mjs");
  const { beyondFor, endsAtBorder, hillsFor, photoKey, photosAt, photosFor, stepFor } = await import("../src/builder/ground.mjs");
  const { elevationOf } = await import("../src/builder/elevation.mjs");
  const { tallSpots, wideWater } = await import("../src/builder/bare.mjs");
  const { insideOf } = await import("../src/builder/geo.mjs");
  const { canopyFor } = await import("../src/builder/canopy.mjs");
  const { LOCAL, TREELINE } = await import("../src/builder/sections.mjs");
  const { addRecords, cityGround, cityTrees, groundCredit, groundStep, hasMountains, isFlat, keepsHills, needsBare, wholeGround } = await import("../src/builder/records.mjs");
  const place = await lookUp(query);
  if (!place) throw new Error(`Nothing called "${query}" was found. Try adding the state or country.`);
  if (values.name) place.name = values.name;
  const id = `${place.code}/${slug(place.name)}`, folder = join("places", id);
  const old = existsSync(join(folder, "place.json")) ? JSON.parse(readFileSync(join(folder, "place.json"), "utf8")) : null;
  // Only places made by this command have a "built" date. The first four hold laser scan detail it can't make again.
  if (old && !old.built) throw new Error(`${place.name} was made with laser scans, and rebuilding it here would replace them with estimates. Improve its buildings instead, as described in AGENTS.md.`);
  const center = (values.at ? await spot(values.at) : place.center).map((n) => Math.round(n * 1e5) / 1e5);
  const reach = Math.min(FURTHEST, Math.max(1000, Number(values.reach) || reachOf(place)));
  const most = Math.min(mostFor(FURTHEST), Number(values.most) || old?.most || mostFor(reach));
  // On a wide map, the sharper photos can show the sights instead of whatever lies in the middle.
  const spots = { ...old?.photoSpots };
  for (const k of ["near", "mid"]) if (values[k]) spots[k] = await spot(values[k]);
  const looked = Object.keys(spots).length ? [...Object.values(spots), ...[old?.view?.at, old?.walk?.at].filter(Boolean)] : [];
  let rule = qualifies(place);
  // A small town may still be a college town, which only the map can say.
  const maybe = place.kind === "city" && !rule.ok;
  if (!rule.ok && !maybe && !values.approved) throw new Error(rule.why);
  say(`${place.name}, ${place.country}. Reading the map, which can take a few minutes for a big city...`);
  const near = halfOf(reach), dLat = near / 111320, dLon = dLat / Math.cos((center[0] * Math.PI) / 180);
  const box = [center[0] - dLat, center[1] - dLon, center[0] + dLat, center[1] + dLon], own = await cityTrees(center, box).catch((e) => (say(`The city's list of trees couldn't be read: ${e.message}`), null));
  const map = await readMap(center, reach, place.kind, { trees: !own || Boolean(values.extract), extract: values.extract, lush: LOCAL[place.code]?.lush, leafy: LOCAL[place.code]?.leafy });
  // Buildings checked again after the map's construction tags were last updated.
  if (old?.completed?.length) includeCompleted(map, old.completed.map((c) => c.id));
  // Towers the map draws before they are finished, listed by hand in place.json.
  if (old?.unfinished) leaveOut(map, old.unfinished.map((u) => u.id));
  if (maybe) rule = qualifies({ ...place, colleges: collegesIn(map.ground) });
  if (!rule.ok && !values.approved) throw new Error(rule.why);
  say(rule.ok ? rule.why : `Approved in ${values.approved}.`);

  mkdirSync(folder, { recursive: true });
  const records = await addRecords(map.buildings, center, box, place.code, say, map.parts);
  map.parts.push(...(records?.sections ?? []));
  if (records?.added) say(`Added ${records.added} heights from official records.`);
  if (records?.differ?.length) say(`${records.differ.length} heights on the map are far from the official ones, so check these by hand: ${records.differ.slice(0, 25).join(", ")}`);
  const contributed = (kind) => { const from = join(folder, kind); return existsSync(from) ? readdirSync(from).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(from, f), "utf8"))) : []; };
  if (looked.length) looked.push(...contributed("buildings").flatMap((b) => (b.sections?.length ? [b.sections[0].outline[0]] : [])));
  const bridges = contributed("bridges"), models = contributed("models");
  const park = place.kind === "park", mountains = park || hasMountains(center), aerial = photosAt(place.code, center);
  const known = await cityGround(center, box, say, map.ground.filter((e) => e.tags?.highway)).catch((e) => (say(`The country's own ground heights couldn't be read, so coarser ones are used: ${e.message}`), null)), surveyor = known && groundCredit(center);
  // Summits whose height the map knows, for ground heights that blur them.
  const peaks = park ? map.ground.filter((e) => e.type === "node" && e.tags?.natural === "peak" && Number(e.tags.ele) > 0).map((e) => ({ lat: e.lat, lon: e.lon, height: Number(e.tags.ele) })) : [];
  const { hills, relief, survey, flat } = await hillsFor(center, halfOf(reach), stepFor(halfOf(reach), groundStep(center) ?? (mountains ? 20 : 32)), { keep: keepsHills(center), forceFlat: isFlat(center), survey: park && place.code === "us", say, known, peaks, tall: needsBare(center) ? tallSpots([...map.buildings, ...map.parts], needsBare(center) === true ? undefined : needsBare(center)) : null, lakes: needsBare(center) ? wideWater(map.ground, center) : [] });
  // Mountains don't stop at the map's edge, so the country around a park, or a city like Rio de Janeiro, is drawn too.
  const beyond = hills && (hasMountains(center) || (park && relief > 250)) ? await beyondFor(center, hills).catch((e) => (say(`The country beyond the map couldn't be read: ${e.message}`), null)) : null;
  // No photo reaches past the city that took it.
  if (beyond && endsAtBorder(aerial)) beyond.bare = true;
  const photo = { country: place.code, year: values["photo-year"] ?? old?.photoYear, at: spots };
  const canopy = aerial?.leaves ? await canopyFor(center, halfOf(reach), parksIn(map, center), photo).catch((e) => (say(`Treetops couldn't be read from the aerial photo: ${e.message}`), null)) : null;
  // Without the counts, every peak and fall that Wikidata has is taken as equally known.
  const sights = park ? map.ground.filter((e) => e.type === "node" && (e.tags?.natural === "peak" || e.tags?.waterway === "waterfall") && e.tags.wikidata).map((e) => e.tags.wikidata) : [];
  const fame = await fameOf(sights).catch((e) => (say(`How well known each peak is couldn't be read, so they all count the same: ${e.message}`), Object.fromEntries(sights.map((q) => [q, 2]))));
  const { scene, half, facts, trees, counts } = buildScene({ center, reach, kind: place.kind, map, hills, bridges, models, planted: own?.list, canopy, beyond, fame, most, looked, treeline: TREELINE[id], leafy: LOCAL[place.code]?.leafy, home: LOCAL[place.code]?.home, towers: LOCAL[place.code]?.towers, more: records?.houses });
  if (hills) {
    // Hills are drawn only where there is land.
    if (!scene.land.length) { const h = half * 2; scene.inland = true; scene.land = [[-h, -h, h, -h, h, h, -h, h]]; }
  }
  // Photos from last time still fit when the map covers the same ground. Delete far.webp to get new ones.
  const same = old?.photos && old.reach === reach && String(old.center) === String(center) && old.photoYear === photo.year && JSON.stringify(old.photoSpots ?? {}) === JSON.stringify(spots) && ["near", "mid", "far", ...(beyond && !endsAtBorder(aerial) ? ["beyond"] : [])].every((n) => existsSync(join(folder, `${n}.webp`)));
  const within = (rings) => { const all = (rings ?? []).map((r) => { const ring = Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]), xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), insideOf(ring)]; }); return (q) => all.some(([a, b, c, d, on]) => q[0] >= a && q[1] >= b && q[0] <= c && q[1] <= d && on(q)); }, onLand = within(scene.land), wooded = within(scene.green);
  let photos = same ? old.photos : null;
  if (!same && aerial) photos = await photosFor(center, reach, folder, { ...photo, country: photoKey(place.code, center), beyond, onLand, wooded }).catch((e) => (say(`No aerial photo: ${e.message}`), null));
  const names = old?.names ?? (await namesOf(place.osm).catch(() => null));
  const today = new Date().toISOString().slice(0, 10);
  const about = {
    id, name: place.name, region: old?.region ?? place.region, country: place.country, ...(names && { names }), kind: place.kind, center, reach, ...(flat && { elevation: elevationOf(flat.up, flat, scene) }), ...(old?.completed && { completed: old.completed }),
    population: place.population, populationSource: place.populationSource, qualifies: rule.ok ? rule.why : `Approved in ${values.approved}`,
    osm: place.osm, wikidata: place.wikidata, style: old?.style ?? (place.kind === "park" ? "park" : "city"), maintainers: old?.maintainers ?? [], photos, ...(photos && photo.year && { photoYear: photo.year }), ...(looked.length && { photoSpots: spots }), ...(most !== mostFor(reach) && { most }), counts, relief: Math.round(relief), built: today, added: old ? old.added : today, ...(old?.view && { view: old.view }), ...(old?.walk && { walk: old.walk }), ...(old?.landmarks && { landmarks: old.landmarks }), ...(old?.named && { named: old.named }), ...(old?.unfinished && { unfinished: old.unfinished }),
    sources: [
      { name: "OpenStreetMap contributors", license: "ODbL-1.0", url: "https://www.openstreetmap.org/copyright", used: "Buildings, streets, water, parks" },
      { name: "Terrain Tiles (Mapzen, hosted by AWS)", license: "Various open licenses", url: "https://github.com/tilezen/joerd/blob/master/docs/attribution.md", used: survey || (surveyor && wholeGround(center)) ? "The mountains beyond the map" : surveyor ? "Ground heights along the water" : "Ground heights" },
      ...(survey ? [{ name: "US Geological Survey 3DEP", license: "Public domain", url: "https://www.usgs.gov/3d-elevation-program", used: "Ground heights" }] : []),
      ...(surveyor ? [surveyor] : []),
      ...(records ? [records.source] : []),
      ...(own ? [own.source] : []),
      // Projects that contributed models came from stay credited.
      ...(old?.sources ?? []).filter((s) => s.url !== records?.source.url && models.some((m) => m.source.startsWith(s.url))),
      ...(photos ? [{ ...aerial.source, used: canopy ? "Aerial photos, and where trees stand in parks" : "Aerial photos" }] : []),
    ],
  };
  const save = (name, data) => writeFileSync(join(folder, name), data);
  save("place.json", JSON.stringify(about, null, 2) + "\n");
  save("scene.json", JSON.stringify(scene));
  // A landmark that isn't a building, such as a bridge, isn't in the new map, so its facts are kept.
  const before = old?.landmarks && existsSync(join(folder, "facts.json")) ? JSON.parse(readFileSync(join(folder, "facts.json"), "utf8")) : {};
  for (const l of old?.landmarks ?? []) if (l.shape && before[l.id]) facts[l.id] = before[l.id];
  // So is the name of one that the map leaves nameless, because its page needs it.
  for (const l of old?.landmarks ?? []) if (facts[l.id] && !facts[l.id].name && before[l.id]?.name) facts[l.id] = { ...facts[l.id], name: before[l.id].name, ...(before[l.id].wikidata && { wikidata: before[l.id].wikidata }) };
  save("facts.json", `{\n${Object.entries(facts).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  save("trees.bin", trees);
  say(`Built ${folder}: ${counts.drawn} buildings (${counts.recorded} with a recorded height, ${counts.floors} from their floors, ${counts.guessed} estimated)${counts.blocks ? `, ${counts.joined} small houses joined into ${counts.blocks} blocks` : ""}, ${counts.trees} trees, ${Math.round(relief)} m from low to high ground.`);
  await addBorder(folder).catch((e) => say(`Its border couldn't be read (${e.message}). To try again: npm run border -- ${folder}`));
  await (await import("../src/builder/street.mjs")).addStreet(folder, say, { extract: values.extract });
  await (await import("../src/builder/about.mjs")).addAbout(folder, say, { extract: values.extract }).catch((e) => say(`The building panel still works, with less to say (${e.message}). To try again: npm run about -- ${folder}`));
  if (place.kind === "park") await (await import("../src/builder/sights.mjs")).addSights(folder, say).catch((e) => say(`Peaks and waterfalls have no page yet (${e.message}). To try again: npm run sights -- ${folder}`));
  if (!old?.landmarks) say(`Next, list its top five landmarks for the tour, as "landmarks" in ${folder}/place.json. AGENTS.md says how, under "List its five landmarks".`);
  say("See it with: npm run dev");
}

/** Keeps a city's real border beside its map. Parks have none, because nobody lives on their other side. */
async function addBorder(folder) {
  const place = JSON.parse(readFileSync(join(folder, "place.json"), "utf8"));
  if (place.kind !== "city") return;
  if (!place.osm) throw new Error(`${folder}/place.json needs "osm", such as "relation/170683"`);
  const border = await (await import("../src/builder/places.mjs")).borderOf(place.osm, place);
  if (!border) return say(`OpenStreetMap has no border for ${place.name}, so roaming changes cities halfway into the overlap.`);
  writeFileSync(join(folder, "border.json"), JSON.stringify(border) + "\n");
  say(`${place.name}: a border of ${border.rings.reduce((n, r) => n + r.length, 0)} points.`);
}

async function refresh(folder) {
  const { refreshRoads, roadsIn } = await import("../src/builder/refresh.mjs");
  return refreshRoads(folder, say, values.extract && roadsIn(values.extract));
}

try {
  if (values.help || !command) say(HELP);
  else if (command === "new" && target) await create(target);
  else if (command === "measure" && target) {
    const { counts, newer, save } = await (await import("../src/builder/measure.mjs")).measure(target, say);
    save();
    // Bridges now have measured heights, so the roads that join and cross them are worked out again.
    await refresh(target.replace(/\/$/, "")).catch((e) => say(`Roads kept their shape: ${e.message}`));
    say(`Measured ${counts.city + counts.scan + counts.sections} buildings (${counts.city} from city records and the scan, ${counts.scan} from the scan alone, ${counts.sections} that the map already drew in sections). ${counts.kept} kept their old height, and ${counts.split} are newly split into sections.`);
    if (newer.length) say(`Probably built since the scan, so check these by hand: ${newer.map(([id, was, now]) => `${id} (map ${Math.round(was)} m, scan ${Math.round(now)} m)`).join(", ")}`);
  } else if (command === "roads" && target) await refresh(target.replace(/\/$/, ""));
  else if (command === "border" && target) await addBorder(target.replace(/\/$/, ""));
  else if (command === "elevation" && target) await (await import("../src/builder/elevation.mjs")).addElevation(target.replace(/\/$/, ""), say);
  else if (command === "street" && target) await (await import("../src/builder/street.mjs")).addStreet(target.replace(/\/$/, ""), say, { extract: values.extract });
  else if (command === "about" && target) await (await import("../src/builder/about.mjs")).addAbout(target.replace(/\/$/, ""), say, { extract: values.extract });
  else if (command === "sights" && target) await (await import("../src/builder/sights.mjs")).addSights(target.replace(/\/$/, ""), say);
  else if (command === "areas" && target) await (await import("../src/builder/about.mjs")).addAreas(target.replace(/\/$/, ""), say);
  else if (command === "languages" && target) {
    const folder = target.replace(/\/$/, "");
    await (await import("../src/builder/about.mjs")).addLanguages(folder, say);
    await (await import("../src/builder/tour.mjs")).nameLandmarks(folder, say);
    if (existsSync(join(folder, "sights.json"))) await (await import("../src/builder/sights.mjs")).addSights(folder, say);
  }
  else if (command === "landmark" && target && file) {
    const at = values.at?.split(",").map(Number), number = (k, usual) => { const n = values[k] === undefined ? usual : Number(values[k]); if (!Number.isFinite(n)) throw new Error(`--${k} must be a number.`); return n; };
    if (at && !(at.length === 2 && at.every(Number.isFinite))) throw new Error("--at must be \"lat, lon\".");
    await (await import("../src/builder/landmark.mjs")).addLandmark(target.replace(/\/$/, ""), file, { ...values, at, turn: number("turn", 0), scale: number("scale", 1), replaces: values.replaces?.split(",").map((s) => s.trim()) }, say);
  } else if (command === "check") process.exitCode = (await (await import("../src/check.mjs")).check(target)) ? 0 : 1;
  else { say(HELP); process.exitCode = 1; }
} catch (e) {
  console.error(`\n${e.message}`);
  process.exitCode = 1;
}
