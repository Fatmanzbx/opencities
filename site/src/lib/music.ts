/** Places with a tune of their own, in the music store as `/music/places/us-chicago.m4a`. Any other place starts with the shared tracks. */
export const THEMES = ["us/new-york", "us/chicago", "us/san-francisco", "us/washington", "us/scottsdale", "us/boston", "us/hanover", "us/philadelphia", "us/seattle", "us/yosemite", "hk/hong-kong", "gb/london", "fr/paris", "br/rio-de-janeiro", "sg/singapore", "au/sydney", "jp/tokyo", "ca/vancouver", "np/sagarmatha-everest", "nz/fiordland", "jp/mount-fuji", "mx/mexico-city", "pl/warsaw", "us/oakland", "us/camden", "kz/astana", "in/mumbai", "ar/bariloche", "de/dusseldorf", "fi/turku", "il/tel-aviv", "il/kfar-saba"];
/** Tracks for everywhere, each with a different rhythm. */
export const SHARED = ["late-night-city", "bossa-nova", "solo-piano", "rooftop-house", "jazz-waltz", "dub-jazz", "cool-swing", "midnight-no-drums", "latin-bolero", "slow-soul"];

/** One round of music for a place: its own tune first, then the shared tracks in a random order. */
export function roundOf(place: string, random: () => number = Math.random) {
  const rest = [...SHARED];
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [...(THEMES.includes(place) ? [`places/${place.replace("/", "-")}`] : []), ...rest];
}
