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

/** The number in PostHog's answer, or null for anything else. */
export function totalFrom(answer: unknown) {
  const n = (answer as { results?: unknown[][] } | null)?.results?.[0]?.[0];
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : null;
}
/** Rounded down to whole hundreds, because it is an estimate. Under a hundred there is nothing to say yet. */
export const roundedDown = (total: unknown) => typeof total === "number" && total >= 100 ? Math.floor(total / 100) * 100 : null;
/** The digits a flap turns through to reach its own. All but the first go around once more, so the board settles from left to right. */
export const stepsTo = (from: number, to: number, place: number) => Array.from({ length: ((to - from + 10) % 10) + (place ? 10 : 0) }, (_, i) => (from + i + 1) % 10);
