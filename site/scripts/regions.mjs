// Region files declare adjacency. Their order also resolves conflicting surveys in an overlap.
const METERS = 111320;
const east = lat => METERS * Math.cos(lat * Math.PI / 180);
export const extent = ({center: [lat, lon], reach}) => [lon - reach / east(lat), lat - reach / METERS, lon + reach / east(lat), lat + reach / METERS];

export function survey(place, clip) {
  const full = extent(place);
  return clip ? clip.map((v, i) => v ?? full[i]) : full;
}

export function regionMembers(regions) {
  const members = new Map();
  for (const {id, cities, connectors = [], tunnels = [], bounds = {}} of regions) {
    if (!/^[a-z0-9-]+$/.test(id) || cities.length < 2) throw new Error("Invalid region or missing cities");
    for (const {folder} of connectors) if (!/^[a-z0-9-]+(\/[a-z0-9-]+)+$/.test(folder)) throw new Error("Invalid connector path");
    if (Object.keys(bounds).some(key => !cities.includes(key))) throw new Error("Unknown survey bounds");
    for (const {from, to, levels, width} of tunnels) {
      if (![from, to].every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) ||
          (from[0] === to[0] && from[1] === to[1]) || !Number.isFinite(width) || width <= 0 ||
          !Array.isArray(levels) || !levels.length || !levels.every(Number.isFinite)) throw new Error("Invalid tunnel");
    }
    for (const city of cities) {
      if (!/^[a-z]{2}\/[a-z0-9-]+$/.test(city)) throw new Error("Invalid city path");
      if (members.has(city)) throw new Error(city + " already belongs to a region");
      members.set(city, id);
    }
  }
  return members;
}

export function frameFor(sources) {
  const boxes = sources.map(({place, bounds = extent(place)}) => {
    const full = extent(place);
    if (bounds.length !== 4 || !bounds.every(Number.isFinite) || bounds[0] >= bounds[2] || bounds[1] >= bounds[3] ||
        bounds.some((v,i) => i < 2 ? v < full[i] : v > full[i])) throw new Error("Invalid region coverage for " + place.id);
    return bounds;
  });
  const joined = new Set([boxes[0]]);
  for (const a of joined) for (const b of boxes) {
    if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) joined.add(b);
  }
  if (joined.size !== boxes.length) throw new Error("Region needs overlapping coverage");
  const [w,s,e,n] = [0,1,2,3].map(i => (i < 2 ? Math.min : Math.max)(...boxes.map(b => b[i])));
  const center = [(s + n) / 2, (w + e) / 2];
  const reach = Math.ceil(Math.max((e - w) * east(center[0]), (n - s) * METERS) / 200) * 100;
  // Half-meter tree coordinates are Int16. A larger network needs multiple regions.
  if (reach > 16000) throw new Error("Region exceeds the tree coordinate range");
  return {center, reach, low: Math.min(...sources.map(s => s.scene.hills?.low ?? 0))};
}
