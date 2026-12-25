// Changes the list of tunes in site/src/lib/music.ts as text, so the rest of the file stays as it is.
const THEMES = /(export const THEMES = \[)([^\]]*)(\];)/, VERSIONS = /(const VERSIONS: Record<string, number> = \{)([^}]*)(\};)/;
const versionOf = (text, place) => Number(new RegExp(`"${place}": (\\d+)`).exec(VERSIONS.exec(text)[2])?.[1] ?? 1);

/** The name of a place's tune in the store, without its ending. */
export const nameOf = (text, place) => { const v = versionOf(text, place); return `${place.replace("/", "-")}${v > 1 ? `-${v}` : ""}`; };
/** The file with a tune added for a place, or with a new version of the one it has. */
export function withTune(text, place, replace = false) {
  if (!THEMES.test(text) || !VERSIONS.test(text)) throw new Error("The lists in site/src/lib/music.ts look different now. Change site/scripts/tune-list.mjs too.");
  const has = THEMES.exec(text)[2].includes(`"${place}"`);
  if (has && !replace) throw new Error(`${place} has a tune already. Add --replace for a new one.`);
  if (!has && replace) throw new Error(`${place} has no tune to replace.`);
  if (!has) return text.replace(THEMES, (_, a, list, z) => `${a}${list}${list.trim() ? ", " : ""}"${place}"${z}`);
  const next = versionOf(text, place) + 1;
  return text.replace(VERSIONS, (_, a, list, z) => { const rest = list.split(",").map((s) => s.trim()).filter((s) => s && !s.startsWith(`"${place}"`)); return `${a} ${[...rest, `"${place}": ${next}`].join(", ")} ${z}`; });
}
