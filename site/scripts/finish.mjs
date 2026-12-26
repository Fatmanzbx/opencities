// Everything after the decision to merge: merges a reviewed pull request, pushes, waits for the deploy, checks the live pages and cleans up.
//   npm run finish -- 67
//   npm run finish -- 67 --thanks thanks.md       also posts this comment, once the live pages work
//   npm run finish -- 67 --trailer "Key: value"   a line for the end of the merge's message, as often as needed
// Only the owner can push to main. Run it again if it stops halfway: it goes on from where it was.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { changesOf } from "./findings.mjs";
import { checks, mergeOf, must, REPO, run } from "./pull-request.mjs";

const SITE = "https://opencities.dev", HOUR = 3600_000, stop = (m) => { console.error(m); process.exit(1); }, wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const { values, positionals: [number, ...more] } = parseArgs({ allowPositionals: true, options: { thanks: { type: "string" }, trailer: { type: "string", multiple: true } } });
if (!/^\d+$/.test(number ?? "") || more.length) stop("Name one pull request that you reviewed, such as: npm run finish -- 31");
const thanks = values.thanks && readFileSync(values.thanks, "utf8").trim();
if (values.thanks && !thanks) stop(`${values.thanks} is empty.`);
const root = dirname(await must("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: import.meta.dirname })), tree = resolve(root, `../opencities-pr-${number}`), cache = join(root, ".cache/review", number), at = { cwd: tree }, top = { cwd: root };
const read = async () => JSON.parse(await must("gh", ["pr", "view", number, "-R", REPO, "--json", "title,author,state,headRefOid,headRefName,mergeCommit,comments"], top));
let pr = await read();
const user = pr.author.login, branch = `review-${number}`;
if (pr.state === "CLOSED") stop(`#${number} was closed without a merge.`);

if (pr.state === "OPEN") {
  const note = join(cache, "passed.json");
  if (!existsSync(tree) || !existsSync(note)) stop(`Review it first: npm run review -- ${number}`);
  const passed = JSON.parse(readFileSync(note, "utf8"));
  if (!passed.ok) stop(`Something failed in the review. Fix it in ${tree}, then run: npm run review -- ${number}`);
  if (passed.sha !== pr.headRefOid) stop(`The pull request has newer commits than the review. Review it again: npm run review -- ${number}`);
  if (await must("git", ["status", "--porcelain"], at)) stop(`${tree} has changes that aren't in a commit. Commit them first.`);
  if (!(await run("git", ["merge-base", "--is-ancestor", "HEAD", branch], at)).ok) stop(`${tree} has commits that aren't on its branch ${branch}. Put them there first: git -C ${tree} checkout -B ${branch}`);
  await must("git", ["checkout", "-q", branch], at);
  if (!(await run("git", ["merge-base", "--is-ancestor", pr.headRefOid, "HEAD"], at)).ok) stop(`${tree} doesn't hold the pull request's newest commit.`);
  await must("git", ["fetch", "-q", "origin", "main"], at);
  const merged = await run("git", ["merge", "--no-edit", "origin/main"], at);
  if (!merged.ok) stop(`Main moved, and doesn't merge cleanly any more. Fix it in ${tree}, keep both sides' intent, commit, and run this again:\n${merged.out}`);

  // The same commit was checked in the review. Anything newer is checked here, because two good changes can break each other.
  const head = await must("git", ["rev-parse", "HEAD"], at), main = await must("git", ["rev-parse", "origin/main"], at);
  if (head !== passed.head || Date.now() - passed.at > HOUR) {
    console.log("Something changed since the review, so the checks run again.");
    const changed = changesOf(await must("git", ["diff", "--no-renames", "--name-status", "-z", main, "HEAD"], at), ""), places = [...new Set(changed.map((c) => /^places\/([^/]+\/[^/]+)\//.exec(c.file)?.[1]).filter((p) => p && existsSync(join(tree, "places", p, "place.json"))))];
    await must("npm", ["ci", "--no-audit", "--no-fund"], at);
    const bad = (await checks(tree, places, { BASE: main, AUTHOR: user })).filter((r) => !r.ok);
    if (bad.length) stop(bad.map((r) => `\n${r.name}\n${r.out.split("\n").slice(-30).join("\n")}`).join("\n"));
  }
  const text = [`Merge pull request #${number} from ${user}/${pr.headRefName}`, pr.title, values.trailer?.join("\n")].filter(Boolean).join("\n\n");
  await must("git", ["checkout", "-q", "--detach", main], at);
  await must("git", ["merge", "-q", "--no-ff", "-m", text, head], at);
  const pushed = await run("git", ["push", "origin", "HEAD:main"], at);
  await must("git", ["checkout", "-q", branch], at);
  if (!pushed.ok) stop(`Nothing was pushed. If someone else pushed first, run this again.\n${pushed.out}`);
  console.log("✓ merged and pushed");
  for (let i = 0; i < 12 && pr.state !== "MERGED"; i++) { await wait(3); pr = await read(); }
  if (pr.state !== "MERGED") stop("It is on main, but GitHub hasn't closed the pull request yet. Run this again in a minute.");
}

await must("git", ["fetch", "-q", "origin", "main", `pull/${number}/head`], top);
// A squashed pull request has no such commit, and then GitHub's answer is right.
const commit = (await mergeOf(pr.headRefOid, "origin/main", root)) ?? pr.mergeCommit?.oid;
if (!commit) stop("GitHub doesn't name the merge yet. Run this again in a minute.");
const files = (await must("git", ["diff", "--name-only", "-z", `${commit}^1`, commit], top)).split("\0"), places = [...new Set(files.map((f) => /^places\/([^/]+\/[^/]+)\//.exec(f)?.[1]).filter(Boolean))];
const api = async (path, pick) => (await run("gh", ["api", `repos/${REPO}/commits/${commit}/${path}`, "--jq", pick], top)).said;
/** Asks again until there is an answer, or the time is up. */
const until = async (minutes, ask) => { for (const end = Date.now() + minutes * 60_000; ;) { const a = await ask(); if (a || Date.now() > end) return a; await wait(6); } };
// GitHub repeats the checks on main while the site deploys.
const repeated = until(8, async () => { const all = (await api("check-runs", '.check_runs[]|.status+" "+(.conclusion//"")')).split("\n").filter(Boolean); return all.length && all.every((l) => l.startsWith("completed")) ? all : null; });
const deploy = await until(8, async () => { const s = await api("status", ".state"); return /^(success|failure|error)$/.test(s) ? s : null; });
console.log(deploy === "success" ? "✓ deployed" : `! The deploy says "${deploy ?? "nothing yet"}". A newer push can replace it, so the live pages decide.`);

const get = async (path) => { try { const r = await fetch(`${SITE}/${path}`, { signal: AbortSignal.timeout(20_000), headers: { "cache-control": "no-cache" } }); return { ok: r.ok, text: path.startsWith("music/") ? (await r.body?.cancel(), "") : await r.text() }; } catch { return { ok: false, text: "" }; } };
const { THEMES, roundOf } = await import("../src/lib/music.ts"), certificate = `contributors/${user}/${number}`, live = [...places.map((p) => p.split("/").at(-1)), certificate, ...places.filter((p) => THEMES.includes(p)).map((p) => `music/${roundOf(p)[0]}.m4a`)];
let good = true;
for (const path of live) { const ok = await until(2, async () => { const r = await get(path); return r.ok && (path !== certificate || r.text.includes(user)); }); good &&= Boolean(ok); console.log(`${ok ? "✓" : "✗"} ${SITE}/${path}`); }
console.log((await get("contributors")).text.includes(`${user}/${number}`) ? "✓ on the contributors page" : "! Not on the contributors page yet. It updates itself, usually within an hour.");
if (!good) stop("A live page doesn't work, so nothing was posted or cleaned up. Look at it, then run this again.");

if (thanks) {
  const me = await must("gh", ["api", "user", "--jq", ".login"], top);
  // The same words are never posted twice.
  if ((await read()).comments.some((c) => c.author.login === me && c.body.trim() === thanks)) console.log("✓ already thanked");
  else console.log(`✓ thanked: ${await must("gh", ["pr", "comment", number, "-R", REPO, "--body", thanks], top)}`);
}

const main = await repeated, red = main?.filter((l) => !/ (success|skipped|neutral)$/.test(l));
if (!main || red.length) stop(main ? `✗ A check on main failed: ${red.join(", ")}. Nothing was cleaned up.` : "The checks on main haven't finished. Run this again later to clean up.");
console.log("✓ checks on main");
if (existsSync(tree)) {
  // Only what is safely on main goes away. Git refuses to remove a folder with other changes.
  if (!(await run("git", ["merge-base", "--is-ancestor", branch, "origin/main"], top)).ok || !(await run("git", ["merge-base", "--is-ancestor", "HEAD", "origin/main"], at)).ok) stop(`${tree} has commits that aren't on main, so it stays.`);
  await must("git", ["worktree", "remove", tree], top);
  await must("git", ["branch", "-D", branch], top);
}
rmSync(cache, { recursive: true, force: true });
console.log("✓ cleaned up");
