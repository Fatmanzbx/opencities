// What Exa finds on the web about one building, and the checks a fact must pass before anyone sees it.
export type Found = { text: string; url: string };
export type Asked = { name: string; address?: string; city: string; language: string };
type Page = { url: string; text?: string };
export type Reply = { results?: Page[]; output?: { content?: { facts?: { text?: string }[] }; grounding?: { field: string; citations?: { url: string }[] }[] } };

/** Homes for sale, reviews and people's profiles have no place here. Wikipedia is already in the story above. */
export const SKIPPED = ["rightmove.co.uk", "zoopla.co.uk", "onthemarket.com", "lovetorent.co.uk", "zillow.com", "realtor.com", "redfin.com", "trulia.com", "apartments.com", "streeteasy.com", "yelp.com", "tripadvisor.com", "tripadvisor.co.uk", "linkedin.com", "facebook.com", "instagram.com", "wikipedia.org", "exa.ai"];
const LANGUAGE: Record<string, string> = { en: "English", zh: "Simplified Chinese", es: "Spanish", fr: "French", ja: "Japanese" };

export function questionFor({ name, address, city, language }: Asked) {
  const where = [address, city].filter(Boolean).join(", ");
  return {
    query: `${name}, ${where}: building history, what is inside now, news`, type: "auto", numResults: 8, excludeDomains: SKIPPED,
    systemPrompt: `Write about the building "${name}" at ${where} only. Skip pages about other buildings with a similar name. Use only what the pages say. Never mention residents, private people, crimes by living people, reviews, prices, or homes for sale or rent. Write in ${LANGUAGE[language] ?? "English"}, in plain words with no advertising.`,
    outputSchema: { type: "object", required: ["facts"], properties: { facts: { type: "array", maxItems: 4, description: "Different facts, most interesting first: recent news, what is inside now, history, films or events. Empty if no page is clearly about this building.", items: { type: "object", required: ["text"], properties: { text: { type: "string", description: "One plain sentence under 30 words" } } } } } },
    contents: { text: { maxCharacters: 12000 } },
  };
}

const plain = (s: string) => ` ${s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
/** "Elizabeth Tower (Big Ben)" is known by either name. */
const namesOf = (name: string) => [name.replace(/\s*\([^)]*\)/g, ""), ...[...name.matchAll(/\(([^)]*)\)/g)].map((m) => m[1])].map((n) => plain(n).replace(/^ the /, " ")).filter((n) => n.trim().length > 2);
const allowed = (url: string) => { try { const { protocol, hostname: h } = new URL(url); return /^https?:$/.test(protocol) && !SKIPPED.some((d) => h === d || h.endsWith(`.${d}`)); } catch { return false; } };

/** Keeps a fact only if a page it came from names this building, or its address, and has every year the fact mentions. */
export function checked(reply: Reply, { name, address }: Asked): Found[] {
  const pages = new Map((reply.results ?? []).map((r) => [r.url, r.text ?? ""])), names = [...namesOf(name), ...(address ? [plain(address)] : [])], found: Found[] = [];
  for (const [i, { text }] of (reply.output?.content?.facts ?? []).entries()) {
    if (typeof text !== "string" || !text.trim() || text.length > 400) continue;
    const years = text.match(/(?<!\d)(?:1\d{3}|20\d{2})(?!\d)/g) ?? [], cited = (reply.output?.grounding ?? []).filter((g) => g.field === `facts[${i}].text`).flatMap((g) => g.citations ?? []);
    const from = cited.find(({ url }) => { const page = pages.get(url); return page && allowed(url) && names.some((n) => plain(page).includes(n)) && years.every((y) => page.includes(y)); });
    if (from) found.push({ text: text.trim(), url: from.url });
  }
  return found.slice(0, 4);
}
