// Gets a place ready for a pull request: compares with the newest rules, fills in names, runs every check, measures the speed, takes pictures and writes the description.
//   npm run ready -- us/portland
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { nameInFacts } from "../../packages/opencities/src/builder/tour.mjs";
import { cell, checks, contributed, must, pictures, placeAt, REPO, run, withSite } from "./pull-request.mjs";

const root = resolve(import.meta.dirname, "../.."), id = process.argv[2]?.replace(/^places\/|\/$/g, "");
if (!/^[a-z]{2}\/[a-z0-9-]+$/.test(id ?? "") || !existsSync(join(root, "places", id, "place.json"))) { console.error("Name a place that you have built, such as: npm run ready -- us/portland"); process.exit(1); }
const at = { cwd: root }, folder = join(root, "places", id), out = join(root, ".cache/ready", id.replace("/", "-"));

console.log("Reading the newest rules...");
await must("git", ["fetch", "-q", `https://github.com/${REPO}.git`, "main"], at);
const main = await must("git", ["rev-parse", "FETCH_HEAD"], at);
if (!(await run("git", ["merge-base", "--is-ancestor", main, "HEAD"], at)).ok) {
  console.error(`\nMain has changed since you started, and every pull request follows the newest rules. Save your work in a commit, then run:\n\n  git pull --no-rebase https://github.com/${REPO}.git main\n  npm install\n  npm run ready -- ${id}`);
  process.exit(1);
}
const named = nameInFacts(folder);
if (named.length) console.log(`✓ added the missing name of ${named.join(", ")}`);
const author = (await run("gh", ["api", "user", "--jq", ".login"], at)), names = await run("npm", ["run", "-s", "languages", "--", `places/${id}`], at);
console.log(names.ok ? "✓ names in every language" : `! Names couldn't be read. Try again later: npm run languages -- places/${id}`);

const results = await checks(root, [id], { BASE: main, ...(author.ok && { AUTHOR: author.said }) }), place = placeAt(root, id), landmarks = place.landmarks ?? [];
let speed = null, shots = [];
if (results[0].ok) try {
  // Speed comes first and alone, so nothing else slows it down.
  await withSite(root, id, async (site) => {
    speed = await run("node", ["site/scripts/speed.mjs", id], { cwd: root, env: { SITE: site } });
    console.log(`${speed.ok ? "✓" : "✗"} speed`);
    shots = await pictures(site, id, landmarks, out);
  }, { reuse: "http://localhost:3517" });
} catch (e) { console.log(`! ${e.message.split("\n")[0]}\n  Pictures and speed need a browser: npx playwright-core install chromium, or set CHANNEL=chrome`); }

const works = contributed(folder), c = place.counts ?? {};
mkdirSync(out, { recursive: true });
const file = join(out, "pull-request.md");
writeFileSync(file, `## What this adds

${[place.name, place.region].filter(Boolean).join(", ")}: ${c.drawn ?? "?"} buildings, ${c.recorded ?? "?"} with a recorded height, ${c.floors ?? "?"} from their floors and ${c.guessed ?? "?"} estimated.

<!-- Anything a reviewer should know: what you improved, what you changed outside places/ and why, and what you weren't sure of. -->

## Picture

<!-- Drag in the pictures from ${out} -->

## Five landmarks

${landmarks.map((l, i) => `${i + 1}. ${cell(l.name)}`).join("\n")}

## Heights and sources

| Shape | Height | Height from | Shape from |
| --- | --- | --- | --- |
${works.map((w) => `| ${cell(w.name)} | ${w.height === undefined ? "" : `${cell(w.height)} m`} | ${cell(w.source)} | ${w.shape.map(cell).join(" ")} |`).join("\n")}

## Load speed

\`\`\`
${speed?.out ?? "Not measured"}
\`\`\`

## What I learned

<!-- One or two lines that would help the next person, or leave it empty. -->

## Checks

${results.map((r) => `- [${r.ok ? "x" : " "}] ${r.name}`).join("\n")}
- [${speed?.ok ? "x" : " "}] speed
- [ ] I took the whole tour on the running site, and looked from far away and up close
- [ ] I opened every source and found the number there
- [ ] Nothing was copied or traced from Google, Apple, Bing, Yelp or Tripadvisor
`);
const failed = results.filter((r) => !r.ok), missing = shots.filter((s) => s.problem);
for (const r of failed) console.log(`\n✗ ${r.name}\n${r.out.split("\n").slice(-25).join("\n")}`);
if (speed && !speed.ok) console.log(`\n✗ speed\n${speed.out}`);
const notes = results[0].out.split("\n").filter((l) => /^ {4}(!|An idea)/.test(l));
if (notes.length && results[0].ok) console.log(`\nWorth a look:\n${notes.join("\n")}`);
for (const s of missing) console.log(`! No picture of ${s.name}: ${s.problem}`);
const done = !failed.length && speed?.ok && !missing.length;
console.log(`\n${done ? "Ready. Take the tour once yourself, then open the pull request." : "Not ready yet. Fix the lines above and run it again."}\nPictures and description: ${out}`);
process.exitCode = done ? 0 : 1;
