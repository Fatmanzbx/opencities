// What Exa finds on the web about one building, and the checks a fact must pass before anyone sees it.
type Sourced = { url: string };
/** What the building is, one surprising fact, one short story, and what is worth seeing inside. Any of them can be missing. */
export type Found = { about?: Sourced & { text: string }; surprise?: Sourced & { text: string }; story?: Sourced & { title: string; text: string }; inside: (Sourced & { name: string; text: string })[] };
export type Asked = { name?: string; address?: string; /** Streets around a building with no address. */ near?: string[]; /** Its neighborhood, by each of its names, where streets have none. */ area?: string[]; city: string; language: string; /** What the city is called there, such as 東京. */ town?: string; /** Other names of the building, from Wikidata. */ also?: string[]; /** Wikidata or its own website knows it. */ known?: boolean; /** A mountain or a waterfall, not a building. */ sight?: Wild };
type Content = { about?: string; surprise?: string; story?: { title?: string; text?: string }; inside?: { name?: string; text?: string }[] };
export type Reply = { results?: { url: string; text?: string }[]; output?: { content?: Content; grounding?: { field: string; citations?: { url: string }[] }[] } };

/** Homes for sale, reviews and people's profiles have no place here. */
export const SKIPPED = ["rightmove.co.uk", "zoopla.co.uk", "onthemarket.com", "lovetorent.co.uk", "zillow.com", "realtor.com", "redfin.com", "trulia.com", "apartments.com", "streeteasy.com", "yelp.com", "tripadvisor.com", "tripadvisor.co.uk", "linkedin.com", "facebook.com", "instagram.com", "bytenants.com", "ukpostcodechecker.com", "streetcheck.co.uk", "geoview.info", "cartogiraffe.com", "suumo.jp", "homes.co.jp", "athome.co.jp", "livable.co.jp", "mansion-review.jp", "e-mansion.co.jp", "mansion-note.homes.co.jp", "cowcamo.jp", "sohonavi.jp", "haruta-home.co.jp", "integrity-inc.co.jp", "creavision.co.jp", "housingjapan.com", "exa.ai"];
/** How people search for a building's past in the language of its country. */
const PAST: Record<string, string> = { fr: "histoire du bâtiment architecture", jp: "建物 歴史 概要", de: "Gebäude Geschichte Architektur", it: "edificio storia architettura", es: "edificio historia arquitectura", mx: "edificio historia arquitectura", ar: "edificio historia arquitectura", br: "edifício história arquitetura", kr: "건물 역사", cn: "建筑 历史", pl: "budynek historia architektura", kz: "здание история архитектура", il: "בניין היסטוריה אדריכלות", fi: "rakennus historia arkkitehtuuri", id: "bangunan sejarah arsitektur", tr: "bina tarihi mimari", vn: "tòa nhà lịch sử kiến trúc", np: "भवन इतिहास वास्तुकला", ae: "مبنى تاريخ عمارة", eg: "مبنى تاريخ عمارة", sa: "مبنى تاريخ عمارة", ma: "مبنى تاريخ عمارة", qa: "مبنى تاريخ عمارة" };
/** The newest page wins, because shops and exhibitions come and go. */
const fresh = () => `Today is ${new Date().toISOString().slice(0, 10)}. When pages disagree, believe the newest, and never describe something as there now if a page says it closed or if only old pages mention it.`;
const LANGUAGE: Record<string, string> = { en: "English", zh: "Simplified Chinese", es: "Spanish", fr: "French", ja: "Japanese", de: "German", pt: "Brazilian Portuguese", it: "Italian", ko: "Korean", hi: "Hindi", pl: "Polish", ru: "Russian", he: "Hebrew", fi: "Finnish", ar: "Arabic", id: "Indonesian", tr: "Turkish", vi: "Vietnamese", ne: "Nepali" };

/** What each kind of spot in a park is called in a question. */
const WILD = { peak: "mountain or rock", fall: "waterfall", camp: "mountaineering camp", icefall: "icefall on a glacier" };
export type Wild = keyof typeof WILD;
const says = (description: string) => ({ type: "string", description });

/** Asked when the first question found nothing: plainly, by every name, and in the language of the country. */
export function askAgain(asked: Asked, country: string) {
  const first = questionFor(asked), { name, address, area, also = [], town, city } = asked;
  return { ...first, query: [...new Set([name, ...also.slice(0, 3)])].concat(address, area?.[0], town, city, PAST[country] ?? "building history architecture").filter(Boolean).join(" "), systemPrompt: `${also.length ? `It is also called ${also.slice(0, 3).map((n) => `"${n}"`).join(", ")}. ` : ""}${first.systemPrompt} Little is written about it, so one plain, true sentence in "about" is enough, and everything else can stay empty.` };
}

export function questionFor({ name, address, near, area, city, language, sight }: Asked) {
  const where = [name && address, !address && near?.length && `near ${near.slice(0, 2).join(" and ")}`, !address && !near?.length && area?.length && `in ${area.join(" / ")}`, city].filter(Boolean).join(", "), it = name ?? address;
  if (sight) return aboutSight(it!, where, sight, language);
  return {
    query: `surprising stories, secrets and little-known history of ${it}, ${where}, and what to see inside`, type: "auto", numResults: 10, excludeDomains: SKIPPED,
    systemPrompt: `You write short, lively museum labels about the building "${it}" (${where}) only. Skip pages about other buildings with a similar name or address, above all the same street in another city, and leave everything empty if no page is about this one. Never explain which building it is not. Use only what the pages say, and never exaggerate. Prefer odd, human and concrete details over size, awards, amenities or business news. Say each thing only once. Never mention residents, living private people, inspections, violations, complaints, suicides, crimes by living people, reviews, prices, or any home, office or space for sale or rent. No advertising words. ${fresh()} Write everything in ${LANGUAGE[language] ?? "English"}, whatever language the pages are in.`,
    outputSchema: {
      type: "object", required: ["about", "surprise", "story", "inside"],
      properties: {
        about: says("What this building is and why it matters, for someone who has never heard of it. One or two plain sentences, under 40 words. Say when it was built if the pages do. No address, which is shown beside it."),
        surprise: says("The single most surprising true thing about this building, that people would repeat to a friend. One vivid sentence under 30 words with a concrete detail. Empty if nothing is surprising."),
        story: { type: "object", required: ["title", "text"], properties: { title: says("A headline under 7 words"), text: says("A true episode from its past with a person, an accident, a secret, a rivalry or a film. 2 short sentences, under 50 words. Different from the surprise. Empty if there is none.") } },
        inside: { type: "array", maxItems: 4, description: "Specific things a visitor can see, eat or do inside this building now. Nothing on the outside, and no generic amenities such as offices, gyms, lounges or meeting rooms. Empty if visitors can't go in.", items: { type: "object", required: ["name", "text"], properties: { name: says("Its name, under 6 words"), text: says("What makes it worth seeing, under 14 words") } } },
      },
    },
    contents: { text: { maxCharacters: 12000 } },
  };
}

/** The same about a park's mountain, waterfall or other named spot. */
function aboutSight(it: string, where: string, sight: Wild, language: string) {
  const kind = WILD[sight];
  return {
    query: `surprising stories, history, geology and names of ${it}, ${where}, and how to see it`, type: "auto", numResults: 10, excludeDomains: SKIPPED,
    systemPrompt: `You write short, lively national park signs about the ${kind} "${it}" (${where}) only. Skip pages about other places with a similar name. Use only what the pages say, and never exaggerate. Prefer odd, human and concrete details over size, awards or travel tips. Say each thing only once. Never mention deaths, accidents, crimes, living private people, reviews, prices, tours or lodging. No advertising words. ${fresh()} Write everything in ${LANGUAGE[language] ?? "English"}, whatever language the pages are in.`,
    outputSchema: {
      type: "object", required: ["about", "surprise", "story", "inside"],
      properties: {
        about: says(`What this ${kind} is and why people come to see it, for someone who has never heard of it. One or two plain sentences, under 40 words. No height, which is shown beside it.`),
        surprise: says(`The single most surprising true thing about this ${kind}, that people would repeat to a friend. One vivid sentence under 30 words with a concrete detail. Empty if nothing is surprising.`),
        story: { type: "object", required: ["title", "text"], properties: { title: says("A headline under 7 words"), text: says("A true episode from its past, such as how it was formed or named, a first climb, or an artist. 2 short sentences, under 50 words. Different from the surprise. Empty if there is none.") } },
        inside: { type: "array", maxItems: 4, description: "Specific things to look for or do there: a trail, a viewpoint, a feature of the rock or water, or the best season or hour. Nothing about other sights, and no safety advice. Empty if the pages name none.", items: { type: "object", required: ["name", "text"], properties: { name: says("Its name, under 6 words"), text: says("What makes it worth it, under 14 words") } } },
      },
    },
    contents: { text: { maxCharacters: 12000 } },
  };
}

const SHORT: Record<string, string> = { street: "st", avenue: "ave", road: "rd", boulevard: "blvd", drive: "dr", place: "pl", square: "sq", lane: "ln", court: "ct", west: "w", east: "e", north: "n", south: "s", northwest: "nw", northeast: "ne", southwest: "sw", southeast: "se", saint: "st" };
/** Words only, with "West 65th Street" and "W. 65th St." the same. */
const plain = (s: string) => ` ${s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").map((w) => SHORT[w] ?? w).join(" ")} `;
/** "10-14 Main Street" and "10, 12 Main Street" are found by any of their numbers. */
const addressesOf = (address: string) => { const m = address.match(/^(\d+[a-z]?(?:\s*[,;–-]\s*\d+[a-z]?)+)\s+(.+)$/i); return (m ? m[1].split(/\s*[,;–-]\s*/).map((n) => `${n} ${m[2]}`) : [address]).map(plain); };
/** "Elizabeth Tower (Big Ben)" is known by either name, and so is a place such as "Sagarmatha (Everest)". */
const namesOf = (name: string) => [name.replace(/\s*\([^)]*\)/g, ""), ...[...name.matchAll(/\(([^)]*)\)/g)].map((m) => m[1])].map((n) => plain(n).replace(/^ the /, " ")).filter((n) => n.trim().length > 2);
/** Pages of agents with something to sell or let. */
const LISTING = /\/(propert(y|ies)|(office-|apartments?-|space-)?(for|to)-(sale|rent|lease|let)|rentals?|sales|lettings|listings?(?!\/the-list))(\/|-|$)/i;
/** What only an agent's page or an inspection record says. */
const ADVERT = /\b(guide price|price on application|(book|arrange|request) a viewing|(hpd|dob|housing|building code) violations?)\b|物件概要|物件情報|仲介手数料|空室|専有面積/i;
const allowed = (url: string) => { try { const { protocol, hostname: h, pathname } = new URL(url); return /^https?:$/.test(protocol) && !LISTING.test(pathname) && !SKIPPED.some((d) => h === d || h.endsWith(`.${d}`)); } catch { return false; } };

/** "4,000", "4.000" and "4 000" are one number, and so is "४,०००" in Hindi and Nepali or "٤٬٠٠٠" in Arabic. */
const numbers = (s: string) => s.replace(/[०-९٠-٩]/g, (d) => String((d.charCodeAt(0) - (d < "०" ? 0x660 : 0x966)))).replace(/(?<=\d)٬(?=\d)/g, ",").replace(/(?<=\d)[,.\u00a0\u202f ](?=\d{3}(?!\d))/g, "");

/** Chinese, Japanese and Korean, where a name often has no space around it. */
const JOINED = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
/** Whether anything but its name tells a building from others. A city can have many small blocks called the same, so those without it are never asked about. */
export const canTell = ({ address, near, area, known, sight }: Asked) => Boolean(address || near?.length || area?.length || known || sight);
/** Whether a page is about this building: it gives the address, or a name with a street or city that fits. */
function isAbout(asked: Asked) {
  const { name, address, near, area, known, city, town: local, also = [] } = asked, names = name ? namesOf(name) : [], others = also.flatMap(namesOf), addresses = address ? addressesOf(address) : [], streets = (address ? (known ? [] : [address.replace(/^[\d\s,;–-]+[a-z]?\s+/i, "")]) : near ?? []).map(plain), quarters = (area ?? []).map(plain), towns = [city.split(",")[0], ...(local ? [local] : [])].flatMap((t) => t.includes("(") ? namesOf(t) : [plain(t)]);
  return (text: string) => {
    const page = plain(text), has = (list: string[]) => list.some((x) => page.includes(JOINED.test(x) ? x.trim() : x)), town = has(towns);
    // Many cities have the same street. Without a name to go by, the city has to stand near the address, or be what the page is about.
    const here = () => name || addresses.some((a) => towns.some((t) => page.split(t).length > 3 || page.split(a).slice(1).some((after, i) => after.slice(0, 200).includes(t) || page.split(a)[i].slice(-200).includes(t))));
    return (town && ((has(addresses) && here()) || has(others))) || (has(names) && (streets.length ? has(streets) : quarters.length && !known ? has(quarters) : town && canTell(asked)));
  };
}
/** The letters of a language, to notice an answer in another one. */
const LETTERS: Record<string, RegExp> = { zh: /[\u4e00-\u9fff]/, ja: /[\u3040-\u30ff\u4e00-\u9fff]/, ko: /[\uac00-\ud7af]/, hi: /[\u0900-\u097f]/, ne: /[\u0900-\u097f]/, ru: /[\u0400-\u04ff]/, he: /[\u0590-\u05ff]/, ar: /[\u0600-\u06ff]/ };
const isIn = (language: string, text: string) => language === "en" || (LETTERS[language] ? LETTERS[language].test(text) : (text.match(/\b(the|and|of|was|with|is|its)\b/gi) ?? []).length < 3);
/** Keeps something only if a page it came from is about this building, and has every number it mentions. */
export function checked({ results, output }: Reply, asked: Asked): Found {
  const pages = new Map((results ?? []).map((r) => [r.url, r.text ?? ""])), fits = isAbout(asked), { about, surprise, story, inside } = output?.content ?? {};
  const from = (field: string, ...said: (string | undefined)[]) => {
    if (!said.every((s) => typeof s === "string" && s.trim() && s.length <= 500) || !isIn(asked.language, said.at(-1)!)) return undefined;
    const figures = numbers(said.join(" ")).match(/\d{2,}/g) ?? [];
    return (output?.grounding ?? []).filter((g) => g.field === field).flatMap((g) => g.citations ?? []).find(({ url }) => { const page = pages.get(url); return page && allowed(url) && !ADVERT.test(page) && fits(page) && figures.every((n) => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(numbers(page))); })?.url;
  };
  const what = from("about", about), one = from("surprise", surprise), two = from("story.text", story?.title, story?.text);
  return {
    ...(what && { about: { text: about!.trim(), url: what } }), ...(one && { surprise: { text: surprise!.trim(), url: one } }), ...(two && { story: { title: story!.title!.trim(), text: story!.text!.trim(), url: two } }),
    inside: (inside ?? []).slice(0, 4).flatMap((x, i) => { const url = from(`inside[${i}].text`, x.name, x.text); return url ? [{ name: x.name!.trim(), text: x.text!.trim(), url }] : []; }),
  };
}
