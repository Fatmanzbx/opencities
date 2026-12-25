// Makes the picture a shared link shows in each language, from the English one with its tagline replaced.
//   node site/scripts/share.mjs [ja ...]
// Run it after adding a language, or changing a name, a tagline or the English picture. It needs a browser, or CHANNEL=chrome, and the internet for the fonts.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { dirOf, OTHERS } from "../src/lib/language.ts";

const at = (path) => new URL(path, import.meta.url), data = (path, type) => `data:${type};base64,${readFileSync(at(path)).toString("base64")}`;
const picture = data("../src/app/opengraph-image.jpg", "image/jpeg"), geist = data("../assets/GeistSerif-Regular.ttf", "font/ttf");
// The letters Geist lacks, and where a line may end in languages without spaces.
const FONTS = { zh: "Noto Serif SC", ja: "Noto Serif JP", ko: "Noto Serif KR", hi: "Noto Serif Devanagari", ne: "Noto Serif Devanagari", ru: "Noto Serif", he: "Noto Serif Hebrew", ar: "Noto Naskh Arabic" };
// The letters of the name beside the logo, where it isn't OpenCities.
const NAMES = { zh: "Noto Sans SC", ja: "Noto Sans JP", ko: "Noto Sans KR", hi: "Noto Sans Devanagari", ne: "Noto Sans Devanagari", ru: "Noto Sans", he: "Noto Sans Hebrew", ar: "Noto Sans Arabic" };
const LINES = { zh: ["一起用 3D ", "建造我们的", "城市。"], ja: ["みんなで、", "街を3Dで", "つくろう。"] };

mkdirSync(at("../public/share"), { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL });
for (const l of process.argv.slice(2).length ? process.argv.slice(2) : OTHERS) {
  const { name, tagline } = JSON.parse(readFileSync(at(`../src/i18n/${l}.json`), "utf8")), lines = LINES[l] ?? [tagline], font = FONTS[l], sans = name === "OpenCities" ? null : NAMES[l] ?? "Geist";
  if (lines.join("") !== tagline) throw new Error(`The tagline in ${l}.json changed. Update its lines in share.mjs.`);
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<html lang="${l}">${font ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${font.replaceAll(" ", "+")}&display=block">` : ""}${sans ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${sans.replaceAll(" ", "+")}:wght@600&display=block">` : ""}<style>
    @font-face { font-family: GeistSerif; src: url(${geist}) }
    body { margin: 0; width: 1200px; height: 630px; background: url(${picture}) }
    div { position: absolute; left: 0; top: 190px; width: 480px; height: 300px; background: #fff; display: flex; align-items: center }
    h1 { margin: 0 0 0 57px; width: 420px; font: 400 80px/1.04 GeistSerif${font ? `, "${font}"` : ""}; letter-spacing: ${font ? 0 : "-0.02em"}; color: #0a0a0a; text-wrap: balance; word-break: keep-all }
    ${font ? "h1 { line-height: 1.25 }" : ""}
    p { position: absolute; left: 144px; top: 56px; width: 330px; height: 80px; margin: 0; padding-left: 8px; background: #fff; font: 600 36px/80px "${sans}"; letter-spacing: ${sans === "Geist" ? "-0.02em" : 0}; color: #0a0a0a }</style>${sans ? `<p>${name}</p>` : ""}<div><h1 dir="${dirOf(l)}">${lines.join("<br>")}</h1></div></html>`, { waitUntil: "networkidle" });
  const size = await page.evaluate(async ([font, text, sans, name]) => {
    const h1 = document.querySelector("h1");
    await document.fonts.load("80px GeistSerif", text);
    if (font && !(await document.fonts.load(`80px "${font}"`, text)).length) throw new Error(`${font} did not load`);
    if (sans && !(await document.fonts.load(`600 36px "${sans}"`, name)).length) throw new Error(`${sans} did not load`);
    let size = 80;
    while (size > 40 && (h1.scrollWidth > 420 || h1.offsetHeight > 290)) h1.style.fontSize = `${--size}px`;
    return size;
  }, [font, tagline, sans, name]);
  await sharp(await page.screenshot()).jpeg({ quality: 88, mozjpeg: true }).toFile(at(`../public/share/${l}.jpg`).pathname);
  await page.close();
  console.log(`${l} pictured, ${size}px`);
}
await browser.close();
