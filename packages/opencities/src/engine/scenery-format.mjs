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
