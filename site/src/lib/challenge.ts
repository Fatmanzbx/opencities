/** A month of building together. For a new one, change the id, the days and the goal. */
export const CHALLENGE = { id: "2026-12", start: "2026-12-23", end: "2027-01-21", goal: 20 };
export type Challenge = typeof CHALLENGE;

/** How it is going on a day such as "2026-12-24", or null when none is running. Places count from the day they were added. */
export function progress(places: { added?: string }[], today: string, { start, end, goal }: Challenge = CHALLENGE) {
  if (today < start || today > end) return null;
  const built = places.filter((p) => p.added && p.added >= start && p.added <= end).length;
  return { built, goal, left: Math.max(0, goal - built), done: built >= goal };
}
/** Today where the visitor is, written like the dates above. */
export const dayOf = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
