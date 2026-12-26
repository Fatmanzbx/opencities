import { countryNames, withoutCountry } from "./countries.ts";

/** A place that someone is building now, from an open issue or pull request on GitHub. */
export type Claim = { name: string; user: string; url: string; /** With its country, only for finding it. */ full: string };
/** What GitHub lists as an open issue. A pull request is one too, with `pull_request`. */
export type Open = { number: number; body: string | null; html_url: string; created_at: string; updated_at: string; pull_request?: unknown; user: { login: string; type: string } | null };

/** A claim without a pull request lapses after a week, as the form for claiming says. */
const WEEK = 7 * 86_400_000;
const first = (name: string) => name.split(",")[0].trim().toLowerCase();

/** The place in a claim made with the form. People type it, so only a short plain name is shown on the site. */
export function placeClaimed(body: string | null): string | null {
  const said = (title: string) => body?.replaceAll("\r", "").split(`### ${title}\n`)[1]?.split("\n### ")[0].trim();
  // Claims from before December 27, 2026 were asked for the country too.
  const name = (said("Place, with its state or province") ?? said("Place and country"))?.replace(/\s+/g, " ");
  return name && said("Who will build it?") === "I am building it now" && /^[\p{L}\p{M}][\p{L}\p{M}\p{N} ,.'’()-]{1,59}$/u.test(name) ? name : null;
}

/** What is being built now, without countries. `added` tells which places a pull request adds, such as `us/san-diego`. */
export function claimsFrom(open: Open[], added: Record<number, string[]>, now: number): Claim[] {
  const people = open.filter((o) => o.user?.type === "User");
  const pulls = people.flatMap((o) => (added[o.number] ?? []).map((id) => { const [code, place] = id.split("/"), name = place.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "); return { name, user: o.user!.login, url: o.html_url, full: [name, ...countryNames(code)].join(", ") }; }));
  const seen = new Set(pulls.map((p) => first(p.name)));
  // The oldest claim to a place counts.
  const issues = people.filter((o) => !o.pull_request && now - Date.parse(o.created_at) < WEEK).sort((a, b) => a.created_at.localeCompare(b.created_at)).flatMap((o) => {
    const name = placeClaimed(o.body);
    if (!name || seen.has(first(name))) return [];
    seen.add(first(name));
    return [{ name: withoutCountry(name), user: o.user!.login, url: o.html_url, full: name }];
  });
  return [...pulls, ...issues];
}
