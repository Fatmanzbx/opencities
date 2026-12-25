// How the shared map is stored. The tool that makes the tiles and the viewer that draws them both read this file.
//
// Every tile is on the standard web map grid, so it belongs to a spot on Earth and not to a city.
// A full tile holds everything. The simple tiles above it each cover 4 by 4 of the ones below, show less, and name them,
// so nobody ever downloads a list of the whole world.

/** The zoom of the tiles that hold everything. At 40 degrees north they are about 940 meters wide. */
export const FULL = 15;
/** The zooms of the simple tiles, nearest first. `root.json` lists the last ones. Add 9 when there are thousands of those. */
export const SIMPLE = [13, 11];
/** How many smaller tiles fit along one side of a simple tile. */
export const ACROSS = 4;
/** Positions count from the southwest corner of a tile, and this many steps cross it. */
export const UNITS = 8192;
/** Ground heights: this many squares cross a tile, with one more on every side so slopes and buildings go on over the edge. */
export const CELLS = 32;
/** Photos and painted ground also reach this much further on every side, as a share of the tile. */
export const PAD = 1 / CELLS;

/** @param {number} zoom @param {number} x @param {number} y */
export const keyOf = (zoom, x, y) => `${zoom}_${x}_${y}`;

/** West, south, east and north of a tile, in degrees. @param {number} zoom @param {number} x @param {number} y @returns {[number, number, number, number]} */
export function boxOf(zoom, x, y) {
  const n = 2 ** zoom, lat = (/** @type {number} */ row) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / n))) * 180) / Math.PI;
  return [(x / n) * 360 - 180, lat(y + 1), ((x + 1) / n) * 360 - 180, lat(y)];
}
