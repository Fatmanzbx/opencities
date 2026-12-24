// Copies the places into the site, gathers contributors' files, and bundles the viewer other sites can load.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";
import { build } from "esbuild";
import { clipper } from "./clip.mjs";

const site = join(dirname(fileURLToPath(import.meta.url)), ".."), from = join(site, "../places"), to = join(site, "public/places"), clips = join(site, ".clips");
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
rmSync(clips, { recursive: true, force: true });
// Everyone's work, one line for each place, building, bridge and business. Certificates are drawn from these.
const list = [], credits = [];
const fact = (x, name) => x.facts?.[name]?.value;
const pack = (value) => brotliCompressSync(JSON.stringify(value), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
for (const country of readdirSync(from, { withFileTypes: true }).filter((d) => d.isDirectory())) for (const d of readdirSync(join(from, country.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const folder = join(from, country.name, d.name);
  // A place that is still being built has no place.json yet.
  if (!existsSync(join(folder, "place.json"))) continue;
  const place = json(join(folder, "place.json"));
  cpSync(folder, join(to, relative(from, folder)), { recursive: true, filter: (f) => !/\/(buildings|businesses|bridges)$/.test(f) });
  const read = (kind) => (existsSync(join(folder, kind)) ? readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json")).map((f) => json(join(folder, kind, f))) : []);
  const edits = { buildings: Object.fromEntries(read("buildings").map((b) => [b.id, b])), businesses: read("businesses") };
  writeFileSync(join(to, relative(from, folder), "edits.json"), JSON.stringify(edits));
  for (const user of place.maintainers ?? []) credits.push({ user, place: place.id, kind: "places", wide: place.reach * 2 });
  const works = ["buildings", "bridges", "businesses"].flatMap((kind) => read(kind).map((x) => ({ kind, x })));
  if (works.length) {
    const cut = clipper(place, json(join(folder, "scene.json")), edits);
    for (const { kind, x } of works) {
      const clip = kind === "bridges" ? cut.bridge(x) : cut.building(kind === "buildings" ? x.id : x.building);
      credits.push({ user: x.by, place: place.id, kind, id: x.id, name: x.name, shaped: kind === "bridges" || Boolean(x.sections?.length), height: fact(x, "height"), year: fact(x, "year"), at: clip?.latLon ?? x.at, drawn: Boolean(clip) });
      if (!clip) continue;
      mkdirSync(join(clips, place.id, kind), { recursive: true });
      writeFileSync(join(clips, place.id, kind, `${x.id}.json.br`), pack(clip));
    }
  }
  list.push({ id: place.id, name: place.name, region: place.region, country: place.country, kind: place.kind, picture: existsSync(join(folder, "preview-small.webp")), center: place.center, buildings: place.counts?.drawn ?? null, edits: Object.keys(edits.buildings).length + edits.businesses.length });
}
const first = ["us/new-york", "us/chicago", "us/san-francisco", "us/washington", "us/scottsdale"], rank = (p) => { const i = first.indexOf(p.id); return i < 0 ? 99 : i; };
list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
writeFileSync(join(to, "index.json"), JSON.stringify(list));
writeFileSync(join(to, "credits.json"), JSON.stringify(credits));
await build({ entryPoints: [join(site, "../packages/opencities/src/engine/index.ts")], bundle: true, minify: true, format: "esm", target: "es2022", outfile: join(site, "public/opencities.js"), logLevel: "warning" });
console.log(`${list.length} places ready`);
