import type { Landmark } from "opencities/engine";

/** What someone has visited, by place and landmark. It stays in their browser and is never sent anywhere. */
export type Progress = Record<string, { seen: Record<string, { /** They were in the air when they clicked it. */ flew?: true }>; /** They finished the tour once. The stamp stays when they start it again. */ done?: true; /** They set off on the tour, which is counted once. */ begun?: true }>;
export const TOUR = "opencities-tour";
type Stop = Pick<Landmark, "id" | "also">;

/** The stop a map id belongs to. Some landmarks are several buildings, such as the towers of Marina Bay Sands. */
export const stopOf = <S extends Stop>(stops: S[] | undefined, id: string) => stops?.find((s) => s.id === id || s.also?.includes(id));
/** Whether a place's stamp is earned, also while someone takes its tour again. */
export const earned = (p: Progress, place: string, stops: Stop[]) => Boolean(p[place]?.done) || (stops.length > 0 && seenOf(p, place, stops).length === stops.length);
export const seenOf = (p: Progress, place: string, stops: Stop[] = []) => stops.filter((s) => p[place]?.seen[s.id]).map((s) => s.id);
/** What a landmark is called in a language, or as it is on the map. */
export const landmarkIn = (l: Landmark, language: string) => l.names?.[language] ?? l.name;
/** The first stop still to see, going on from the one just visited. */
export const nextOf = <S extends Stop>(p: Progress, place: string, stops: S[] = [], after?: string) => { const i = stops.findIndex((s) => s.id === after) + 1; return [...stops.slice(i), ...stops.slice(0, i)].find((s) => !p[place]?.seen[s.id]); };

/** Checks off a landmark. Coming back by air adds the stamp, and the tour is finished only once. */
export function visit(p: Progress, place: string, stops: Stop[], id: string, flew: boolean) {
  const stop = stopOf(stops, id);
  if (!stop) return null;
  const was = p[place]?.seen[stop.id], seen = { ...p[place]?.seen, [stop.id]: was?.flew || flew ? { flew: true as const } : {} };
  const all = stops.every((s) => seen[s.id]), finished = all && !p[place]?.done;
  return { stop: stop.id, fresh: !was, stamped: flew && !was?.flew, finished, progress: { ...p, [place]: { seen, ...((all || p[place]?.done) && { done: true as const }), begun: true as const } } satisfies Progress };
}

type Store = Pick<Storage, "getItem" | "setItem">;
const real = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Reads what is saved. Anything damaged is left out. */
export function parse(text: string | null): Progress {
  let all: unknown;
  try { all = JSON.parse(text ?? "{}"); } catch { return {}; }
  if (!real(all)) return {};
  return Object.fromEntries(Object.entries(all).flatMap(([place, p]) => (real(p) && real(p.seen) ? [[place, { seen: Object.fromEntries(Object.entries(p.seen).map(([id, s]) => [id, real(s) && s.flew ? { flew: true as const } : {}])), ...(p.done ? { done: true as const } : {}), ...(p.begun ? { begun: true as const } : {}) }]] : [])));
}
/** Keeps progress in the browser, or only until the page closes when storage is blocked. */
export function keeper(store: () => Store) {
  let now: Progress = {}, text: string | null | undefined;
  const listeners = new Set<() => void>();
  const save = (to: Progress) => { now = to; try { const t = JSON.stringify(now); store().setItem(TOUR, t); text = t; } catch { /* storage is blocked or full */ } listeners.forEach((f) => f()); };
  const read = () => { try { const t = store().getItem(TOUR); if (t !== text) { text = t; now = parse(t); } } catch { /* storage is blocked */ } return now; };
  return {
    read,
    listen(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
    /** Another tab changed it. */
    changed() { listeners.forEach((f) => f()); },
    /** Read again first, so two tabs never erase each other's visits. */
    visit(place: string, stops: Stop[], id: string, flew: boolean) {
      const got = visit(read(), place, stops, id, flew);
      if (!got || !(got.fresh || got.stamped || got.finished)) return got;
      save(got.progress);
      return got;
    },
    /** Starts a tour over. A stamp someone earned stays. */
    again(place: string, stops: Stop[]) {
      const p = read();
      if (p[place]) save({ ...p, [place]: { ...p[place], seen: {}, ...(earned(p, place, stops) && { done: true as const }) } });
    },
    /** Forgets every visit and stamp. */
    clear() { save({}); },
    /** Someone sets off on a tour. True only the first time in each place. */
    begin(place: string) {
      const p = read();
      if (p[place]?.begun) return false;
      save({ ...p, [place]: { ...p[place], seen: p[place]?.seen ?? {}, begun: true } });
      return true;
    },
  };
}

/** Where the badge of a place is, as a page and as a picture. English has the short address. */
export const badgeOf = (language: string, place: string) => { const path = `${language === "en" ? "" : `${language}/`}${place}`; return { page: `/tours/${path}`, image: `/badges/${path}.jpg` }; };
/** Splits the end of those addresses into the language and the place. */
export function readBadge(path: string[], languages: readonly string[]) {
  const [language, ...rest] = path.length === 3 ? path : ["en", ...path];
  return rest.length === 2 && languages.includes(language) && !(path.length === 3 && language === "en") ? { language, id: rest.join("/") } : null;
}
