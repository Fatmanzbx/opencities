import { OTHERS, PAGES } from "./language.ts";

// Until December 2026 an address began with a country, as in /us/boston, /zh/us/boston and /tours/ja/jp/tokyo. Many were shared, so each still leads to its page, with its ?building= or ?tour=1.
// A pattern does it for every place, so a new place needs nothing here.
const LANGUAGE = `:language(${OTHERS.join("|")})`, COUNTRY = ":country([a-z][a-z])", PLACE = `:place((?!(?:${PAGES.join("|")})$)[a-z][a-z0-9-]*)`, FILE = ":place([a-z][a-z0-9-]*).jpg";
/** From an old address to the new one. */
export const MOVED: [from: string, to: string][] = [
  [`/${LANGUAGE}/${COUNTRY}/${PLACE}`, "/:place/:language"],
  // /zh/use is the page in Chinese, not a place.
  [`/${COUNTRY}/${PLACE}`, "/:place"],
  [`/tours/${LANGUAGE}/${COUNTRY}/${PLACE}`, "/tours/:place/:language"],
  [`/tours/${COUNTRY}/${PLACE}`, "/tours/:place"],
  [`/badges/${LANGUAGE}/${COUNTRY}/${FILE}`, "/badges/:place/:language.jpg"],
  [`/badges/${COUNTRY}/${FILE}`, "/badges/:place.jpg"],
  [`/contributors/:user/${COUNTRY}/${PLACE}`, "/contributors/:user/:place"],
  [`/certificates/:user/${COUNTRY}/${FILE}`, "/certificates/:user/:place.jpg"],
];
