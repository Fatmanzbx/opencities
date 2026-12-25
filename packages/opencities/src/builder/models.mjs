// Landmarks contributed as small 3D models, which take the place of their plain blocks.
import { inside } from "./geo.mjs";

/** Corners as [east, up, north] in decimeters from the model's own spot on the street. */
export const cornersOf = ({ corners }) => { const at = [0, 0, 0], out = []; for (let i = 0; i < corners.length; i += 3) out.push([0, 1, 2].map((j) => (at[j] += corners[i + j]))); return out; };

/** Every map id the models stand in for. A model of one wing leaves the rest of its building. */
export const replacedBy = (models) => new Set(models.flatMap((m) => [...(m.partly ? [] : [m.building]), ...(m.replaces ?? [])]));

/** Where a model's own spot is from the map's center, in decimeters east and north. */
const spotOf = (m, center) => [(m.at[1] - center[1]) * 1113200 * Math.cos((center[0] * Math.PI) / 180), (m.at[0] - center[0]) * 1113200];

/** Whether a model covers a point, given in half meters from the map's center. Paving and railings don't count. */
export function coverOf(m, center) {
  const [east, north] = spotOf(m, center), c = cornersOf(m), flat = ([x, , y]) => [(x + east) / 5, (y + north) / 5], tops = [];
  for (const [, , ...f] of m.faces) for (let i = 0; i < f.length; i += 3) { const t = [c[f[i]], c[f[i + 1]], c[f[i + 2]]]; if (Math.max(...t.map((q) => q[1])) > 40) tops.push(t.map(flat)); }
  return (q) => tops.some((t) => inside(q, t));
}

/** A model of a bridge says how high its road is and where it ends, so the map's own road runs level across it. */
export const roadsOver = (models) => models.filter((m) => m.road && !m.road.along).map(({ road }) => ({ whole: true, deck: road.height, width: road.width, towers: road.ends.map((at) => ({ at })) }));

/** Runs `found` on the pieces of the measured lines under a point in meters from the map's center, for the models of bridges that bring one along. Only a point within the bridge's own width counts, so a road beside it is left alone. */
const onLines = (models, p, found) => {
  const flat = ([lat, lon]) => p.to({ lat, lon }).map((v) => v / 2), lines = models.filter((m) => m.road?.along).map(({ road }) => {
    let s = 0;
    const line = road.along.map((q, i, all) => { const [x, y] = flat(q), [a, b] = flat(all[i - 1] ?? q); return [x, y, q[2], (s += Math.hypot(x - a, y - b))]; });
    const nearest = (x, y, most = Infinity) => {
      let best;
      for (let i = 0; i + 1 < line.length; i++) {
        const [ax, ay, az, as] = line[i], [bx, by, bz, bs] = line[i + 1], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), off = Math.hypot(ax + dx * t - x, ay + dy * t - y);
        if (off <= most && !(off >= best?.off)) best = { off, up: az + (bz - az) * t, at: as + (bs - as) * t };
      }
      return best;
    };
    const ends = road.ends.map((q) => nearest(...flat(q)).at);
    return { nearest, most: road.width / 2, from: Math.min(...ends), to: Math.max(...ends) };
  });
  return lines.length ? (x, y) => { for (const l of lines) { const n = l.nearest(x, y, l.most); if (n) return found(n, l); } } : undefined;
};
/** Measured road heights that models of bridges bring along, for `levels`: the height at a point, or undefined away from those bridges. */
export const heightsAlong = (models, p) => onLines(models, p, (n) => n.up);
/** Whether a model of a bridge already holds up the road at a point with its own piers, for `layOut`. Beyond the model's two ends, the map's own posts stay. */
export const heldBy = (models, p) => onLines(models, p, (n, l) => n.at > l.from && n.at < l.to);

/** Whether a road is drawn. Tunnels aren't, except where a road runs through the towers of a contributed bridge. `known` comes from knownBridges. */
export const isOpen = (way, known, p) => !way.tags.tunnel || (way.tags.tunnel === "building_passage" && known.some((b) => b.whole && way.geometry.every((q) => q && b.near(p.to(q).map((v) => v / 2)))));

/** A contributed model as the viewer draws it: counted from the map's center and standing on its ground. `ground` takes a point in half meters and gives meters. */
export function placeModel(m, center, ground) {
  const [east, north] = spotOf(m, center), spot = [east / 5, north / 5];
  // A bridge's own road lies just under the map's, so the two never flicker.
  const foot = Math.round(10 * (m.road ? m.road.height - 0.2 : ground(spot))), last = [0, 0, 0], all = cornersOf(m), low = m.road ? all.reduce((l, c) => Math.min(l, c[1]), 0) + 3 : 3;
  const corners = all.flatMap(([x, up, y]) => {
    const px = Math.round(x + east), py = Math.round(y + north);
    // The lowest corners reach down to the ground under them, so nothing floats on a slope.
    const z = up <= low ? Math.min(foot + up, Math.round(10 * ground([px / 5, py / 5])) - 3) : foot + up;
    return [px, z, py].map((v, j) => { const d = v - last[j]; last[j] = v; return d; });
  });
  return { name: m.id, id: m.building, ...(m.near && { near: [Math.round(east), Math.round(north)] }), ...(m.road && { open: true }), foot, corners, faces: m.faces };
}
