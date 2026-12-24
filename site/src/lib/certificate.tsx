import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { drawing } from "opencities/drawing";
import type { Edits } from "opencities/engine";
import sharp from "sharp";
import type { Certificate } from "./contributors";

/** The size that LinkedIn, X and others show in full. Drawn at twice this. */
const SIZE = { width: 1200, height: 630 }, EDGE = 56, FACE = 80, LOGO = 68;
/** The box the drawing fits in, between the words and the picture of the person. */
const BOX = { left: 650, width: 410, height: 630 - EDGE * 2 };
/** One color for all the words and lines. */
const PAPER = "#faf7f0", INK = "#16140f";
const u = (n: number) => n * 2;
/** Files listed for the certificates in next.config.ts. Without the comment inside, the build would pack the whole project with them. */
const file = (...path: string[]) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), ...path));
const url = (data: Buffer | string, type: string) => `data:image/${type};base64,${Buffer.from(data).toString("base64")}`;

/** How long all the lines of a path are together. */
const length = (path: string) => path.split("M").slice(1).reduce((sum, l) => { const [[a, b], [c, d]] = l.split("L").map((p) => p.split(" ").map(Number)); return sum + Math.hypot(c - a, d - b); }, 0);

/** The building they shaped, in pen lines. Of the sides where it looks slimmest, it shows the one with the most to see against the sky. */
async function building({ drawing: d }: Certificate) {
  if (!d) return null;
  const { buildings } = JSON.parse(await file("public/places", d.place, "edits.json").then(String)) as Edits, sections = buildings[d.id]?.sections;
  if (!sections?.length) return null;
  const sides = Array.from({ length: 24 }, (_, i) => ((i + 0.5) * Math.PI) / 12).map((turn) => { const { width, height, outline } = drawing(sections, { turn, size: 500 }); return { turn, slim: width / height, sky: length(outline) }; });
  const slimmest = Math.min(...sides.map((s) => s.slim)), { turn } = sides.filter((s) => s.slim < slimmest * 1.1).sort((a, b) => b.sky - a.sky)[0];
  const art = drawing(sections, { turn, size: 1800 }), scale = Math.min(BOX.width / art.width, BOX.height / art.height), width = art.width * scale, height = art.height * scale;
  const pen = (path: string, thick: number) => `<path d="${path}" stroke-width="${thick / scale}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${u(width)}" height="${u(height)}" viewBox="0 0 ${art.width} ${art.height}" overflow="visible"><g fill="none" stroke="${INK}" stroke-linecap="round">${pen(art.detail, 0.7)}${pen(art.outline, 1.8)}</g></svg>`;
  return { input: await sharp(Buffer.from(svg)).png().toBuffer(), left: Math.round(u(BOX.left + (BOX.width - width) / 2)), top: Math.round(u(SIZE.height - EDGE - height)) };
}

/** Their GitHub picture, or nothing when GitHub doesn't answer. */
async function face(user: string) {
  try {
    const r = await fetch(`https://github.com/${user}.png?size=160`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return url(await sharp(Buffer.from(await r.arrayBuffer())).resize(u(FACE), u(FACE)).png().toBuffer(), "png");
  } catch (e) { console.warn(`No GitHub picture for ${user}: ${(e as Error).message}`); return null; }
}

const fonts = () => Promise.all([file("assets/GeistSerif-Regular.ttf"), file("..", "node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf")]).then(([serif, sans]) => [{ name: "Serif", data: serif }, { name: "Sans", data: sans }]);

/** Long names get smaller letters, so any name fits in four lines. */
const sizeOf = (title: string) => { const word = Math.max(...title.split(/\s+/).map((w) => w.length)); return Math.min([[34, 92], [48, 78], [70, 62]].find(([n]) => title.length <= n)?.[1] ?? 48, Math.floor(1120 / word)); };

/** The certificate as JPEG, which every site accepts and loads quickly. */
export async function certificate(work: Certificate): Promise<Buffer> {
  const [art, avatar, logo, type] = await Promise.all([building(work), face(work.user), file("public/brand/logo.png").then((b) => sharp(b).resize(860, 860).png().toBuffer()).then((b) => url(b, "png")), fonts()]);
  const size = sizeOf(work.title);
  const drawn = new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", width: "100%", height: "100%", padding: u(EDGE), color: INK, fontFamily: "Sans", fontSize: u(24) }}>
      {/* eslint-disable @next/next/no-img-element */}
      <img src={logo} alt="" width={u(LOGO)} height={u(LOGO)} />
      <div style={{ display: "flex", flexDirection: "column", width: u(640) }}>
        {/* The name is a little larger than the rest, on a line of its own. */}
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Serif", fontSize: u(size), lineHeight: 1, letterSpacing: "-0.025em" }}>
          <div style={{ display: "flex", fontSize: u(Math.min(size * 1.22, 1320 / work.user.length)), whiteSpace: "nowrap" }}>{work.user}</div>
          <div style={{ display: "flex", textWrap: "balance" }}>{work.title.slice(work.user.length + 1)}</div>
        </div>
        <div style={{ display: "flex", lineHeight: 1.35, marginTop: u(24), maxWidth: u(550), textWrap: "balance" }}>{work.made}</div>
      </div>
      <div style={{ display: "flex", fontSize: u(20) }}>opencities.dev</div>
      {!art && <img src={logo} alt="" width={u(360)} height={u(360)} style={{ position: "absolute", left: u(675), top: u(135) }} />}
      <div style={{ display: "flex", position: "absolute", right: u(EDGE), top: u(EDGE) }}>
        {avatar ? <img src={avatar} alt="" width={u(FACE)} height={u(FACE)} style={{ borderRadius: u(FACE / 2) }} /> : <div style={{ display: "flex", width: u(FACE), height: u(FACE), borderRadius: u(FACE / 2), border: `${u(1.5)}px solid ${INK}`, alignItems: "center", justifyContent: "center", fontSize: u(28) }}>{work.user[0].toUpperCase()}</div>}
      </div>
    </div>,
    { width: u(SIZE.width), height: u(SIZE.height), fonts: type },
  );
  return sharp({ create: { width: u(SIZE.width), height: u(SIZE.height), channels: 3, background: PAPER } }).composite([...(art ? [art] : []), { input: Buffer.from(await drawn.arrayBuffer()) }]).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
}
