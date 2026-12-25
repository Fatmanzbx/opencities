// Heights in a map count from its own zero. Maps can only join when it is known how high that zero is.

/**
 * How many meters above the sea a map's zero is. `low` comes with the ground heights. A map without it says so in `elevation` in its place.json.
 * @param {{ low?: number } | null | undefined} hills
 * @param {{ elevation?: number }} place
 * @returns {number}
 */
export const zeroOf = (hills, place) => hills?.low ?? place.elevation ?? 0;
