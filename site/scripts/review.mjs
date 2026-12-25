// Prepares a review of a pull request: a worktree with the newest main merged in, every check, pictures of the landmarks and one report.
//   npm run review -- 31
//   npm run review -- 56 59 63               several that only change buildings, checked together in a minute or two
//   npm run review -- buildings              every open pull request that only changes buildings
//   npm run review -- 31 --read 1a2b3c4d     after reading its code, because running it is running someone else's program
// It never pushes, merges or comments.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { readPull, reviewBuildings } from "./buildings-lane.mjs";
import { cell, checks, contributed, must, pictures, placeAt, REPO, run, withSite } from "./pull-request.mjs";

const asked = process.argv.slice(2), flag = asked.indexOf("--read"), read = flag < 0 ? null : asked[flag + 1], numbers = [...new Set(flag < 0 ? asked : asked.slice(0, flag))], number = numbers[0], all = asked.join() === "buildings", stop = (m) => { console.error(m); process.exit(1); };
if (!all && (!numbers.length || !numbers.every((n) => /^\d+$/.test(n)) || (read && numbers.length > 1))) stop("Name a pull request, such as: npm run review -- 31");
// The project's main folder, also when this runs in a worktree.
const root = dirname(await must("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: import.meta.dirname }));

if (!read) {
  await must("git", ["fetch", "-q", "origin", "main"], { cwd: root });
  const wanted = all ? JSON.parse(await must("gh", ["pr", "list", "-R", REPO, "--state", "open", "--limit", "200", "--json", "number,isDraft"], { cwd: root })).filter((p) => !p.isDraft).map((p) => String(p.number)).sort((a, b) => a - b) : numbers, pulls = [];
  for (const n of wanted) pulls.push(await readPull(root, n));
  const fast = pulls.filter((p) => p.files), full = pulls.filter((p) => !p.files);
  if (all && !fast.length) stop("No open pull request changes only buildings.");
  if (fast.length) {
    if (full.length) console.log(`These need a full review, one at a time: ${full.map((p) => `#${p.number}`).join(", ")}`);
    try { process.exit((await reviewBuildings(root, fast)) ? 0 : 1); } catch (e) { stop(e.message); }
  }
  if (numbers.length > 1) stop("None of these changes only buildings. Review them one at a time.");
}

const tree = resolve(root, `../opencities-pr-${number}`), out = join(root, ".cache/review", number), at = { cwd: tree };

const pr = JSON.parse(await must("gh", ["pr", "view", number, "-R", REPO, "--json", "title,author,state,createdAt,headRefOid,headRefName,url"], { cwd: root })), sha = pr.headRefOid;
console.log(`#${number} ${pr.title}, by ${pr.author.login} (${pr.state.toLowerCase()})`);
await must("git", ["fetch", "-q", "origin", "main", `pull/${number}/head`], { cwd: root });
if (!existsSync(tree)) await must("git", ["worktree", "add", "-q", "-b", `review-${number}`, tree, sha], { cwd: root });
else if (!(await run("git", ["merge-base", "--is-ancestor", sha, "HEAD"], at)).ok) stop(`The pull request has newer commits than ${tree}. Merge ${sha.slice(0, 8)} there, or remove that worktree, then run this again.`);
if (await must("git", ["status", "--porcelain"], at)) stop(`${tree} has changes that aren't in a commit, or a merge to finish. Commit them, then run this again.`);
const merged = await run("git", ["merge", "--no-edit", "origin/main"], at);
if (!merged.ok) stop(`Main doesn't merge cleanly. Fix these in ${tree}, keep both sides' intent, commit, and run this again:\n${(await run("git", ["diff", "--name-only", "--diff-filter=U"], at)).out || merged.out}`);

const main = await must("git", ["rev-parse", "origin/main"], at), changed = (await must("git", ["diff", "--name-only", "-z", main, "HEAD"], at)).split("\0").filter(Boolean);
// Data and words can't run. Everything else can, also a script or a symbolic link in a place's folder.
const links = (await must("git", ["diff", "--raw", "-z", main, "HEAD"], at)).split("\0").some((l) => /^:\d+ 120000 /.test(l));
const code = changed.filter((f) => !/^places\/[^/]+\/[^/]+\/.*\.(json|webp|jpg|bin)$/.test(f) && !/^(docs\/)?[^/]+\.md$/.test(f) && !/^docs\/contributing\/[^/]+\.md$/.test(f)), places = [...new Set(changed.map((f) => /^places\/([^/]+\/[^/]+)\//.exec(f)?.[1]).filter((p) => p && existsSync(join(tree, "places", p, "place.json"))))];
if (links) stop("This pull request adds a symbolic link, which no place needs. Look at it by hand.");
if (code.length && !(read?.length >= 7 && sha.startsWith(read))) {
  console.log(`\nCode lane: it changes ${code.length} files that can run on your computer. Nothing has run yet. Read them first:\n${code.map((f) => `  ${JSON.stringify(f).slice(1, -1)}`).join("\n")}\n\n  git -C ${tree} diff origin/main HEAD -- . ':!places'\n\nThen run: npm run review -- ${number} --read ${sha.slice(0, 8)}`);
  process.exit(2);
}
console.log(code.length ? "Code lane: you have read its code." : "Data lane: it changes no code.");
console.log("Installing...");
await must("npm", ["ci", "--no-audit", "--no-fund"], at);
const results = await checks(tree, places, { BASE: main, AUTHOR: pr.author.login }), rows = [], shots = {}, speeds = {};
if (places.length) try {
  await withSite(tree, places[0], async (site) => {
    // One place at a time, and never while something else is measured.
    for (const p of places) {
      speeds[p] = await run("node", ["site/scripts/speed.mjs", p], { cwd: tree, env: { SITE: site } });
      console.log(`${speeds[p].ok ? "✓" : "✗"} speed ${p}`);
      shots[p] = await pictures(site, p, placeAt(tree, p).landmarks ?? [], join(out, p.replace("/", "-")));
    }
  });
} catch (e) { console.log(`! No pictures or speed: ${e.message.split("\n")[0]}`); }

mkdirSync(out, { recursive: true });
for (const p of places) {
  const dir = `places/${p}/`, works = contributed(join(tree, "places", p), (f) => changed.includes(dir + f));
  rows.push(`## ${p}`, "", ...(shots[p] ?? []).flatMap((s) => (s.file ? [`**${cell(s.name)}**`, "", `![](${p.replace("/", "-")}/${s.file})`, ""] : [`**${cell(s.name)}**: no picture (${cell(s.problem)})`, ""])),
    "### Heights to compare with their sources", "", "| Shape | Height | Height from | Shape from | Notes |", "| --- | --- | --- | --- | --- |",
    ...works.map((w) => `| ${cell(w.name)} | ${w.height === undefined ? "none given" : `${cell(w.height)} m`} | ${cell(w.source)} | ${w.shape.map(cell).join(" ")} | ${cell(w.notes)} |`), "", "```", speeds[p]?.out ?? "Speed not measured", "```", "");
}
const file = join(out, "report.md");
writeFileSync(file, `# Review of #${number}: ${cell(pr.title)}

${pr.url}, by ${pr.author.login}, opened ${pr.createdAt}. Main ${main.slice(0, 8)} is merged in ${tree}.

## Checks

${results.map((r) => `- ${r.ok ? "✓" : "✗"} ${r.name}`).join("\n")}

${results.filter((r) => !r.ok || /^ {4}!/m.test(r.out)).map((r) => `### ${r.name}\n\n\`\`\`\n${r.out.split("\n").slice(-40).join("\n").replaceAll("```", "'''")}\n\`\`\``).join("\n\n")}

## Code outside places

${code.length ? code.map((f) => `- ${cell(f)}`).join("\n") : "None."}

${rows.join("\n")}
## Left for you

- [ ] No height is plainly wrong. A small difference is fine
- [ ] The landmarks look right. A simple shape is fine, and can get better later
- [ ] Only for a change to the tour or the viewer: the tour works on the site, up to the badge
`);
const bad = results.filter((r) => !r.ok).length + Object.values(speeds).filter((s) => !s.ok).length;
console.log(`\n${bad ? `${bad} to fix.` : "Every check passes."} Report: ${file}\nWorktree: ${tree}`);
process.exitCode = bad ? 1 : 0;
