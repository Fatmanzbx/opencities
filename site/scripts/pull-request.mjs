// What `npm run ready` and `npm run review` share: running checks side by side, a site to look at, and pictures of the landmarks.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

export const REPO = "william-wei-zhu/opencities";
const json = (f) => JSON.parse(readFileSync(f, "utf8")), wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs a program without a shell. `out` is everything it printed, and `said` only its answer, without hints and warnings. */
export const run = (command, args, { cwd, env } = {}) => new Promise((done) => {
  const p = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", said = "";
  p.stdout.on("data", (d) => { said += d; });
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { out += d; });
  p.on("error", (e) => done({ ok: false, out: e.message, said: "" }));
  p.on("close", (code) => done({ ok: code === 0, out: out.trim(), said: said.trim() }));
});
/** The same, for a command that has to work. */
export async function must(...a) { const r = await run(...a); if (!r.ok) throw new Error(`${a[0]} ${a[1].join(" ")}\n${r.out}`); return r.said; }

/** The commit on main that brought in `head`. When main moved after a review, GitHub can name the merge of main into the branch instead, which never deploys. */
export async function mergeOf(head, main, cwd) {
  const list = async (...a) => (await must("git", ["rev-list", ...a, main, `^${head}`], { cwd })).split("\n").filter(Boolean), after = new Set(await list("--ancestry-path"));
  return (await list("--first-parent")).findLast((c) => after.has(c)) ?? null;
}

/** Checks don't depend on each other, so they run at the same time. */
export async function checks(cwd, places, env) {
  const list = [...places.map((p) => [`check ${p}`, ["run", "-s", "check", "--", `places/${p}`]]), ...places.map((p) => [`neighbors ${p}`, ["run", "-s", "neighbors", "--", p]]), ["tests", ["test"]], ["typecheck", ["run", "-s", "typecheck", "-w", "site"]]];
  return Promise.all(list.map(async ([name, args]) => { const r = await run("npm", args, { cwd, env }); console.log(`${r.ok ? "✓" : "✗"} ${name}`); return { name, ...r }; }));
}

const free = () => new Promise((done, fail) => { const s = createServer().on("error", fail).listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });
const has = async (site, place) => { try { const r = await fetch(`${site}/places/${place}/place.json`, { signal: AbortSignal.timeout(5000) }); return r.ok ? await r.json() : null; } catch { return null; } };
/** Starts the site for as long as `use` needs it, on a port nobody has. */
export async function withSite(cwd, place, use, { reuse } = {}) {
  if (reuse && (await has(reuse, place))) { console.log(`Using the site that is already running at ${reuse}. If you changed the place since, start it again first.`); return use(reuse); }
  console.log("Starting the site...");
  await must("npm", ["run", "prepare-data", "-w", "site"], { cwd });
  const port = await free(), site = `http://localhost:${port}`;
  // Its own process group, so everything it starts also stops.
  const p = spawn("npx", ["next", "dev", "-p", String(port)], { cwd: join(cwd, "site"), stdio: "ignore", detached: true });
  const stop = () => { try { process.kill(-p.pid); } catch { /* already stopped */ } }, quit = () => { stop(); process.exit(130); };
  process.once("SIGINT", quit); process.once("SIGTERM", quit);
  try {
    for (let i = 0; !(await has(site, place)); i++) { if (i > 90 || p.exitCode !== null) throw new Error("The site didn't start. Try npm run dev to see why."); await wait(1000); }
    return await use(site);
  } finally { stop(); process.off("SIGINT", quit); process.off("SIGTERM", quit); }
}

/** The opening view and each landmark, one after another in one browser. `around` adds one from behind, and one from high above in case neighbors stand in the way. */
export async function pictures(site, place, landmarks, out, { opening = true, around = false } = {}) {
  const { chromium } = await import("playwright-core"), made = [];
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1200, height: 750 } })).newPage();
    for (const [i, l] of [...(opening ? [{ name: "Opening view" }] : []), ...landmarks].entries()) {
      const file = `${i}.jpg`;
      try {
        await page.goto(`${site}/${place.split("/").at(-1)}${l.id ? `?building=${encodeURIComponent(l.id)}` : ""}`);
        await page.getByRole("status").first().waitFor({ state: "detached", timeout: 40_000 });
        await wait(4500);
        await page.screenshot({ path: join(out, file), type: "jpeg", quality: 80 });
        const more = [], press = async (key, times) => { for (let k = 0; k < times; k++) await page.getByLabel(/^3D map of/).press(`Shift+${key}`); };
        if (around) for (const side of ["back", "above"]) {
          // Straight down is where the view stops, so a few steps back from there.
          if (side === "back") await press("ArrowRight", 20); else { await press("ArrowUp", 20); await press("ArrowDown", 3); }
          await wait(1800);
          more.push(`${i}-${side}.jpg`);
          await page.screenshot({ path: join(out, more.at(-1)), type: "jpeg", quality: 80 });
        }
        made.push({ name: l.name, file, more });
      } catch (e) { made.push({ name: l.name, problem: e.message.split("\n")[0] }); }
    }
  } finally { await browser.close(); }
  return made;
}

/** Flies the whole tour like a visitor, up to the badge. Says how far it came, and keeps a picture of the end. */
export async function tour(site, place, stops, out) {
  const { chromium } = await import("playwright-core"), browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  let seen = 0, page;
  mkdirSync(out, { recursive: true });
  const shot = async () => { try { await page.screenshot({ path: join(out, "tour.jpg"), type: "jpeg", quality: 80 }); } catch { /* the page is gone */ } };
  try {
    page = await (await browser.newContext({ viewport: { width: 1200, height: 750 } })).newPage();
    await page.goto(`${site}/${place.split("/").at(-1)}`);
    await page.getByRole("button", { name: /^Tour the top 5 landmarks/ }).click({ timeout: 60_000 });
    for (; seen < stops; seen++) {
      await page.getByText(`${seen + 1} of ${stops} visited`, { exact: true }).first().waitFor({ timeout: 45_000 });
      if (seen + 1 < stops) await page.getByRole("button", { name: /^Next: / }).first().click({ timeout: 10_000 });
    }
    await page.getByRole("dialog").getByText("You visited all five!").waitFor({ timeout: 20_000 });
    await wait(1500);
    return { ok: true, seen };
  } catch (e) { return { ok: false, seen, problem: e.message.split("\n")[0] }; } finally { if (page) await shot(); await browser.close(); }
}
/** All pictures of a place on one sheet, two in a row, so one look is enough. */
export async function sheet(files, to) {
  const { default: sharp } = await import("sharp"), W = 960, H = 600;
  const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(W, H, { fit: "cover" }).toBuffer(), left: (i % 2) * W, top: Math.floor(i / 2) * H })));
  await sharp({ create: { width: W * 2, height: H * Math.ceil(files.length / 2), channels: 3, background: "#ffffff" } }).composite(tiles).jpeg({ quality: 82 }).toFile(to);
}

/** Every contributed shape in a place, with its height and where both came from. */
export function contributed(folder, only) {
  return ["buildings", "bridges", "models"].flatMap((kind) => (existsSync(join(folder, kind)) ? readdirSync(join(folder, kind)).filter((f) => f.endsWith(".json") && (!only || only(`${kind}/${f}`))).map((f) => {
    const x = json(join(folder, kind, f)), h = x.facts?.height;
    return { file: `${kind}/${f}`, name: x.name, height: h?.value, source: h?.source, shape: x.shapeSources ?? (x.source ? [x.source] : []), notes: x.notes };
  }) : []));
}
/** Text from a contributor, safe inside a Markdown table. */
export const cell = (v) => String(v ?? "").replace(/[\r\n]+/g, " ").replace(/[|<>`\[\]]/g, (c) => `&#${c.charCodeAt(0)};`);
export const placeAt = (cwd, id) => json(join(cwd, "places", id, "place.json"));
