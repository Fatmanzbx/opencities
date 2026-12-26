import { join } from "node:path";
import sharp from "sharp";
import { type Listed, NAME, placeIn } from "./brand";
import { EDGE, file, INK, LOGO, PAPER, picture, SIZE, u } from "./certificate";
import { type Language, LANGUAGES, pathOf, textIn } from "./language";
import { allPlaces, landmarksOf } from "./places";
import { landmarkIn, readBadge } from "./tour";

export type Badge = { place: Listed; language: Language; landmarks: string[]; title: string; five: string; told: string; /** Asks whoever opens it to find all five. */ dare: string };

/** The badge at an address such as `boston` or `tokyo/ja`. It says nothing about who earned it. */
export async function findBadge(path: string[]): Promise<Badge | null> {
  const at = readBadge(path, Object.keys(LANGUAGES)), place = at && (await allPlaces()).find((p) => pathOf(p.id) === `/${at.place}`);
  if (!at || !place) return null;
  const language = at.language as Language, { t } = textIn((await import(`../i18n/${language}.json`)).default, language), shown = placeIn(place, language);
  const landmarks = await landmarksOf(place.id);
  if (!landmarks.length) return null;
  return { place: shown, language, landmarks: landmarks.map((l) => landmarkIn(l, language)), title: t("tour.toured", { place: shown.name }), five: t("tour.five"), told: t("tour.told", { place: shown.name }), dare: t("tour.dare", { place: shown.name }) };
}

const near = (...path: string[]) => join(/*turbopackIgnore: true*/ process.cwd(), ...path);
const noto = (folder: string, name: string) => near("..", `node_modules/@expo-google-fonts/noto-serif-${folder}/400Regular/${name}_400Regular.ttf`);
/** Geist has no letters for these languages. */
const OWN: Partial<Record<Language, [family: string, file: string]>> = {
  zh: ["Noto Serif SC", noto("sc", "NotoSerifSC")], ja: ["Noto Serif JP", noto("jp", "NotoSerifJP")], ko: ["Noto Serif KR", noto("kr", "NotoSerifKR")], hi: ["Noto Serif Devanagari", noto("devanagari", "NotoSerifDevanagari")], ne: ["Noto Serif Devanagari", noto("devanagari", "NotoSerifDevanagari")],
  ru: ["Noto Serif", near("..", "node_modules/@expo-google-fonts/noto-serif/400Regular/NotoSerif_400Regular.ttf")], he: ["Noto Serif Hebrew", noto("hebrew", "NotoSerifHebrew")],
  ar: ["Noto Naskh Arabic", near("..", "node_modules/@expo-google-fonts/noto-naskh-arabic/400Regular/NotoNaskhArabic_400Regular.ttf")],
};
const SERIF = ["Geist Serif", near("assets/GeistSerif-Regular.ttf")], SANS = ["Geist", near("..", "node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf")], BOLD = ["Geist SemiBold", near("..", "node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf")];
const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Words as a picture. Unlike the certificates' renderer, this one joins Hindi letters correctly. */
async function words(text: string, [family, fontfile]: string[], size: number, width?: number, spacing = 0) {
  const { data, info } = await sharp({ text: { text: `<span foreground="${INK}">${safe(text)}</span>`, font: `${family}, ${SANS[0]} ${u(size)}`, fontfile, rgba: true, dpi: 72, spacing, ...(width && { width: u(width), wrap: "word" as const }) } }).png().toBuffer({ resolveWithObject: true });
  return { input: data, width: info.width, height: info.height };
}
/** The largest size at which the words fit. */
async function fitting(text: string, font: string[], sizes: number[], width: number, height: number, wraps = true) {
  for (const size of sizes) { const w = await words(text, font, size, wraps ? width : undefined, wraps ? 0 : Math.round(u(size * 0.36))); if ((w.width <= u(width) && w.height <= u(height)) || size === sizes.at(-1)) return w; }
  throw new Error("No size to try");
}

/** The badge as JPEG, in the style of the contributors' certificates: the place in 3D, and the five landmarks. */
export async function badge(b: Badge): Promise<Buffer> {
  // Loaded once here, so a name in Latin letters has a font beside Hindi or Korean.
  await words("a", SANS, 10);
  const own = OWN[b.language], serif = own ?? SERIF, sans = own ?? SANS;
  const [art, logo, name, site, title, five, stops] = await Promise.all([
    picture({ picture: b.place.picture ? b.place.id : null }), file("public/brand/logo-large.webp").then((l) => sharp(l).resize(u(LOGO), u(LOGO)).png().toBuffer()),
    words(NAME, BOLD, 36), words("opencities.dev", SANS, 20), fitting(b.title, serif, [76, 68, 60, 54, 48, 42], 590, 125), words(b.five, sans, 22),
    // One picture for all five, so their lines are evenly spaced.
    fitting(b.landmarks.map((l, i) => `${i + 1}.  ${l}`).join("\n"), sans, [27, 24, 21, 18], 580, 195, false),
  ]);
  // The words sit in the middle, between the logo and the address.
  const left = u(EDGE), over = left + u(LOGO), under = u(SIZE.height - EDGE) - site.height, A = u(30), B = u(20), top = over + (under - over - title.height - A - five.height - B - stops.height) / 2;
  const place = (w: { input: Buffer; height: number }, y: number, x = left) => ({ input: w.input, left: x, top: Math.round(y) });
  return sharp({ create: { width: u(SIZE.width), height: u(SIZE.height), channels: 3, background: PAPER } }).composite([
    ...(art ? [art] : []), { input: logo, left, top: left }, place(name, left + (u(LOGO) - name.height) / 2, left + u(LOGO + 14)),
    place(title, top), place(five, top + title.height + A), place(stops, top + title.height + A + five.height + B), place(site, under),
  ]).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
}
