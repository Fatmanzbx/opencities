// Copies the places into the site, gathers contributors' files, and bundles the viewer other sites can load.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import sharp from "sharp";
import { piecesOf } from "../../packages/opencities/src/builder/about.mjs";
import { STREAMED } from "../../packages/opencities/src/streamed.mjs";
import { PHOTO_BANDS } from "../../packages/opencities/src/engine/scenery-format.mjs";
import { prepareScenery } from "./scenery.mjs";

const site = join(dirname(fileURLToPath(import.meta.url)), ".."), from = join(site, "../places"), to = join(site, "public/places");
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
// The viewer's own code divides a map into squares, so the site and the viewer always agree.
const { outputFiles: [engine] } = await build({ stdin: { contents: 'export { cut } from "./squares.ts"; export { applyEdits, howKnown } from "./data.ts"; export { STYLES } from "./styles.ts";', resolveDir: join(site, "../packages/opencities/src/engine"), loader: "ts" }, bundle: true, format: "esm", platform: "node", write: false });
const { cut, applyEdits, howKnown, STYLES } = await import(`data:text/javascript;base64,${Buffer.from(engine.contents).toString("base64")}`);
const integrity = (data) => `sha256-${createHash("sha256").update(data).digest("base64")}`;
const list = [], credits = {}, works = {};
// GitHub usernames ignore capitals, so the same person always lands on one line.
const credit = (user, place, kind) => { const u = (credits[user.toLowerCase()] ??= { user, places: {} }), p = (u.places[place] ??= {}); p[kind] = (p[kind] ?? 0) + 1; return p; };
for (const country of readdirSync(from, { withFileTypes: true }).filter((d) => d.isDirectory())) for (const d of readdirSync(join(from, country.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const folder = join(from, country.name, d.name);
  // A place that is still being built has no place.json yet.
  if (!existsSync(join(folder, "place.json"))) continue;
  const place = json(join(folder, "place.json"));
  cpSync(folder, join(to, relative(from, folder)), { recursive: true, filter: (f) => !/\/(buildings|businesses|bridges|models|about\.json)$/.test(f) });
  const read = (kind) => (existsSync(join(folder, kind)) ? readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json")).map((f) => json(join(folder, kind, f))) : []);
  // What each contributed file is called, so a pull request's certificate can name what it changed.
  for (const kind of ["buildings", "bridges", "businesses", "models"]) if (existsSync(join(folder, kind))) for (const f of readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json"))) { const x = json(join(folder, kind, f)); works[`${place.id}/${kind}/${f.slice(0, -5)}`] = { name: x.name, id: kind === "models" ? x.building : x.id ?? f, size: x.faces?.reduce((n, q) => n + q.length, 0) ?? x.sections?.length ?? 0 }; }
  const edits = { buildings: Object.fromEntries(read("buildings").map((b) => [b.id, b])), businesses: read("businesses") };
  writeFileSync(join(to, relative(from, folder), "edits.json"), JSON.stringify(edits));
  // The map in squares, so the first view opens before the rest arrives.
  const facts = existsSync(join(folder, "facts.json")) ? json(join(folder, "facts.json")) : {};
  const stream = STREAMED.has(place.id), scene = readFileSync(join(folder, "scene.json"));
  const { base, spots, rows } = cut(applyEdits(JSON.parse(scene.toString("utf8")), edits, place.center), STYLES[place.style]?.tiles, (id) => howKnown(id, facts, edits), stream);
  const baseText = JSON.stringify(base), hash = createHash("sha256");
  const files = [["base", baseText], ...spots.map((spot) => {
    const text = JSON.stringify(rows.get(spot.key));
    if (stream) spot.integrity = integrity(text);
    return [spot.key, text];
  })];
  for (const [name, text] of files) hash.update(name).update(text);
  // The folder is named after what is in it, so browsers can keep the files for good.
  const made = hash.digest("hex").slice(0, 12), into = join(to, relative(from, folder), "squares", made);
  mkdirSync(into, { recursive: true });
  for (const [name, text] of files) writeFileSync(join(into, `${name}.json`), text);
  // Tiny photos to look at while the real ones load.
  if (place.photos) await Promise.all(["near", "mid", "far"].map((n) => sharp(join(folder, `${n}-small.webp`)).resize(512).webp({ quality: 60 }).toFile(join(to, relative(from, folder), `${n}-first.webp`))));
  // The map needs only the names and heights of a park's sights. Their stories come with the page someone opens.
  if (existsSync(join(folder, "sights.json"))) writeFileSync(join(to, relative(from, folder), "sights.json"), JSON.stringify({ sights: Object.fromEntries(Object.entries(json(join(folder, "sights.json")).sights).map(([k, { kind, name, at, height, elevation, names }]) => [k, { kind, name, at, height, elevation, names }])) }));
  const scenery = stream ? await prepareScenery(join(to, relative(from, folder)), existsSync(join(folder, "trees.bin")) ? readFileSync(join(folder, "trees.bin")) : null,
    place.photos ? PHOTO_BANDS.map((n) => join(folder, `${n}.webp`)) : null) : undefined;
  const squares = { made, spots, ...(stream && { stream, baseIntegrity: integrity(baseText), sceneIntegrity: integrity(scene), scenery }) };
  writeFileSync(join(to, relative(from, folder), "place.json"), JSON.stringify({ ...place, squares }));
  // The building panel downloads one small piece of what is known, and never the whole file.
  mkdirSync(join(to, relative(from, folder), "about"), { recursive: true });
  piecesOf(folder).forEach((p, i) => writeFileSync(join(to, relative(from, folder), "about", `${i}.json`), JSON.stringify(p)));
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
list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
writeFileSync(join(to, "index.json"), JSON.stringify(list));
writeFileSync(join(to, "credits.json"), JSON.stringify(Object.values(credits)));
writeFileSync(join(to, "works.json"), JSON.stringify(works));
// Walking is in files of its own, so a site that only shows a map never downloads it.
rmSync(join(site, "public/viewer"), { recursive: true, force: true });
await build({ entryPoints: { opencities: join(site, "../packages/opencities/src/engine/index.ts") }, bundle: true, splitting: true, minify: true, format: "esm", target: "es2022", outdir: join(site, "public"), chunkNames: "viewer/[name]-[hash]", logLevel: "warning" });
console.log(`${list.length} places ready`);
