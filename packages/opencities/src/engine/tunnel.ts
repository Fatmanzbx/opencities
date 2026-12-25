/** Tunnel endpoints are [east, south, elevation] in local meters. Each level offsets the same grade. */
export type Tunnel = { from: [number, number, number]; to: [number, number, number]; levels: number[]; width: number };
export const CLEARANCE = 7;
export const APPROACH = 75;
export const WALL_HALF = 0.2;

export function tunnelAt(tunnels: Tunnel[], x: number, y: number, z: number, approach = APPROACH, padding = 0) {
  for (const { from: a, to: b, width, levels } of tunnels) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!length) continue;
    const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
    const along = (x - a[0]) * dx + (z - a[1]) * dz, side = (x - a[0]) * dz - (z - a[1]) * dx, half = width / 2;
    if (along < -approach || along > length + approach || Math.abs(side) > half + padding) continue;
    for (const offset of levels) {
      const floor = a[2] + (b[2] - a[2]) * along / length + offset;
      if (y >= floor - 1 && y < floor + CLEARANCE) return { floor, along, side, half, length, dx, dz };
    }
  }
  return null;
}

export function tunnelLevel(tunnels: Tunnel[], x: number, y: number, z: number, approach = APPROACH) {
  return tunnelAt(tunnels, x, y, z, approach)?.floor ?? null;
}

export function openings(tunnels: Tunnel[]) {
  return tunnels.flatMap(({ from, to, levels, width }) => levels.map((level) => ({
    from: [from[0], from[1], from[2] + level] as const,
    to: [to[0], to[1], to[2] + level] as const,
    width,
  })));
}
