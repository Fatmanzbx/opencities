// Where the two aerial photos of the digs lie (GUGiK orthophoto of 27 April 2025), turned to run along the square.
const TURN = Math.atan2(18, 73), BOX = [[16.823, 111.307, 129.251, 286.491], [35.487, 102.988, -15.682, 65.42]];
/** A point in meters from the map's center, as a spot on photo 0 (north) or 1 (south). */
export const to = ([x, y], i) => { const u = x * Math.cos(TURN) + y * Math.sin(TURN), v = y * Math.cos(TURN) - x * Math.sin(TURN), [a, b, c, d] = BOX[i]; return [(u - a) / (b - a), (d - v) / (d - c)]; };
