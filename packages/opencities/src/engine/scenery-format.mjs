export const TREE_CELL = 400;
export const PHOTO_SIZE = 256;
export const PHOTO_PAD = 2;
export const PHOTO_ATLAS_GRID = 4;
export const PHOTO_BANDS = ["near", "mid", "far"];

/** A streamed tree's variation, determined by its half-meter coordinates and stored as a GPU float. */
export const treeVariation = (east, north) => {
  const seed = (Math.imul(east, 73856093) ^ Math.imul(north, 19349663)) >>> 0;
  return Math.fround((seed * 0.137) % 1);
};

/** One meter per pixel on a centered 32.768 km grid. Only downtown cells are built. */
export const DETAIL_GRID = 128;

/** Resolve the original map's implicit bridge color before clipping or reprojecting it. */
export function deckColor(deck, colors, index) {
  if (colors) return colors[index] ?? "";
  // Legacy Golden Gate survey in local half-meter east/north coordinates.
  for (let i = 1; i < deck.length; i += 3) {
    if (deck[i] < -8800 && deck[i + 1] > 2600 && deck[i + 1] < 5400) return "#b5452f";
  }
  return "";
}
