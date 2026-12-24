// Copies the places into the site, gathers contributors' files, and bundles the viewer other sites can load.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const site = join(dirname(fileURLToPath(import.meta.url)), ".."), from = join(site, "../places"), to = join(site, "public/places");
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
const list = [], news = [];
for (const country of readdirSync(from, { withFileTypes: true }).filter((d) => d.isDirectory())) for (const d of readdirSync(join(from, country.name), { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const folder = join(from, country.name, d.name);
  // A place that is still being built has no place.json yet.
  if (!existsSync(join(folder, "place.json"))) continue;
  const place = json(join(folder, "place.json"));
  cpSync(folder, join(to, relative(from, folder)), { recursive: true, filter: (f) => !/\/(buildings|businesses)$/.test(f) });
  const read = (kind) => (existsSync(join(folder, kind)) ? readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json")).map((f) => json(join(folder, kind, f))) : []);
  const edits = { buildings: Object.fromEntries(read("buildings").map((b) => [b.id, b])), businesses: read("businesses") };
  writeFileSync(join(to, relative(from, folder), "edits.json"), JSON.stringify(edits));
  for (const b of Object.values(edits.buildings)) news.push({ place: place.id, id: b.id, name: b.name, by: b.by, date: Object.values(b.facts ?? {}).map((f) => f.checked).sort().at(-1) ?? "" });
  list.push({ id: place.id, name: place.name, region: place.region, country: place.country, kind: place.kind, status: place.status, picture: existsSync(join(folder, "preview-small.webp")), center: place.center, buildings: place.counts?.drawn ?? null, edits: Object.keys(edits.buildings).length + edits.businesses.length });
}
const first = ["us/chicago", "us/san-francisco", "us/washington", "us/scottsdale"], rank = (p) => { const i = first.indexOf(p.id); return i < 0 ? 99 : i; };
list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
writeFileSync(join(to, "index.json"), JSON.stringify(list));
writeFileSync(join(to, "latest.json"), JSON.stringify(news.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null));
await build({ entryPoints: [join(site, "../packages/opencities/src/engine/index.ts")], bundle: true, minify: true, format: "esm", target: "es2022", outfile: join(site, "public/opencities.js"), logLevel: "warning" });
console.log(`${list.length} places ready`);
