// Takes pictures of the running site: node scripts/shots.mjs OUT_FOLDER
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const out = process.argv[2] ?? "shots", site = process.env.SITE ?? "http://localhost:3517";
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
await Promise.all([
  ...["us/chicago", "us/washington", "us/san-francisco", "us/scottsdale", "us/hanover"].map(async (id) => { const p = await open(big, `/?place=${id}`); await loaded(p); await p.screenshot({ path: `${out}/${id.slice(3)}.png` }); }),
  (async () => {
    const p = await open(big, "/");
    await loaded(p);
    await p.getByRole("button", { name: "Add to the map" }).click(); await p.screenshot({ path: `${out}/add.png` });
    await p.getByRole("button", { name: /← Back/ }).click();
    await p.getByRole("button", { name: "Use this in my project" }).click(); await p.screenshot({ path: `${out}/use.png` });
    await p.getByRole("button", { name: /← Back/ }).click();
    await p.getByRole("button", { name: "What needs help" }).click(); await p.waitForTimeout(2500);
    await p.mouse.click(900, 480); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/picked.png` });
  })(),
  (async () => { const p = await open(phone, "/", { deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" }); await loaded(p); await p.screenshot({ path: `${out}/phone.png` }); await p.getByRole("button", { name: "Add to the map" }).click(); await p.screenshot({ path: `${out}/phone-add.png` }); console.log("phone overflow", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); })(),
  (async () => { const p = await open(big, "/about"); await p.screenshot({ path: `${out}/about.png` }); })(),
]);
console.log(problems.length ? problems.join("\n") : "no errors in the console");
await browser.close();
