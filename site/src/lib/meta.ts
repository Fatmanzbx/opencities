import type { Metadata } from "next";
import { type Listed, NAME, placeIn, TAGLINE } from "./brand";
import { addressIn, type Key, type Language, OTHERS, PAGES, type Words } from "./language";

/** Tells search engines where the same page is in every language. */
export const inEvery = (rest: string, language: Language = "en"): Metadata["alternates"] => ({
  canonical: addressIn(language, rest),
  languages: { "x-default": rest, en: rest, ...Object.fromEntries(OTHERS.map((l) => [l, addressIn(l, rest)])) },
});

const PICTURE = { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: `${NAME}: ${TAGLINE}` };
/** What a shared link to a page shows. */
export function pageMeta(url: string, title: string, description: string): Metadata {
  const images = [PICTURE];
  return { title, description, alternates: inEvery(url), openGraph: { title: `${title} | ${NAME}`, description, url, siteName: NAME, type: "website", images }, twitter: { card: "summary_large_image", title: `${title} | ${NAME}`, description, images } };
}

/** The same for the home page, a page or a place in another language. */
export async function metaIn(language: Language, rest: string, at?: Listed): Promise<Metadata> {
  const words: Words = (await import(`../i18n/${language}.json`)).default, page = PAGES.find((p) => `/${p}` === rest), place = at && placeIn(at, language);
  const name = place?.name ?? (page && words[page as Key]), title = name ? `${name} | ${words.name}` : `${words.name}: ${words.tagline}`, description = words.tagline;
  const images = [place?.picture ? { ...PICTURE, url: `/places/${place.id}/preview.jpg`, alt: place.name } : { ...PICTURE, ...(language !== "en" && { url: `/share/${language}.jpg` }), alt: `${words.name}: ${words.tagline}` }];
  return { title: { absolute: title }, description, alternates: inEvery(rest, language), openGraph: { title, description, url: addressIn(language, rest), siteName: words.name, type: "website", images }, twitter: { card: "summary_large_image", title, description, images } };
}
