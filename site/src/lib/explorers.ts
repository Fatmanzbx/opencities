/** Everything the site remembers in a browser starts with this. */
const OURS = "opencities-", NOTE = `${OURS}counted`;
type Store = Pick<Storage, "getItem" | "setItem" | "key" | "length">;

/** Whether this browser had been here before we counted explorers. Ask before the page saves anything. */
export function beenHere(store: () => Store) {
  try { const s = store(); return Array.from({ length: s.length }, (_, i) => s.key(i)).some((k) => k !== NOTE && k?.startsWith(OURS)); } catch { return false; /* storage is blocked */ }
}

/**
 * Whether to count this browser as a new explorer. It says yes once, and leaves a note that is the same for everyone.
 * Someone who had been here before gets the note without being counted, because the daily visits from before already include them.
 * Without a place for the note nobody is counted, or they would be counted on every visit.
 */
export function isNew(store: () => Store, before: boolean) {
  try { const s = store(); if (s.getItem(NOTE)) return false; s.setItem(NOTE, "1"); return !before && s.getItem(NOTE) === "1"; } catch { return false; /* storage is blocked */ }
}
