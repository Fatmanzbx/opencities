// What `npm run review` looks for by itself, before a person reads anything: changes that every city shares, and private details that mappers typed into the wrong field.

const ADDS_ONLY = /^(packages\/opencities\/src\/engine\/styles\.ts|DATA-LICENSE\.md|BUILDING\.md)$/;
const NEW_FILE = /^(site\/scripts\/art|packages\/opencities\/src\/builder|packages\/opencities\/tests|site\/tests)\//;
/** The files in `git diff --numstat` and `--name-status` that can change other cities, or the rules for everyone. `changes` are { file, status, added, removed }.
 * A new script, reader or test belongs to its own place, and so do new lines in a list of styles, licenses or lessons. */
export const sharedOf = (changes) => changes.filter(({ file, status, removed }) => !/^places\//.test(file) && !(ADDS_ONLY.test(file) && removed === 0) && !(NEW_FILE.test(file) && status === "A"));
/** Reads `git diff --no-renames --name-status -z` and `git diff --no-renames --numstat -z`. */
export function changesOf(names, counts) {
  const n = names.split("\0").filter(Boolean), sizes = new Map(counts.split("\0").filter(Boolean).map((l) => { const [added, removed, file] = l.split("\t"); return [file, { added: Number(added) || 0, removed: Number(removed) || 0 }]; }));
  return Array.from({ length: n.length / 2 }, (_, i) => ({ status: n[i * 2], file: n[i * 2 + 1], ...(sizes.get(n[i * 2 + 1]) ?? { added: 0, removed: 0 }) }));
}

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/i, PHONE = /\+\d[\d ()-]{7,}\d|\d{8,}/;
/** Email addresses anywhere, and phone numbers in names and addresses, as [where, what]. Some mappers type them where a website or a house number belongs. */
export function privateIn(data, at = "") {
  if (typeof data === "string") { const key = at.split(".").at(-1), found = EMAIL.exec(data) ?? (/^(name|address)$/.test(key) ? PHONE.exec(data) : null); return found ? [[at, found[0]]] : []; }
  return data && typeof data === "object" ? Object.entries(data).flatMap(([k, v]) => privateIn(v, at ? `${at}.${k}` : k)) : [];
}
