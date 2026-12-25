type Point = [lat: number, lon: number];
export type Coverage = [west: number, north: number, east: number, south: number][];

export function geographic([lat, lon]: Point, x: number, z: number): Point {
  return [lat - z / 111320, lon + x / (111320 * Math.cos(lat * Math.PI / 180))];
}

/** Avoid the empty corners of the square enclosing a chain of cities. */
export function coverageOf(boxes: Coverage) {
  const contains = (x: number, z: number) => boxes.some(([west, north, east, south]) => x >= west && x <= east && z >= north && z <= south);
  // A street snap or a collision can put the player over an edge even while stopped.
  function confine(at: { x: number; z: number }) {
    if (contains(at.x, at.z)) return false;
    let best = Infinity, x = at.x, z = at.z;
    for (const [west, north, east, south] of boxes) {
      const px = Math.max(west, Math.min(east, at.x)), pz = Math.max(north, Math.min(south, at.z));
      const distance = (px - at.x) ** 2 + (pz - at.z) ** 2;
      if (distance < best) { best = distance; x = px; z = pz; }
    }
    at.x = x;
    at.z = z;
    return true;
  }
  return { contains, confine };
}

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

/** Include the player and every city, leaving room for the map controls and labels. */
export function overview(points: { x: number; z: number }[], width: number, height: number) {
  const xs = points.map(p => p.x), zs = points.map(p => p.z);
  const w = Math.min(...xs), e = Math.max(...xs), n = Math.min(...zs), s = Math.max(...zs);
  return { x: (w + e) / 2, z: (s + n) / 2, per: Math.max(4, (e - w) / Math.max(120, width - 150), (s - n) / Math.max(120, height - 180)) };
}
