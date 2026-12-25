// Photos for the shared map: each tile takes its picture from whichever place has the sharper one there.
import sharp from "sharp";

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cubic = (x) => { const a = Math.abs(x); return a < 1 ? 1.5 * a ** 3 - 2.5 * a ** 2 + 1 : a < 2 ? -0.5 * a ** 3 + 2.5 * a ** 2 - 4 * a + 2 : 0; };

/** For each of `count` pixels between a and b: the pixels of the source it is made of, and how much of each. */
function taps(count, a, b, size) {
  const step = (b - a) / count, wide = Math.max(1, Math.abs(step));
  return Array.from({ length: count }, (_, i) => {
    const middle = a + (i + 0.5) * step - 0.5, from = Math.ceil(middle - 2 * wide), to = Math.floor(middle + 2 * wide), at = [], share = [];
    for (let k = from; k <= to; k++) { at.push(Math.min(size - 1, Math.max(0, k))); share.push(cubic((k - middle) / wide)); }
    const sum = share.reduce((n, s) => n + s, 0);
    return { at, share: share.map((s) => s / sum) };
  });
}

/** Part of a picture at another size, first along the rows and then down the columns. */
function resample({ data, size }, [left, top, right, bottom], px) {
  const cols = taps(px, left, right, size), rows = taps(px, top, bottom, size), first = Math.min(...rows.map((r) => r.at[0])), last = Math.max(...rows.map((r) => r.at.at(-1)));
  const half = new Float32Array((last - first + 1) * px * 3), out = new Float32Array(px * px * 3);
  for (let y = first; y <= last; y++) for (let x = 0; x < px; x++) {
    const { at, share } = cols[x], to = ((y - first) * px + x) * 3;
    for (let k = 0; k < at.length; k++) { const from = (y * size + at[k]) * 3, s = share[k]; half[to] += data[from] * s; half[to + 1] += data[from + 1] * s; half[to + 2] += data[from + 2] * s; }
  }
  for (let y = 0; y < px; y++) {
    const { at, share } = rows[y];
    for (let k = 0; k < at.length; k++) { let from = (at[k] - first) * px * 3, to = y * px * 3; const s = share[k]; for (let x = px * 3; x--; ) out[to++] += half[from++] * s; }
  }
  return out;
}

/** The photos of one place, widest first: half its width, its middle, and its pixels. */
export async function photosOf(place, folder) {
  if (!place.photos) return [];
  const wide = 111320 * Math.cos((place.center[0] * Math.PI) / 180), spot = (at) => (at ? [(at[1] - place.center[1]) * wide, (at[0] - place.center[0]) * 111320] : [0, 0]);
  return Promise.all([["far", 2, null], ["mid", 1, place.photoSpots?.mid], ["near", 0, place.photoSpots?.near]].map(async ([name, i, at]) => {
    const { data, info } = await sharp(`${folder}/${name}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return { half: place.photos[i], at: spot(at), data, size: info.width, fine: (2 * place.photos[i]) / info.width };
  }));
}
/** Where a sharper photo fades into the wider one, as the viewer has always done it. */
const FADE = [[0, 0], [0.86, 0.993], [0.833, 0.992]];

/** How many pixels wide a tile's photo should be: as many as its sharpest source has there, and no more. */
export function sizeFor(sources, box, most) {
  let fine = Infinity;
  for (const { place, photos } of sources) {
    const [w, s, e, n] = place.meters(box);
    photos.forEach((p, i) => { const r = p.half * (i ? FADE[i][1] : 1); if (w < p.at[0] + r && e > p.at[0] - r && s < p.at[1] + r && n > p.at[1] - r) fine = Math.min(fine, Math.max(p.fine, (e - w) / most)); });
  }
  if (!Number.isFinite(fine)) return 64;
  const [w, , e] = sources[0].place.meters(box);
  return Math.min(most, Math.max(256, Math.ceil((e - w) / fine / 64) * 64));
}

/** One picture for a box, from every place that covers it. Where two meet, the sharper one wins and the change is gradual. */
export function picture(sources, box, px) {
  const layers = sources.map(({ place, photos, gain }) => {
    const [w, s, e, n] = place.meters(box), over = photos.map((p, i) => {
      const r = p.half * (i ? FADE[i][1] : 1);
      if (!photos.length || (i && (w > p.at[0] + r || e < p.at[0] - r || s > p.at[1] + r || n < p.at[1] - r))) return null;
      const to = (v, at) => ((v - at + p.half) / (2 * p.half)) * p.size, down = (v, at) => ((at + p.half - v) / (2 * p.half)) * p.size;
      return resample(p, [to(w, p.at[0]), down(n, p.at[1]), to(e, p.at[0]), down(s, p.at[1])], px);
    });
    return { place, photos, gain, over, w, s, e, n };
  });
  const out = Buffer.alloc(px * px * 3), color = layers.map(() => [0, 0, 0]), score = layers.map(() => 0), deep = layers.map(() => 0);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const at = (y * px + x) * 3;
    layers.forEach(({ place, photos, over, w, s, e, n }, l) => {
      const east = w + ((x + 0.5) / px) * (e - w), north = n - ((y + 0.5) / px) * (n - s), c = color[l];
      let fine = 6;
      c[0] = c[1] = c[2] = 128;
      photos.forEach((p, i) => {
        if (!over[i]) return;
        const out = Math.max(Math.abs(east - p.at[0]), Math.abs(north - p.at[1])) / p.half, much = i ? 1 - smooth(FADE[i][0], FADE[i][1], out) : 1;
        if (!much) return;
        for (const k of [0, 1, 2]) c[k] += (over[i][at + k] - c[k]) * much;
        fine += (p.fine - fine) * much;
      });
      deep[l] = place.reach - Math.max(Math.abs(east), Math.abs(north));
      score[l] = photos.length ? Math.min(500, deep[l]) - 100 * fine : -1e6;
    });
    const some = deep.some((d) => d >= 0);
    let best = -Infinity, sum = 0;
    for (let l = 0; l < layers.length; l++) if (!some || deep[l] >= 0) best = Math.max(best, score[l]);
    const mixed = [0, 0, 0];
    for (let l = 0; l < layers.length; l++) {
      if (some && deep[l] < 0) continue;
      const share = Math.max(0, 1 - (best - score[l]) / 150);
      sum += share;
      for (const k of [0, 1, 2]) mixed[k] += color[l][k] * layers[l].gain[k] * share;
    }
    for (const k of [0, 1, 2]) out[at + k] = Math.min(255, Math.max(0, Math.round(mixed[k] / sum)));
  }
  return sharp(out, { raw: { width: px, height: px, channels: 3 } }).webp({ quality: 88 }).toBuffer();
}

/** How much lighter or darker each place's photos should be, so they match where they meet. Every place goes halfway toward its neighbors. */
export function matchColors(sources) {
  const mean = (s, box) => { const all = resample(s.photos[0], box, 48), sum = [0, 0, 0]; for (let i = 0; i < all.length; i++) sum[i % 3] += all[i]; return sum.map((v) => Math.max(1, v / (48 * 48))); };
  for (const own of sources) {
    const change = [0, 0, 0];
    let met = 0;
    for (const other of sources) {
      if (other === own || !own.photos.length || !other.photos.length) continue;
      const a = own.place.box, b = other.place.box, both = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
      if (both[0] >= both[2] || both[1] >= both[3]) continue;
      const inside = (s) => { const [w, so, e, n] = s.place.meters(both), p = s.photos[0], k = p.size / (2 * p.half); return [(w + p.half) * k, (p.half - n) * k, (e + p.half) * k, (p.half - so) * k]; };
      const mine = mean(own, inside(own)), theirs = mean(other, inside(other));
      for (const k of [0, 1, 2]) change[k] += Math.log(theirs[k] / mine[k]) / 2;
      met++;
    }
    own.gain = change.map((c) => Math.round(Math.exp(met ? c / met : 0) * 1000) / 1000);
  }
}
