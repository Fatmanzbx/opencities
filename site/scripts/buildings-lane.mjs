// The fast lane of `npm run review`: several pull requests that only add or change buildings, checked together in one folder that is kept.
// Nothing in them can run, so main's own code does all the work. It never pushes, merges into main or comments.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { cell, must, pictures, REPO, run, withSite } from "./pull-request.mjs";

const BUILDING = /^places\/([a-z]{2}\/[a-z0-9-]+)\/buildings\/[a-z]\d+\.json$/;
/** The buildings in the output of `git diff --raw -z`, or null if anything else changes: another file, a deleted one, a link or a program. */
export function onlyBuildings(raw) {
  const parts = raw.split("\0").filter(Boolean), files = [];
  for (let i = 0; i < parts.length; i += 2) {
    const [, mode, , , status] = parts[i].split(" "), place = BUILDING.exec(parts[i + 1] ?? "")?.[1];
    if (!place || mode !== "100644" || !/^[AM]$/.test(status)) return null;
    files.push({ file: parts[i + 1], place });
  }
  return files.length ? files : null;
}
/** Links to maps and sites that nobody may copy from. */
export const closed = (text) => [...new Set(text.match(/https?:\/\/[^\s"'<>)\\]+/g) ?? [])].filter((u) => { try { return /(^|\.)(google\.[a-z.]+|goo\.gl|googleusercontent\.com|apple\.com|bing\.com|yelp\.[a-z.]+|tripadvisor\.[a-z.]+)$/i.test(new URL(u).hostname); } catch { return false; } });

/** One pull request, and which buildings it changes. `files` is null when it needs the full review. */
export async function readPull(root, number) {
  const pr = JSON.parse(await must("gh", ["pr", "view", number, "-R", REPO, "--json", "number,title,author,state,headRefOid,url"], { cwd: root }));
  await must("git", ["fetch", "-q", "origin", `pull/${number}/head`], { cwd: root });
  const files = onlyBuildings(await must("git", ["diff", "--raw", "--no-renames", "--no-abbrev", "-z", `origin/main...${pr.headRefOid}`], { cwd: root }));
  const known = files && (await Promise.all([...new Set(files.map((f) => f.place))].map((p) => run("git", ["cat-file", "-e", `origin/main:places/${p}/place.json`], { cwd: root })))).every((r) => r.ok);
  return { ...pr, files: known ? files : null };
}

export async function reviewBuildings(root, pulls) {
  const tree = resolve(root, "../opencities-review"), cache = join(root, ".cache/review"), out = join(cache, "buildings"), lock = join(cache, "buildings.lock"), tip = join(cache, "buildings.tip"), at = { cwd: tree };
  mkdirSync(cache, { recursive: true });
  try { writeFileSync(lock, String(process.pid), { flag: "wx" }); } catch {
    const pid = Number(readFileSync(lock, "utf8"));
    let busy = true;
    try { process.kill(pid, 0); } catch (e) { busy = e.code === "EPERM"; }
    if (busy) throw new Error(`Another review is using ${tree} (process ${pid}). Wait for it to finish.`);
    writeFileSync(lock, String(process.pid));
  }
  try {
    const main = await must("git", ["rev-parse", "origin/main"], { cwd: root });
    if (!existsSync(tree)) await must("git", ["worktree", "add", "-q", "--detach", tree, main], { cwd: root });
    // The folder is used again and again, so never throw away work that someone left in it.
    const head = await must("git", ["rev-parse", "HEAD"], at), ours = existsSync(tip) && readFileSync(tip, "utf8") === head;
    if (await must("git", ["status", "--porcelain"], at)) throw new Error(`${tree} has changes that aren't in a commit. Look at them first.`);
    if (!ours && !(await run("git", ["merge-base", "--is-ancestor", head, main], at)).ok) throw new Error(`${tree} has commits that aren't in main. Look at them first.`);
    await must("git", ["checkout", "-q", "--detach", main], at);

    const lockfile = createHash("sha256").update(readFileSync(join(tree, "package-lock.json"))).digest("hex"), stamp = join(tree, "node_modules/.review");
    if (!existsSync(stamp) || readFileSync(stamp, "utf8") !== lockfile) { console.log("Installing..."); await must("npm", ["ci", "--no-audit", "--no-fund"], at); writeFileSync(stamp, lockfile); }

    // One on top of the other. One that fails is taken out, so it doesn't hold up the rest.
    const good = [], bad = [];
    for (const pr of pulls) {
      const before = await must("git", ["rev-parse", "HEAD"], at), fail = (why) => { bad.push({ ...pr, why }); console.log(`✗ #${pr.number} ${pr.title}\n${why}`); };
      if (pr.state !== "OPEN") { fail(`It is ${pr.state.toLowerCase()}.`); continue; }
      const merged = await run("git", ["merge", "-q", "--no-ff", "-m", `Test #${pr.number}`, pr.headRefOid], at);
      if (!merged.ok) { await run("git", ["merge", "--abort"], at); fail(`It doesn't merge cleanly:\n${merged.out}`); continue; }
      const results = await Promise.all([...new Set(pr.files.map((f) => f.place))].map((p) => run("npm", ["run", "-s", "check", "--", `places/${p}`], { cwd: tree, env: { BASE: before, AUTHOR: pr.author.login } })));
      if (results.some((r) => !r.ok)) { await must("git", ["reset", "-q", "--hard", before], at); fail(results.filter((r) => !r.ok).map((r) => r.out).join("\n")); continue; }
      good.push({ ...pr, look: results.flatMap((r) => r.out.split("\n").filter((l) => /^ {4}!/.test(l)).map((l) => l.trim().slice(2))), works: pr.files.map((f) => { const text = readFileSync(join(tree, f.file), "utf8"); return { ...f, ...JSON.parse(text), closed: closed(text) }; }) });
      console.log(`✓ #${pr.number} ${pr.title}`);
    }
    writeFileSync(tip, await must("git", ["rev-parse", "HEAD"], at));

    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const shots = {}, places = [...new Set(good.flatMap((g) => g.works.map((w) => w.place)))];
    if (places.length) try {
      await withSite(tree, places[0], async (site) => {
        for (const p of places) {
          const works = good.flatMap((g) => g.works).filter((w) => w.place === p), folder = p.replace("/", "-");
          for (const [i, s] of (await pictures(site, p, works, join(out, folder), { opening: false, around: true })).entries()) shots[works[i].file] = { ...s, folder };
        }
      });
    } catch (e) { console.log(`! No pictures: ${e.message.split("\n")[0]}`); }

    const shown = (w) => { const s = shots[w.file]; return s?.file ? [s.file, ...s.more].map((f) => `![](${s.folder}/${f})`).join("\n\n") : `No picture (${cell(s?.problem ?? "the site didn't start")})`; };
    const file = join(out, "report.md");
    writeFileSync(file, `# Buildings to review

Checked together on main ${main.slice(0, 8)}, in ${tree}. They change only buildings, so the speed test, the tests, the typecheck and the neighbors were skipped.

${good.map((g) => `## #${g.number} ${cell(g.title)}

${g.url}, by ${g.author.login}, at ${g.headRefOid}

${g.look.map((l) => `- ${cell(l)}\n`).join("")}${g.works.map((w) => `### ${cell(w.name)} (${w.place}, ${cell(w.id)})

- Height: ${w.facts?.height ? `${cell(w.facts.height.value)} m, from ${cell(w.facts.height.source)}` : "none given"}
- Facts it corrects: ${cell(Object.entries(w.facts ?? {}).filter(([k]) => k !== "height").map(([k, f]) => `${k}: ${f?.value}`).join(", ")) || "none"}
- Shape from: ${(w.shapeSources ?? []).map(cell).join(" ") || "none given"}
- Notes: ${cell(w.notes) || "none"}
${w.closed.length ? `- **Stop: it links to a closed map or site:** ${w.closed.map(cell).join(" ")}\n` : ""}
${shown(w)}
`).join("\n")}`).join("\n")}
${bad.length ? `## Not ready\n\n${bad.map((b) => `- #${b.number} ${cell(b.title)}: ${cell(b.why)}`).join("\n")}\n` : ""}`);
    const noted = good.flatMap((g) => g.works).filter((w) => w.closed.length), blank = good.flatMap((g) => g.works).filter((w) => !shots[w.file]?.file);
    for (const w of noted) console.log(`! ${w.name} links to a closed map or site: ${w.closed.join(" ")}`);
    for (const w of blank) console.log(`! No picture of ${w.name}`);
    console.log(`\n${good.length} passed, ${bad.length} not. Report: ${file}`);
    if (good.length) console.log(`If main moves before you merge, check again only if this prints something:\n  git diff --name-only ${main.slice(0, 8)} origin/main -- packages site package-lock.json ${places.map((p) => `places/${p}`).join(" ")}`);
    return !bad.length && !noted.length && !blank.length;
  } finally { rmSync(lock, { force: true }); }
}
