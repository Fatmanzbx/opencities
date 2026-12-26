// Takes pictures of the running site.
//   node site/scripts/shots.mjs OUT_FOLDER                         every city and page
//   node site/scripts/shots.mjs OUT_FOLDER us/chicago/w380868216   one building, from four sides
//   node site/scripts/shots.mjs OUT_FOLDER us/chicago/w380868216 night   the same four sides after dark
//   node site/scripts/shots.mjs docs home                           the README's picture, docs/home.jpg
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const out = process.argv[2] ?? "shots", site = process.env.SITE ?? "http://localhost:3517", night = process.argv[4] === "night";
if (process.argv[4] && !night) throw new Error(`"${process.argv[4]}" is not an option. Add "night" for pictures after dark, or nothing for daylight.`);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const problems = [];
const open = async (size, path, extra = {}) => {
  const page = await (await browser.newContext({ viewport: size, ...extra })).newPage();
  page.on("console", (m) => m.type() === "error" && problems.push(`${path}: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`${path}: ${e.message}`));
  await page.goto(site + path);
  return page;
};
const loaded = async (page) => { await page.getByRole("status").waitFor({ state: "detached", timeout: 40_000 }); await page.waitForTimeout(4500); };
const big = { width: 1440, height: 900 }, phone = { width: 390, height: 844 };
if (process.argv[3] === "home") {
  const page = await open(big, "/", { deviceScaleFactor: 2 });
  await loaded(page);
  await page.screenshot({ path: `${out}/home.jpg`, type: "jpeg", quality: 85 });
} else if (process.argv[3]) {
  const at = process.argv[3].lastIndexOf("/"), page = await open({ width: 1440, height: 900 }, `/${process.argv[3].slice(0, at).split("/").at(-1)}?building=${process.argv[3].slice(at + 1)}`);
  await loaded(page);
  const map = page.getByLabel(/^3D map of/);
  if (night) {
    await page.getByRole("button", { name: /^Time of day:/ }).click();
    await page.getByRole("button", { name: "Night", exact: true }).click();
    await page.getByRole("button", { name: "Time of day: Night" }).waitFor();
    // The sun fades out before the moon and the lights come up.
    await page.waitForTimeout(4000);
  }
  for (const side of [1, 2, 3, 4]) {
    await page.screenshot({ path: `${out}/${night ? "night" : "side"}-${side}.png` });
    for (let i = 0; i < 10; i++) await map.press("Shift+ArrowRight");
    await page.waitForTimeout(1800);
  }
} else await Promise.all([
  ...["us/chicago", "us/washington", "us/san-francisco", "us/scottsdale", "us/hanover"].map(async (id) => { const p = await open(big, `/${id.split("/").at(-1)}`); await loaded(p); await p.screenshot({ path: `${out}/${id.slice(3)}.png` }); }),
  (async () => {
    const p = await open(big, "/");
    await loaded(p);
    await p.getByRole("button", { name: "Contribute to the map" }).click(); await p.screenshot({ path: `${out}/contribute.png` });
    await p.getByRole("button", { name: /← Back/ }).click();
    await p.getByRole("button", { name: "Use in my project" }).click(); await p.screenshot({ path: `${out}/use.png` });
    await p.mouse.click(900, 480); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/picked.png` });
  })(),
  (async () => { const p = await open(phone, "/", { deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" }); await loaded(p); await p.screenshot({ path: `${out}/phone.png` }); await p.getByRole("button", { name: "Contribute to the map" }).click(); await p.screenshot({ path: `${out}/phone-contribute.png` }); console.log("phone overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); })(),
  (async () => { const p = await open(big, "/"); await loaded(p); await p.getByRole("button", { name: /Explore other/ }).click(); await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/explore.png` }); })(),
  (async () => { const p = await open(big, "/about"); await p.screenshot({ path: `${out}/about.png` }); })(),
]);
console.log(problems.length ? problems.join("\n") : "no errors in the console");
await browser.close();
