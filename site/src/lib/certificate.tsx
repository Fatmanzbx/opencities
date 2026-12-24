import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { NAME } from "./brand";
import type { Certificate } from "./contributors";

/** The size that LinkedIn, X and others show in full. Drawn at twice this. */
const SIZE = { width: 1200, height: 630 }, EDGE = 56, FACE = 80, LOGO = 68;
/** Where the picture starts and where it is in full view. Between them it melts into the paper. */
const START = 600, FULL = 820, SKIP = 140;
/** One color for all the words. */
const PAPER = "#faf7f0", INK = "#16140f";
const u = (n: number) => n * 2;
/** Files listed for the certificates in next.config.ts. Without the comment inside, the build would pack the whole project with them. */
const file = (...path: string[]) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), ...path));
const url = (data: Buffer | string, type: string) => `data:image/${type};base64,${Buffer.from(data).toString("base64")}`;

/** The place in 3D, on the right. */
async function picture({ picture: p }: Certificate) {
  if (!p) return null;
  const width = u(SIZE.width - START), height = u(SIZE.height), end = u(FULL - START), paper = [0xfa, 0xf7, 0xf0];
  const pixels = await sharp(await file("public/places", p, "preview.jpg")).resize(u(SIZE.width), height, { kernel: "lanczos3" }).extract({ left: u(SKIP), top: 0, width, height }).removeAlpha().raw().toBuffer();
  let grain = 7;
  for (let x = 0; x < end; x++) {
    const t = x / end, keep = t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < height; y++) {
      // A trace of grain, so the fade doesn't show as stripes.
      grain = (grain * 16807) % 2147483647;
      const at = (y * width + x) * 3;
      for (const k of [0, 1, 2]) pixels[at + k] = Math.floor(paper[k] + (pixels[at + k] - paper[k]) * keep + grain / 2147483647);
    }
  }
  return { input: pixels, raw: { width, height, channels: 3 as const }, left: u(START), top: 0 };
}

/** Their GitHub picture, or nothing when GitHub doesn't answer. */
async function face(user: string) {
  try {
    const r = await fetch(`https://github.com/${user}.png?size=160`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return url(await sharp(Buffer.from(await r.arrayBuffer())).resize(u(FACE), u(FACE)).png().toBuffer(), "png");
  } catch (e) { console.warn(`No GitHub picture for ${user}: ${(e as Error).message}`); return null; }
}

const fonts = () => Promise.all([file("assets/GeistSerif-Regular.ttf"), ...["Regular", "SemiBold"].map((f) => file("..", `node_modules/geist/dist/fonts/geist-sans/Geist-${f}.ttf`))]).then(([serif, sans, bold]) => [{ name: "Serif", data: serif, weight: 400 as const }, { name: "Sans", data: sans, weight: 400 as const }, { name: "Sans", data: bold, weight: 600 as const }]);

/** Long names get smaller letters, so any name fits in four lines. */
const sizeOf = (title: string) => { const word = Math.max(...title.split(/\s+/).map((w) => w.length)); return Math.min([[34, 92], [48, 78], [70, 62]].find(([n]) => title.length <= n)?.[1] ?? 48, Math.floor(1120 / word)); };

/** The certificate as JPEG, which every site accepts and loads quickly. */
export async function certificate(work: Certificate): Promise<Buffer> {
  const [art, avatar, logo, type] = await Promise.all([picture(work), face(work.user), file("public/brand/logo-large.webp").then((b) => sharp(b).resize(860, 860).png().toBuffer()).then((b) => url(b, "png")), fonts()]);
  const size = sizeOf(work.title);
  const drawn = new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", width: "100%", height: "100%", padding: u(EDGE), color: INK, fontFamily: "Sans", fontSize: u(24) }}>
      {/* eslint-disable @next/next/no-img-element */}
      <div style={{ display: "flex", alignItems: "center", fontSize: u(36), fontWeight: 600, letterSpacing: "-0.02em" }}><img src={logo} alt="" width={u(LOGO)} height={u(LOGO)} style={{ marginRight: u(14) }} />{NAME}</div>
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
        {avatar ? <img src={avatar} alt="" width={u(FACE)} height={u(FACE)} style={{ borderRadius: u(FACE / 2), boxShadow: `0 0 0 ${u(4)}px ${PAPER}` }} /> : <div style={{ display: "flex", width: u(FACE), height: u(FACE), borderRadius: u(FACE / 2), background: PAPER, alignItems: "center", justifyContent: "center", fontSize: u(28) }}>{work.user[0].toUpperCase()}</div>}
      </div>
    </div>,
    { width: u(SIZE.width), height: u(SIZE.height), fonts: type },
  );
  return sharp({ create: { width: u(SIZE.width), height: u(SIZE.height), channels: 3, background: PAPER } }).composite([...(art ? [art] : []), { input: Buffer.from(await drawn.arrayBuffer()) }]).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
}
