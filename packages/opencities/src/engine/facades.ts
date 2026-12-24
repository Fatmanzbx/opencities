import * as THREE from "three";
import { FACADE } from "./shaders.ts";

/** Turns a flat list of half meters into points in meters. */
export const pairs = (flat: number[]) => {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push(new THREE.Vector2(flat[i] / 2, flat[i + 1] / 2));
  return out;
};

/** Meters between windows on each kind of facade. */
export const BAY = [3.4, 1.9, 4.2, 2.8, 3, 3];
/** Picks a likely facade. Towers are mostly glass or tall piers, small buildings mostly separate windows. */
export function facadeOf(height: number, roll: number, share = 1) {
  const [glass, piers, ribbon] = height > 60 ? [0.42, 0.74, 0.9] : height > 18 ? [0.14, 0.32, 0.55] : [0.03, 0.08, 0.2];
  // `share` is how common glass is in this city, where 1 is typical. The rest is split among the other facades as usual.
  if (share !== 1) roll = roll < glass * share ? 0 : glass + ((roll - glass * share) / (1 - glass * share)) * (1 - glass);
  return roll < glass ? FACADE.glass : roll < piers ? FACADE.piers : roll < ribbon ? FACADE.ribbon : FACADE.punched;
}
/** The same number from 0 to 1 every time for one building. */
export const rollOf = (index: number, salt: number) => { const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };
