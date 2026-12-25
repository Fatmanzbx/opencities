// Stricter checks for what a pull request changes. Older files keep what they had, so nobody has to fix someone else's work first.
import { execFileSync } from "node:child_process";
import { LANGUAGES } from "./builder/languages.mjs";

/** Whoever maintains the project may add files to anyone's pull request. */
export const OWNERS = ["william-wei-zhu"];
const WIKI = /(^|\.)(wikipedia|wikidata)\.org$/i, METERS = 111320;
const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
const quiet = (f) => { try { return f(); } catch { return null; } };

/** The commit this work started from: `BASE` if it is set, or where it left the project's main branch. */
export function baseOf() {
  if (process.env.BASE) return git("rev-parse", "--verify", `${process.env.BASE}^{commit}`).trim();
  for (const main of ["upstream/main", "origin/main", "main"]) { const at = quiet(() => git("merge-base", "HEAD", main).trim()); if (at) return at; }
  return null;
}
/** Every file that differs from a commit, saved in git or not. Deleted files are left out. */
export const changedSince = (base) => [...new Set([...git("diff", "--name-only", "--diff-filter=d", "-z", base).split("\0"), ...git("ls-files", "--others", "--exclude-standard", "-z").split("\0")])].filter(Boolean);
/** A JSON file as it was at a commit, or null if it is new. */
export const before = (base, path) => quiet(() => JSON.parse(git("show", `${base}:${path}`)));

const isWiki = (url) => WIKI.test(quiet(() => new URL(url).hostname) ?? "");

/** What is wrong with one contributed file, compared with how it was. */
export function checkContribution(x, old, { author, maintainers = [] } = {}) {
  const bad = [], fresh = (get) => get(x) !== undefined && JSON.stringify(get(x)) !== JSON.stringify(old ? get(old) : undefined);
  const added = Object.keys(x.facts ?? {}).filter((k) => fresh((b) => b.facts?.[k])), extra = added.filter((k) => k !== "height" && !(typeof x.facts[k]?.corrects === "string" && x.facts[k].corrects.trim()));
  if (extra.length) bad.push(`leave out ${extra.join(", ")}, because Exa finds facts live. Only if you saw Exa get one wrong, keep it and add "corrects": "what Exa said"`);
  const wiki = added.filter((k) => !extra.includes(k) && isWiki(x.facts[k]?.source));
  if (wiki.length) bad.push(`the source for ${wiki.join(", ")} can't be Wikipedia or Wikidata. Link the building's own site, the city, its architect or the Skyscraper Center, or leave it out`);
  if ((x.shapeSources ?? []).some((s) => isWiki(s) && !old?.shapeSources?.includes(s)) || (isWiki(x.source) && x.source !== old?.source)) bad.push("the shape's source can't be Wikipedia or Wikidata. Link the photo, plan or model itself. Photos on Wikimedia Commons are fine");
  if (author && !old && ![author, ...maintainers, ...OWNERS].some((n) => n.toLowerCase() === x.by?.toLowerCase())) bad.push(`"by" is ${x.by}, but ${author} opened the pull request. Use your GitHub username, or list both people in "maintainers" in place.json`);
  return bad;
}

/** Ground heights of a map in meters, by half meters from its center. */
function groundOf({ half, across, steps }) {
  const up = new Float64Array(across * across), cell = (2 * half) / (across - 1);
  let h = 0;
  for (let i = 0; i < up.length; i++) up[i] = (h += steps[i]) / 10;
  const near = (v) => Math.max(0, Math.min(across - 1, Math.round(v)));
  return ([x, y]) => up[near((half - y / 2) / cell) * across + near((x / 2 + half) / cell)];
}
const middle = (ring) => [0, 1].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length);
/** How much higher the ground is under a spot than all around it, 300 m away. Satellites see roofs, so a tower can stand on a hill that isn't there. */
export function swellAt(hills, at) {
  const ground = groundOf(hills), round = Array.from({ length: 16 }, (_, i) => ground([at[0] + 600 * Math.cos((i * Math.PI) / 8), at[1] + 600 * Math.sin((i * Math.PI) / 8)]));
  return ground(at) - Math.max(...round);
}

/** Things to look at in a new or changed place. They never fail the check. */
export function adviseOn(place, scene, { facts = {}, sights = {}, outlines, shaped }) {
  const look = [], ideas = [], landmarks = Array.isArray(place.landmarks) ? place.landmarks : [], kx = METERS * Math.cos((place.center[0] * Math.PI) / 180);
  const spots = landmarks.map((l) => {
    if (l.shape?.[0]) { const [a, b] = l.shape[0].ends; return [((a[1] + b[1]) / 2 - place.center[1]) * kx * 2, ((a[0] + b[0]) / 2 - place.center[0]) * METERS * 2]; }
    const ring = outlines.get(l.id)?.[0];
    return ring?.length ? middle(ring) : null;
  });
  landmarks.forEach((l, i) => {
    if (!l.wikidata && !facts[l.id]?.wikidata && !sights[l.id]?.wikidata) look.push(`${l.name} has no "wikidata" number, so its name can't be translated`);
    else if (LANGUAGES.every((k) => !l.names?.[k])) look.push(`${l.name} has no names in other languages. Run "npm run languages"`);
    for (let j = 0; j < i; j++) if (spots[i] && spots[j]) {
      const apart = Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]) / 2;
      if (apart < 200) look.push(`${landmarks[j].name} and ${l.name} are ${Math.round(apart)} m apart, so arriving at one may check off both`);
    }
    if (!l.id?.startsWith("n") && !l.shape && ![l.id, ...(l.also ?? [])].some((id) => shaped.has(id))) ideas.push(l.name);
  });
  if (scene.hills && place.kind === "city") {
    const tall = (scene.buildings ?? []).filter((b) => b[1] > 0).toSorted((a, b) => b[1] - a[1]).slice(0, 30).map(([id, , ...f]) => [facts[id]?.name ?? id, [f[0], f[1]]]);
    const swells = [...landmarks.map((l, i) => [l.name, spots[i]]), ...tall].filter(([, at]) => at).map(([name, at]) => [name, swellAt(scene.hills, at)]).filter(([, m]) => m > 8).toSorted((a, b) => b[1] - a[1]);
    if (swells.length) look.push(`the ground rises ${Math.round(swells[0][1])} m under ${swells[0][0]}${swells.length > 1 ? ` and ${swells.length - 1} other tall building${swells.length > 2 ? "s" : ""}` : ""}. If there is no hill in real life, set "bare" in builder/records.mjs`);
  }
  return { look, ideas };
}
