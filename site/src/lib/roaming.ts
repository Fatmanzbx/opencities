import type { Listed } from "./brand.ts";

/** A bridge can lie outside both city maps. Only return a city that can show the player. */
export function cityAt(places: Listed[], region: string, [lat, lon]: [number, number]) {
  let best: Listed | undefined, nearest = Infinity;
  for (const place of places) {
    if (place.roam !== region || !place.reach) continue;
    const [a, b] = place.center, dx = (lon - b) * 111320 * Math.cos(a * Math.PI / 180), dz = (lat - a) * 111320;
    const distance = Math.hypot(dx, dz);
    if (Math.max(Math.abs(dx), Math.abs(dz)) <= place.reach && distance < nearest) { nearest = distance; best = place; }
  }
  return best;
}

/** The first survey owns overlapping buildings, regardless of catalog sort or where a walk started. */
export function buildingCity(members: Listed[], [lat, lon]: [number, number]) {
  let owner: Listed | undefined;
  for (const member of members) {
    if (!member.survey) continue;
    const [west, south, east, north] = member.survey.bounds;
    if (lon >= west && lon <= east && lat >= south && lat <= north &&
        member.survey.order < (owner?.survey?.order ?? Infinity)) owner = member;
  }
  return owner;
}
