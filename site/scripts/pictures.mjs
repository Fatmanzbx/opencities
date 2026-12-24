// Makes each place's card and share pictures from its own 3D view, with the site running.
//   node site/scripts/pictures.mjs [us/chicago ...]
// The pictures come closer than the opening view. ZOOM=0.85 stands further back, for a tower whose top would be cut off.
// VIEW="-33.857,151.2075,165,1500,0.16" pictures another view than the opening one: latitude, longitude, facing, distance and rise.
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";

const site = process.env.SITE ?? "http://localhost:3517", root = join(dirname(fileURLToPath(import.meta.url)), "../../places");
const all = readdirSync(root, { withFileTypes: true }).filter((c) => c.isDirectory()).flatMap((c) => readdirSync(join(root, c.name)).filter((p) => existsSync(join(root, c.name, p, "place.json"))).map((p) => `${c.name}/${p}`));
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : all.filter((id) => !existsSync(join(root, id, "preview.jpg")));
const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const id of wanted) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  if (process.env.VIEW) await page.route(`**/places/${id}/place.json`, async (route) => {
    const [lat, lon, facing, distance, rise] = process.env.VIEW.split(",").map(Number), response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), view: { at: [lat, lon], facing, distance, rise } } });
  });
  await page.goto(`${site}/places/index.json`);
  await page.evaluate(async ([place, zoom]) => {
    document.body.innerHTML = '<div id="city" style="position:fixed;inset:0"></div>';
    const { mountCity } = await import("/opencities.js");
    await new Promise((done, fail) => mountCity("#city", { place, base: "/places", onReady: (c) => { c.zoom(zoom); c.complete().then(done); }, onError: fail }));
    document.querySelector("#city a").parentElement.remove();
  }, [id, Number(process.env.ZOOM) || 0.62]);
  await page.waitForTimeout(5000);
  const shot = await page.screenshot();
  await sharp(shot).resize(1200, 630).jpeg({ quality: 80, mozjpeg: true }).toFile(join(root, id, "preview.jpg"));
  await sharp(shot).extract({ left: 240, top: process.env.ZOOM ? 40 : 150, width: 1776, height: 1110 }).resize(480, 300).modulate({ brightness: 1.06, saturation: 1.18 }).webp({ quality: 74 }).toFile(join(root, id, "preview-small.webp"));
  await page.close();
  console.log(`${id} pictured`);
}
await browser.close();
