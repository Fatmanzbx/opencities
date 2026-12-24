export type Spot = readonly [x: number, y: number];
/** What two fingers mean, from where each one started and where it is now. Null until they have moved enough to tell. */
export function meaning([a0, b0]: readonly Spot[], [a, b]: readonly Spot[]): "tilt" | "pinch" | null {
  const ax = a[0] - a0[0], ay = a[1] - a0[1], bx = b[0] - b0[0], by = b[1] - b0[1], far = Math.hypot(ax, ay), near = Math.hypot(bx, by);
  // Both fingers moving up, or both down, tilt the view.
  if (Math.min(far, near) >= 5) return ay * by > 0 && Math.abs(ay) > Math.abs(ax) && Math.abs(by) > Math.abs(bx) ? "tilt" : "pinch";
  // One finger that stays put while the other moves is a pinch or a twist.
  return Math.max(far, near) >= 22 ? "pinch" : null;
}
