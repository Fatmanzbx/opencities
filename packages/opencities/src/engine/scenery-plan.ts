import { DETAIL_GRID } from "./scenery-format.mjs";
import type { Scenery } from "./scenery.ts";

/** Older maps and malformed manifests use the original trees and photos. Validate before allocating the lookup or building any URL. */
export function sceneryPlan(plan: Scenery | undefined, photos: boolean): Scenery | undefined {
  if (!plan || typeof plan.made !== "string" || !/^[a-f0-9]{16}$/.test(plan.made)) return;
  const { trees, photos: grids } = plan;
  if (photos ? !Array.isArray(grids) || grids.length !== 3 || !grids.every((n) => Number.isInteger(n) && n > 0 && n <= 32) : grids !== null) return;
  if (plan.detail !== undefined && (!grids || !Array.isArray(plan.detail) || plan.detail.length > DETAIL_GRID ** 2 ||
      !plan.detail.every(i => Number.isInteger(i) && i >= 0 && i < DETAIL_GRID ** 2))) return;
  if (!trees || typeof trees !== "object" || Array.isArray(trees)) return;
  // Four cells can touch the player at a corner. With an 8x working allowance they must fit together in the 9 MiB mobile budget.
  for (const [key, size] of Object.entries(trees)) {
    if (!/^tree_-?\d{1,3}_-?\d{1,3}$/.test(key) || !Number.isInteger(size) || size <= 0 || size % 6 || size > 256 * 1024) return;
  }
  return plan;
}
