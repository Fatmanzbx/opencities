import { readRegions, sharedBuildings, prepareRegions } from "./prepare-regions.mjs";
// Copies the places into the site, gathers contributors' files, and bundles the viewer other sites can load.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import sharp from "sharp";
import { piecesOf } from "../../packages/opencities/src/builder/about.mjs";
import { STREAMED } from "../../packages/opencities/src/streamed.mjs";
import { PHOTO_BANDS } from "../../packages/opencities/src/engine/scenery-format.mjs";
import { prepareScenery } from "./scenery.mjs";

const site = join(dirname(fileURLToPath(import.meta.url)), ".."), root = join(site, ".."), from = join(root, "places");
const preview = process.argv.includes("--bay"), example = join(root, "examples/bay");
const output = preview ? join(root, ".cache/bay-preview") : join(site, "public"), to = join(output, "places");
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const bay = [
  ["us/san-francisco", join(from, "us/san-francisco")],
  ["connector/bay-bridge", join(example, "bridge")],
  ["us/oakland", join(from, "us/oakland")],
];
const dirs = (path) => readdirSync(path, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const source = preview ? bay : dirs(from).flatMap((country) => dirs(join(from, country)).map((name) => [`${country}/${name}`, join(from, country, name)]));
const route = preview ? json(join(example, "route.json")) : null, areas = [];
if (preview) for (const file of [join(example, "index.html"), join(example, "trip.mjs"), join(example, "drive.html"), join(example, "drive.mjs"), ...bay.map(([, folder]) => join(folder, "place.json"))]) {
  if (!existsSync(file)) throw new Error(`Missing Bay preview input: ${file}`);
}
rmSync(preview ? output : to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
// The viewer's own code divides a map into squares, so the site and the viewer always agree.
const { outputFiles: [engine] } = await build({ stdin: { contents: 'export { cut } from "./squares.ts"; export { applyEdits, howKnown } from "./data.ts"; export { STYLES } from "./styles.ts";', resolveDir: join(site, "../packages/opencities/src/engine"), loader: "ts" }, bundle: true, format: "esm", platform: "node", write: false });
const { cut, applyEdits, howKnown, STYLES } = await import(`data:text/javascript;base64,${Buffer.from(engine.contents).toString("base64")}`);
const integrity = (data) => `sha256-${createHash("sha256").update(data).digest("base64")}`;
function squares(target, place, data, facts, edits, stream, canonical) {
  const { base, spots, rows } = cut(data, STYLES[place.style]?.tiles, (id) => howKnown(id, facts, edits), stream);
  const baseText = JSON.stringify(base), hash = createHash("sha256");
  const files = [["base", baseText], ...spots.map((spot) => {
    const text = JSON.stringify(rows.get(spot.key));
    if (stream) spot.integrity = integrity(text);
    return [spot.key, text];
  })];
  for (const [name, text] of files) hash.update(name).update(text);
  // The folder is named after what is in it, so browsers can keep the files for good.
  const made = hash.digest("hex").slice(0, 12), into = join(target, "squares", made);
  mkdirSync(into, { recursive: true });
  for (const [name, text] of files) writeFileSync(join(into, `${name}.json`), text);
  return { made, spots, ...(stream && { stream, baseIntegrity: integrity(baseText), sceneIntegrity: canonical && integrity(canonical) }) };
}

const regions = preview ? [] : readRegions(root), shared = sharedBuildings(root, regions);
const list = [], credits = {}, works = {};
// GitHub usernames ignore capitals, so the same person always lands on one line.
const credit = (user, place, kind) => { const u = (credits[user.toLowerCase()] ??= { user, places: {} }), p = (u.places[place] ??= {}); p[kind] = (p[kind] ?? 0) + 1; return p; };
for (const [id, folder] of source) {
  // A place that is still being built has no place.json yet.
  if (!existsSync(join(folder, "place.json"))) continue;
  const place = json(join(folder, "place.json")), target = join(to, id);
  if (preview && place.id !== id) throw new Error(`Expected Bay preview place ${id}, found ${place.id}`);
  cpSync(folder, target, { recursive: true, filter: (f) => !/\/(buildings|businesses|bridges|models|about\.json)$/.test(f) });
  const read = (kind) => (existsSync(join(folder, kind)) ? readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json")).map((f) => json(join(folder, kind, f))) : []);
  // What each contributed file is called, so a pull request's certificate can name what it changed.
  for (const kind of ["buildings", "bridges", "businesses", "models"]) if (existsSync(join(folder, kind))) for (const f of readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json"))) { const x = json(join(folder, kind, f)); works[`${place.id}/${kind}/${f.slice(0, -5)}`] = { name: x.name, id: kind === "models" ? x.building : x.id ?? f, size: x.faces?.reduce((n, q) => n + q.length, 0) ?? x.sections?.length ?? 0 }; }
  const edits = { buildings: Object.fromEntries(read("buildings").map((b) => [b.id, b])), businesses: read("businesses") };
  const scene = readFileSync(join(folder, "scene.json")), data = JSON.parse(scene.toString("utf8"));
  if (shared.has(place.id)) {
    const present = new Set(data.buildings.map(row => row[0]));
    for (const part of data.parts ?? []) present.add(part[9]);
    for (const [id, edit] of shared.get(place.id)) if (present.has(id)) edits.buildings[id] ??= edit;
  }
  writeFileSync(join(target, "edits.json"), JSON.stringify(edits));
  // The map in squares, so the first view opens before the rest arrives.
  const facts = existsSync(join(folder, "facts.json")) ? json(join(folder, "facts.json")) : {};
  const stream = preview || STREAMED.has(place.id);
  const plan = squares(target, place, applyEdits(data, edits, place.center), facts, edits, stream, scene);
  // Tiny photos to look at while the real ones load.
  if (place.photos) await Promise.all(["near", "mid", "far"].map((n) => sharp(join(folder, `${n}-small.webp`)).resize(512).webp({ quality: 60 }).toFile(join(target, `${n}-first.webp`))));
  // The map needs only the names and heights of a park's sights.
  if (existsSync(join(folder, "sights.json"))) writeFileSync(join(target, "sights.json"), JSON.stringify({ sights: Object.fromEntries(Object.entries(json(join(folder, "sights.json")).sights).map(([k, { kind, name, at, height, elevation, names }]) => [k, { kind, name, at, height, elevation, names }])) }));
  // On the site, trees and photos still load whole. By tiles, Philadelphia lost its distant woods and sharp ground.
  const scenery = preview ? await prepareScenery(target, existsSync(join(folder, "trees.bin")) ? readFileSync(join(folder, "trees.bin")) : null,
    place.photos ? PHOTO_BANDS.map((n) => join(folder, `${n}.webp`)) : null) : undefined;
  writeFileSync(join(target, "place.json"), JSON.stringify({ ...place, squares: { ...plan, scenery } }));
  // The building panel downloads one small piece of what is known, and never the whole file.
  mkdirSync(join(target, "about"), { recursive: true });
  piecesOf(folder).forEach((p, i) => writeFileSync(join(target, "about", `${i}.json`), JSON.stringify(p)));
  if (preview) { areas.push({ id, center: place.center, reach: place.reach, name: place.name, spots: plan.spots.length }); continue; }
  for (const who of place.maintainers ?? []) credit(who, place.id, "added");
  for (const kind of ["buildings", "bridges", "businesses"]) for (const x of read(kind)) {
    const p = credit(x.by, place.id, kind), sections = x.sections?.length ?? 0;
    // The building they shaped in the most detail is named on their certificate.
    if (kind === "buildings" && sections > (p.best?.sections ?? 0)) p.best = { id: x.id, name: x.name, sections };
  }
  // A landmark's 3D model counts as a building someone shaped. The most detailed one is named on their certificate.
  for (const m of read("models")) { const p = credit(m.by, place.id, "buildings"), sections = m.faces.reduce((n, f) => n + f.length, 0); if (sections > (p.best?.sections ?? 0)) p.best = { id: m.building, name: m.name, sections }; }
  list.push({ id: place.id, name: place.name, region: place.region, country: place.country, names: place.names, kind: place.kind, picture: existsSync(join(folder, "preview-small.webp")), center: place.center, added: place.added, buildings: place.counts?.drawn ?? null, edits: Object.keys(edits.buildings).length + edits.businesses.length });
}
const first = ["us/new-york", "us/chicago", "us/san-francisco", "us/washington", "us/scottsdale"], rank = (p) => { const i = first.indexOf(p.id); return i < 0 ? 99 : i; };
if (!preview) {
  await prepareRegions(root, to, list, { applyEdits, squares, regions });
  list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  writeFileSync(join(to, "index.json"), JSON.stringify(list));
  writeFileSync(join(to, "credits.json"), JSON.stringify(Object.values(credits)));
  writeFileSync(join(to, "works.json"), JSON.stringify(works));
}
// Walking is in files of its own, so a site that only shows a map never downloads it.
if (!preview) rmSync(join(output, "viewer"), { recursive: true, force: true });
const entryPoints = { opencities: join(root, "packages/opencities/src/engine/index.ts"), ...(preview && { trip: join(example, "trip.mjs") }) };
await build({ entryPoints, bundle: true, splitting: true, minify: true, format: "esm", target: "es2022", outdir: output, chunkNames: "viewer/[name]-[hash]", logLevel: "warning" });
if (preview) {
  // A 502 on a static dependency otherwise strands the car before Retry exists.
  // Bundle the driving example independently. Its map squares still stream.
  await build({ entryPoints: { drive: join(example, "drive.mjs") }, bundle: true, minify: true,
    format: "esm", target: "es2022", outdir: output, logLevel: "warning" });
  for (const file of ["index.html", "drive.html"]) cpSync(join(example, file), join(output, file));
  cpSync(join(site, "public/drive/car.bin"), join(output, "car.bin"));
  const { writeProfile } = await import("../../examples/bay/profile.mjs");
  await writeProfile(output);
  writeFileSync(join(output, "region.json"), JSON.stringify({ areas, route }));
  console.log(`${areas.length} Bay preview areas ready in ${output}`);
} else console.log(`${list.length} places ready`);
