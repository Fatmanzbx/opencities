/** Tunnel endpoints are [east, south, elevation] in local meters. Each level offsets the same grade. */
export type Tunnel = { from: [number, number, number]; to: [number, number, number]; levels: number[]; width: number };
export const CLEARANCE = 7;
export const APPROACH = 75;

export function tunnelLevel(tunnels: Tunnel[], x: number, y: number, z: number, approach = APPROACH) {
  for (const { from: a, to: b, width, levels } of tunnels) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    const along = ((x - a[0]) * dx + (z - a[1]) * dz) / length;
    if (along < -approach || along > length + approach || Math.abs((x - a[0]) * dz - (z - a[1]) * dx) > width * length / 2) continue;
    for (const offset of levels) {
      const floor = a[2] + (b[2] - a[2]) * along / length + offset;
      if (y >= floor - 1 && y < floor + CLEARANCE) return floor;
    }
  }
  return null;
}

export function openings(tunnels: Tunnel[]) {
  return tunnels.flatMap(({ from, to, levels, width }) => levels.map((level) => ({
    from: [from[0], from[1], from[2] + level] as const,
    to: [to[0], to[1], to[2] + level] as const,
    width,
  })));
}
