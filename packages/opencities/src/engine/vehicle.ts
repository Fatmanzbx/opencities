export type VehiclePose = {
  at: [lat: number, lon: number];
  /** Degrees clockwise from north. */
  heading: number;
  /** Absolute elevation in scene meters. */
  height: number;
  /** Signed rise over run, positive uphill. */
  slope: number;
  speed: number;
  wheel: number;
  dt: number;
};

type Vector = [number, number, number];

/** Project a shared vehicle pose without snapping to the map's stored coordinate grid. */
export function vehicleFrame(center: [number, number], pose: VehiclePose) {
  const raw = pose.at[1] - center[1], east = raw > 180 ? raw - 360 : raw < -180 ? raw + 360 : raw;
  const x = east * Math.cos(center[0] * Math.PI / 180) * 111_320, y = pose.height, z = (center[0] - pose.at[0]) * 111_320;
  const compass = pose.heading * Math.PI / 180, fx = Math.sin(compass), fz = -Math.cos(compass);
  const back = 6.5, ahead = 2.8;
  // Follow the grade so the eye stays above the road in a tunnel or beneath another deck.
  const eye: Vector = [x - back * fx, y + 2.5 - back * pose.slope, z - back * fz];
  const look: Vector = [x + ahead * fx, y + 0.75 + ahead * pose.slope, z + ahead * fz];
  return { x, y, z, eye, look, heading: Math.PI - compass, slope: Math.atan(pose.slope), facing: -compass + (pose.speed < 0 ? Math.PI : 0) };
}
