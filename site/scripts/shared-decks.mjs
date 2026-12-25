// A deck is a width in meters, then east, north and height in half meters.
// Match a straight stretch by position and height, never by a generated road number.
function matches(deck, a, b) {
  if (deck[0] < 2) return []; // cable
  const [dx, dy, dh] = b.map((v, i) => v - a[i]), length = Math.hypot(dx, dy);
  const points = [];
  for (let i = 1; i < deck.length; i += 3) {
    const x = deck[i] - a[0], y = deck[i + 1] - a[1], t = (dx * x + dy * y) / length ** 2;
    points.push({ i, t, across: (dx * y - dy * x) / length, above: deck[i + 2] - a[2] - t * dh });
  }
  // Within two meters of the centerline and four of its estimated elevation.
  // Check both ends and every point between, so we never cut across a bend.
  const near = ({ across, above }) => Math.abs(across) <= 4 && Math.abs(above) <= 8;
  const at = (p, q, t) => {
    const mix = (k) => p[k] + (q[k] - p[k]) * (t - p.t) / (q.t - p.t);
    return near({ across: mix("across"), above: mix("above") });
  };
  const found = [];
  for (const line of [points, points.toReversed()]) {
    for (let j = 1; j < line.length; j++) {
      const first = line[j - 1], next = line[j];
      if (first.t >= 0 || next.t < 0 || !at(first, next, 0)) continue;
      let k = j;
      while (k < line.length && line[k].t <= 1 && line[k].t > line[k - 1].t && near(line[k])) k++;
      if (k === line.length || line[k].t <= 1 || !at(line[k - 1], line[k], 1)) continue;
      const last = line[k], forward = first.i < last.i;
      found.push(() => {
        // A short join to the old road can turn a small correction into a step.
        const steep = ([x, y, h], [u, v, z]) => Math.abs(z - h) > 0.1 * Math.hypot(u - x, v - y);
        if (steep(deck.slice(first.i, first.i + 3), a) || steep(a, b) || steep(b, deck.slice(last.i, last.i + 3))) {
          throw new Error(`Shared deck or approach too steep (over 10%) near ${a}`);
        }
        deck.splice(Math.min(first.i, last.i) + 3, Math.abs(first.i - last.i) - 3, ...(forward ? a : b), ...(forward ? b : a));
      });
    }
  }
  return found;
}

const valid = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && Math.abs(p[0]) < 90 && Math.abs(p[1]) <= 180;

/** `zero` is how many meters above the sea the scene's own zero is. */
export function shareDecks(id, scene, flat, spans, zero = scene.hills?.low ?? 0) {
  const project = (p) => [...flat(p), (p[2] - zero) * 2];
  let changed = false;
  for (const { places, from, to } of spans) {
    if (!places.includes(id)) continue;
    if (!valid(from) || !valid(to) || (from[0] === to[0] && from[1] === to[1])) throw new Error(`Invalid shared deck in ${id}`);
    const a = project(from), b = project(to);
    const roads = (scene.decks ?? []).flatMap((deck) => matches(deck, a, b));
    if (roads.length !== 1) throw new Error(`${id}: expected one deck from ${from} to ${to}, found ${roads.length}`);
    roads[0]();
    changed = true;
  }
  return changed;
}
