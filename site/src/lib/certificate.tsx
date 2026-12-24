import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { ImageResponse } from "next/og";
import { type Clip, still } from "opencities/still";
import sharp from "sharp";
import { NAME } from "./brand";
import type { Work } from "./contributors";

/** The size that LinkedIn, X and others show in full. Drawn at twice this. */
export const SIZE = { width: 1200, height: 630 };
const WIDE = 760, HIGH = 540, FOOT = 90;
const PAPER = "#eeeae1", INK = "#16140f", QUIET = "#625d52", RULE = "#c4bdae";
/** White card on warm paper, like an architect's model. */
const MODEL = { card: "#f6f2ea", ground: "#dad5ca", water: "#7fa6c4", green: "#b9c4a2", road: "#efeae1", back: PAPER };

/** Files listed for the certificates in next.config.ts. Without the comment inside, the build would pack the whole project with them. */
const file = (...path: string[]) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), ...path));
const url = (data: Buffer, type: string) => `data:image/${type};base64,${data.toString("base64")}`;

/** The picture on the right. Its left side melts into the paper. */
async function picture({ picture: p }: Work) {
  if (!p) return null;
  const width = WIDE * 2, height = HIGH * 2;
  const shot = "model" in p ? await still(JSON.parse(brotliDecompressSync(await file(".clips", `${p.model}.json.br`)).toString()) as Clip, { width, height, paper: MODEL }) : await sharp(await file("public/places", p.place, "preview.jpg")).resize(width, height, { fit: "cover" }).toBuffer();
  const pixels = await sharp(shot).removeAlpha().raw().toBuffer(), paper = [0xee, 0xea, 0xe1], end = width * 0.44;
  let grain = 7;
  for (let x = 0; x < end; x++) {
    const t = x / end, keep = t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < height; y++) {
      // A trace of grain, so the slow fade doesn't show as stripes.
      grain = (grain * 16807) % 2147483647;
      const at = (y * width + x) * 3, noise = grain / 2147483647;
      for (const k of [0, 1, 2]) pixels[at + k] = Math.floor(paper[k] + (pixels[at + k] - paper[k]) * keep + noise);
    }
  }
  return { input: pixels, raw: { width, height, channels: 3 as const }, left: SIZE.width * 2 - width, top: 0 };
}

/** Their GitHub picture, or nothing when GitHub doesn't answer. */
async function face(user: string) {
  try {
    const r = await fetch(`https://github.com/${user}.png?size=160`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return url(await sharp(Buffer.from(await r.arrayBuffer())).resize(128, 128).png().toBuffer(), "png");
  } catch (e) { console.warn(`No GitHub picture for ${user}: ${(e as Error).message}`); return null; }
}

const fonts = () => Promise.all([
  file("assets/GeistSerif-Regular.ttf"), ...["geist-sans/Geist-Regular", "geist-sans/Geist-SemiBold", "geist-mono/GeistMono-Regular"].map((f) => file("..", "node_modules/geist/dist/fonts", `${f}.ttf`)),
]).then(([serif, regular, bold, mono]) => [
  { name: "Serif", data: serif, weight: 400 as const }, { name: "Sans", data: regular, weight: 400 as const }, { name: "Sans", data: bold, weight: 600 as const }, { name: "Mono", data: mono, weight: 400 as const },
]);

/** Long names get smaller letters, so any name fits in four lines. */
const sizeOf = (title: string) => { const word = Math.max(...title.split(/\s+/).map((w) => w.length)); return Math.min([[14, 92], [26, 80], [44, 66], [70, 52], [110, 42]].find(([n]) => title.length <= n)?.[1] ?? 34, Math.floor(1010 / word)); };

let last: Promise<unknown> = Promise.resolve();
/** The certificate as JPEG, which every site accepts and loads quickly. Drawn one at a time, because drawing keeps the computer busy and a request for someone's picture would run out of time meanwhile. */
export function certificate(work: Work): Promise<Buffer> {
  const next = last.then(() => draw(work));
  last = next.catch(() => {});
  return next;
}

async function draw(work: Work): Promise<Buffer> {
  const avatar = await face(work.user);
  const [image, logo, type] = await Promise.all([picture(work), file("public/brand/logo.png").then((b) => sharp(b).resize(860, 860).png().toBuffer()).then((b) => url(b, "png")), fonts()]);
  const title = work.title.length > 130 ? `${work.title.slice(0, 127).trim()}...` : work.title, u = (n: number) => n * 2;
  const drawn = new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", color: INK, fontFamily: "Sans" }}>
      <div style={{ display: "flex", position: "relative", width: "100%", height: u(HIGH) }}>
        {/* eslint-disable @next/next/no-img-element */}
        {!image && <img src={logo} alt="" width={u(430)} height={u(430)} style={{ position: "absolute", right: u(70), top: u(55) }} />}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: u(620), height: "100%", padding: `${u(40)}px 0 ${u(36)}px ${u(48)}px` }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: u(24), fontWeight: 600, letterSpacing: "-0.02em" }}>
            {image && <img src={logo} alt="" width={u(44)} height={u(44)} style={{ marginRight: u(12) }} />}{NAME}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Serif", fontSize: u(sizeOf(title)), lineHeight: 1, letterSpacing: "-0.025em", width: u(530), textWrap: "balance" }}>{title}</div>
            <div style={{ display: "flex", fontSize: u(25), lineHeight: 1.35, marginTop: u(20), width: u(400) }}>{work.thanks}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            {avatar ? <img src={avatar} alt="" width={u(56)} height={u(56)} style={{ borderRadius: u(28) }} /> : <div style={{ display: "flex", width: u(56), height: u(56), borderRadius: u(28), background: INK, color: PAPER, alignItems: "center", justifyContent: "center", fontSize: u(26), fontWeight: 600 }}>{work.user[0].toUpperCase()}</div>}
            <div style={{ display: "flex", flexDirection: "column", marginLeft: u(16) }}>
              <div style={{ display: "flex", fontSize: u(work.user.length > 24 ? 22 : 29), lineHeight: 1.15, fontWeight: 600, letterSpacing: "-0.02em" }}>{work.user}</div>
              <div style={{ display: "flex", fontFamily: "Mono", fontSize: u(15), color: QUIET, marginTop: u(2) }}>{`github.com/${work.user}`}</div>
            </div>
          </div>
        </div>
      </div>
      {/* The title block, as at the foot of an architect's drawing. */}
      <div style={{ display: "flex", width: "100%", height: u(FOOT), borderTop: `${u(1)}px solid ${RULE}`, padding: `0 ${u(48)}px` }}>
        {work.facts.map(([name, value], i) => (
          <div key={name} style={{ display: "flex", flexDirection: "column", justifyContent: "center", flexGrow: 1, paddingLeft: i ? u(20) : 0, paddingRight: u(12), borderLeft: i ? `${u(1)}px solid ${RULE}` : "none", fontFamily: "Mono", fontSize: u(16), whiteSpace: "nowrap" }}>
            <div style={{ display: "flex", color: QUIET, fontSize: u(14), marginBottom: u(3) }}>{name}</div>{value}
          </div>
        ))}
      </div>
    </div>,
    { width: u(SIZE.width), height: u(SIZE.height), fonts: type },
  );
  // The picture goes under the words here, which is much quicker than handing it over to be drawn with them.
  return sharp({ create: { width: u(SIZE.width), height: u(SIZE.height), channels: 3, background: PAPER } }).composite([...(image ? [image] : []), { input: Buffer.from(await drawn.arrayBuffer()) }]).jpeg({ quality: 88, mozjpeg: true, chromaSubsampling: "4:4:4", quantisationTable: 3 }).toBuffer();
}
