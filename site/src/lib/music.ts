/** Places with a tune of their own, in the music store as `/music/places/us-chicago.m4a`. Any other place starts with the shared tracks. */
export const THEMES = ["us/new-york", "us/chicago", "us/san-francisco", "us/washington", "us/scottsdale", "us/boston", "us/hanover", "us/philadelphia", "us/seattle", "us/yosemite", "hk/hong-kong", "gb/london", "fr/paris", "br/rio-de-janeiro", "sg/singapore", "au/sydney", "jp/tokyo", "ca/vancouver", "np/sagarmatha-everest", "nz/fiordland", "jp/mount-fuji", "mx/mexico-city", "pl/warsaw", "us/oakland", "us/camden", "kz/astana", "in/mumbai", "ar/bariloche", "de/dusseldorf", "fi/turku", "il/tel-aviv", "il/kfar-saba", "np/itahari", "us/honolulu", "br/recife", "pt/lisbon", "ae/dubai", "us/pittsburgh", "us/grand-canyon", "iq/baghdad", "iq/karbala", "it/rome"];
/** Tunes that were replaced, and which version plays now. Browsers keep a tune for a year, so a new one needs a new name: `us-scottsdale-2.m4a`. */
const VERSIONS: Record<string, number> = { "us/scottsdale": 2, "gb/london": 2 };
/** Tracks for everywhere, each with a different rhythm. */
export const SHARED = ["late-night-city", "bossa-nova", "solo-piano", "rooftop-house", "jazz-waltz", "dub-jazz", "cool-swing", "midnight-no-drums", "latin-bolero", "slow-soul", "foggy-violin"];

/** One round of music for a place: its own tune first, then the shared tracks in a random order. */
export function roundOf(place: string, random: () => number = Math.random) {
  const rest = [...SHARED];
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [...(THEMES.includes(place) ? [`places/${place.replace("/", "-")}${VERSIONS[place] ? `-${VERSIONS[place]}` : ""}`] : []), ...rest];
}

/** Why a stretch of listening ended. `left` is a hidden or closed tab, and the same track may go on later. */
export type End = "finished" | "skipped" | "turned off" | "changed place" | "left" | "failed";
/** Adds up how long each track is heard. Every second is told once, and a stretch under a second not at all. `at` is how far into the track the player is. */
export function listening(tell: (heard: { place: string; track: string; seconds: number; ended: End }) => void) {
  let now: { place: string; track: string; from: number } | null = null;
  return {
    start: (place: string, track: string) => { now = { place, track, from: 0 }; },
    stop: (at: number, ended: End) => {
      const seconds = now ? Math.round(at - now.from) : 0;
      if (!now || !(seconds >= 1)) return;
      now.from = at;
      tell({ place: now.place, track: now.track, seconds, ended });
    },
  };
}
