import type { Metadata } from "next";
import { NAME, TAGLINE } from "./brand";

/** What a shared link to a page shows. */
export function pageMeta(url: string, title: string, description: string): Metadata {
  const images = [{ url: "/opengraph-image.jpg", width: 1200, height: 630, alt: `${NAME}: ${TAGLINE}` }];
  return { title, description, alternates: { canonical: url }, openGraph: { title: `${title} | ${NAME}`, description, url, siteName: NAME, type: "website", images }, twitter: { card: "summary_large_image", title: `${title} | ${NAME}`, description, images } };
}
