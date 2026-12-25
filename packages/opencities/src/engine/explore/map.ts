import type { SceneData } from "../build.ts";
import type { Solid } from "../pick.ts";

type Person = { at: { x: number; z: number }; facing: () => number; go: (x: number, z: number) => void; /** Goes to a spot on another map. */ leave?: (x: number, z: number, city?: string) => void };
/** A city someone can go on to, and where its middle is on this map. */
type Next = { id: string; name: string; x: number; y: number };
type Shape = { path: number[]; width: number; x0: number; y0: number; x1: number; y1: number };
export type SmallMap = ReturnType<typeof smallMap>;
const INK = { sea: "#a9cde4", land: "#efece5", green: "#c9e0b8", road: "#ffffff", edge: "#d3cec3", wall: "#d9d3c8", you: "#0b5cad", text: "#1d2a35" };
/** How many meters one point covers at most and at least, and how far past the edge the picture reaches. */
const FAR = 40, NEAR = 0.35, MARGIN = 0.3;

const shape = (flat: number[], width = 0, step = 2): Shape => {
  const path: number[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < flat.length; i += step) { const x = flat[i] / 2, y = -flat[i + 1] / 2; path.push(x, y); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { path, width, x0, y0, x1, y1 };
};

/** A flat map of the same city that follows someone around. A click on it takes them there. */
export function smallMap(canvas: HTMLCanvasElement, data: SceneData, solids: Solid[] | (() => Solid[]), nameOf: (id: string) => { name?: string; known: boolean }, reach: number, person: Person, /** Cities someone can go on to. */ next: Next[] = []) {
  const all = (list?: number[][]) => (list ?? []).map((l) => shape(l));
  const land = data.land.length && !data.inland ? all(data.land) : null, areas: [Shape[], string][] = [[all(data.green), INK.green], [all(data.water), INK.sea], [all(data.islands), INK.green], [all(data.piers), INK.land]];
  const roads = [...data.roads.map(([w, ...l]) => shape(l, w)), ...(data.decks ?? []).filter(([w]) => w >= 4).map(([w, ...l]) => shape(l, w, 3))].sort((a, b) => a.width - b.width);
  let current: Solid[] | null = null, walls: Shape[] = [];
  let names: { name: string; x: number; y: number; rank: number }[] = [];
  const changed = () => {
    const source = typeof solids === "function" ? solids() : solids;
    if (source === current) return false;
    current = source;
    walls = source.map((s) => shape(s.ring.flatMap((p) => [p.x * 2, p.y * 2])));
    // The best-known and tallest buildings get their names first.
    const tops = new Map<string, Solid>(), feet = new Map<string, number>();
    for (const s of source) feet.set(s.id, Math.min(feet.get(s.id) ?? Infinity, s.low));
    for (const s of source) if (s.id && (tops.get(s.id)?.high ?? -Infinity) < s.high) tops.set(s.id, s);
    names = [...tops.values()].flatMap((s) => { const { name, known } = nameOf(s.id); return name ? [{ name, x: (s.box.min.x + s.box.max.x) / 2, y: (s.box.min.z + s.box.max.z) / 2, rank: s.high - feet.get(s.id)! + (known ? 120 : 0) }] : []; }).sort((a, b) => b.rank - a.rank);
    return true;
  };

  const picture = document.createElement("canvas"), pen = picture.getContext("2d")!, out = canvas.getContext("2d")!;
  let per = 1.6, cx = person.at.x, cy = person.at.z, follow = true, labels = false, drawn = { x: NaN, y: NaN, per: 0, w: 0, h: 0 }, sharpAt = 0, frame = 0, last = "", px = person.at.x, pz = person.at.z;

  const paint = (w: number, h: number, ratio: number) => {
    const wide = w * (1 + 2 * MARGIN), high = h * (1 + 2 * MARGIN), x0 = cx - (wide / 2) * per, y0 = cy - (high / 2) * per, x1 = cx + (wide / 2) * per, y1 = cy + (high / 2) * per;
    picture.width = wide * ratio; picture.height = high * ratio;
    pen.setTransform(ratio / per, 0, 0, ratio / per, (-x0 * ratio) / per, (-y0 * ratio) / per);
    pen.lineJoin = pen.lineCap = "round";
    const seen = (s: Shape) => s.x1 > x0 && s.x0 < x1 && s.y1 > y0 && s.y0 < y1, trace = (s: Shape) => { pen.moveTo(s.path[0], s.path[1]); for (let i = 2; i < s.path.length; i += 2) pen.lineTo(s.path[i], s.path[i + 1]); };
    const fill = (list: Shape[], color: string) => { pen.fillStyle = color; for (const s of list) if (seen(s)) { pen.beginPath(); trace(s); pen.closePath(); pen.fill(); } };
    pen.fillStyle = land ? INK.sea : INK.land;
    pen.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (land) fill(land, INK.land);
    for (const [list, color] of areas) fill(list, color);
    // Far out, only the larger streets are drawn.
    const least = per > 14 ? 11 : per > 7 ? 9 : 0, shown = roads.filter((r) => r.width >= least && seen(r));
    for (const edge of per < 5 ? [true, false] : [false]) {
      pen.strokeStyle = edge ? INK.edge : per < 5 ? INK.road : "#fffdf8";
      for (const r of shown) { pen.lineWidth = Math.max(r.width, per * (per < 5 ? 1.6 : 0.8)) + (edge ? per * 1.6 : 0); pen.beginPath(); trace(r); pen.stroke(); }
    }
    if (per < 6) fill(walls, INK.wall);
    drawn = { x: cx, y: cy, per, w, h };
  };
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    // Walking on brings the map back to the person.
    if (Math.hypot(person.at.x - px, person.at.z - pz) > 0.5) { px = person.at.x; pz = person.at.z; follow = true; }
    if (follow && !fingers.size) { cx = person.at.x; cy = person.at.z; }
    const facing = person.facing(), state = [cx, cy, per, person.at.x, person.at.z, facing, w, h, labels].map((v) => (typeof v === "number" ? v.toFixed(2) : v)).join();
    const off = Math.max(Math.abs(cx - drawn.x) / per / w, Math.abs(cy - drawn.y) / per / h), resized = drawn.w !== w || drawn.h !== h;
    // While zooming, the last picture is stretched, and drawn again when it settles.
    const stale = changed() || resized || !(off < MARGIN * 0.9) || (drawn.per !== per && now > sharpAt);
    if (!stale && state === last) return;
    last = state;
    if (stale) paint(w, h, ratio);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    if (drawn.per !== per) last = "";
    const k = drawn.per / per, wide = w * (1 + 2 * MARGIN) * k, high = h * (1 + 2 * MARGIN) * k;
    out.setTransform(ratio, 0, 0, ratio, 0, 0);
    out.fillStyle = land ? INK.sea : INK.land;
    out.fillRect(0, 0, w, h);
    out.drawImage(picture, w / 2 + (drawn.x - cx) / per - wide / 2, h / 2 + (drawn.y - cy) / per - high / 2, wide, high);
    point(w, h);
    if (labels) label(w, h);
    // An arrow for the person, with a light cone where they look.
    out.save();
    out.translate(w / 2 + (person.at.x - cx) / per, h / 2 + (person.at.z - cy) / per);
    out.rotate(-facing);
    const cone = out.createRadialGradient(0, 0, 4, 0, 0, 46);
    cone.addColorStop(0, "rgba(11,92,173,.45)"); cone.addColorStop(1, "rgba(11,92,173,0)");
    out.fillStyle = cone; out.beginPath(); out.moveTo(0, 0); out.arc(0, 0, 46, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); out.fill();
    out.fillStyle = INK.you; out.strokeStyle = "#fff"; out.lineWidth = 2.5; out.lineJoin = "round";
    out.beginPath(); out.moveTo(0, -11); out.lineTo(8, 9); out.lineTo(0, 5); out.lineTo(-8, 9); out.closePath(); out.stroke(); out.fill();
    out.restore();
  };
  /** The way to the next city, at the edge of the map until its middle is in view. A click on it goes there. */
  let chips: { x: number; y: number; half: number; to: Next }[] = [];
  const point = (w: number, h: number) => {
    chips = [];
    // On a phone the corner map is too small for a name.
    if (!labels && w < 200) return;
    out.font = "600 13px system-ui, sans-serif"; out.textAlign = "center"; out.lineJoin = "round";
    for (const n of next) {
      const dx = (n.x - cx) / per, dy = (n.y - cy) / per, half = out.measureText(n.name).width / 2 + 14;
      const k = Math.min(1, (w / 2 - half - 24) / Math.abs(dx), (h / 2 - 60) / Math.abs(dy)), x = w / 2 + dx * k;
      let y = h / 2 + dy * k;
      // Never over the arrow of the person.
      if (!labels && Math.abs(x - w / 2) < half + 16 && Math.abs(y - h / 2) < 28) y = h - 22;
      chips.push({ x, y, half, to: n });
      out.save();
      out.fillStyle = INK.you; out.beginPath(); out.roundRect(x - half, y - 13, half * 2, 26, 13); out.fill();
      out.fillStyle = "#fff"; out.fillText(n.name, x, y + 4.5);
      if (k < 1) { out.translate(x, y); const way = Math.atan2(dy, dx), far = Math.min(half / Math.max(0.01, Math.abs(Math.cos(way))), 13 / Math.max(0.01, Math.abs(Math.sin(way)))) + 5; out.rotate(way); out.fillStyle = INK.you; out.beginPath(); out.moveTo(far + 9, 0); out.lineTo(far, -7); out.lineTo(far, 7); out.fill(); }
      out.restore();
    }
  };
  const label = (w: number, h: number) => {
    // Nothing is written over the arrow.
    const used: [number, number, number][] = [[w / 2 + (person.at.x - cx) / per, h / 2 + (person.at.z - cy) / per, 12]];
    out.font = "600 13px system-ui, sans-serif"; out.textAlign = "center"; out.lineWidth = 3.5; out.lineJoin = "round"; out.strokeStyle = "rgba(255,255,255,.92)"; out.fillStyle = INK.text;
    for (const c of chips) used.push([c.x, c.y, c.half]);
    for (const n of names) {
      if (used.length >= Math.min(26, (w * h) / 16000)) break;
      const x = w / 2 + (n.x - cx) / per, y = h / 2 + (n.y - cy) / per;
      if (x < 0 || x > w || y < 20 || y > h - 10) continue;
      const half = out.measureText(n.name).width / 2;
      if (half > 120 || x - half < 4 || x + half > w - 4 || used.some(([a, b, c]) => Math.abs(a - x) < c + half + 10 && Math.abs(b - y) < 24)) continue;
      used.push([x, y, half]);
      out.strokeText(n.name, x, y + 4); out.fillText(n.name, x, y + 4);
    }
  };

  const hold = () => { cx = Math.max(-reach, Math.min(reach, cx)); cy = Math.max(-reach, Math.min(reach, cy)); };
  /** Zooms while the spot under the pointer stays put. */
  const zoom = (by: number, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) => {
    const to = Math.max(NEAR, Math.min(FAR, (2.4 * reach) / Math.min(canvas.clientWidth, canvas.clientHeight), per * by)), dx = x - canvas.clientWidth / 2, dy = y - canvas.clientHeight / 2;
    if (dx || dy) follow = false;
    cx += dx * (per - to); cy += dy * (per - to); per = to; sharpAt = performance.now() + 140; hold();
  };
  const fingers = new Map<number, [number, number]>();
  let moved = 0;
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const on = {
    pointerdown: (e: PointerEvent) => { moved = fingers.size ? 99 : 0; fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); },
    pointermove: (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const dx = e.clientX - was[0], dy = e.clientY - was[1], before = fingers.size === 2 ? gap() : 0;
      moved += Math.abs(dx) + Math.abs(dy);
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (moved > 6) { follow = false; cx -= (dx / fingers.size) * per; cy -= (dy / fingers.size) * per; hold(); }
      if (before) zoom(before / Math.max(1, gap()));
    },
    pointerup: (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId) || moved > 6 || e.button) return;
      const r = canvas.getBoundingClientRect(), x = cx + (e.clientX - r.left - r.width / 2) * per, y = cy + (e.clientY - r.top - r.height / 2) * per;
      const px = e.clientX - r.left, py = e.clientY - r.top, chip = chips.find((c) => Math.abs(px - c.x) < c.half + 14 && Math.abs(py - c.y) < 22);
      if (chip) person.leave?.(chip.to.x, chip.to.y, chip.to.id);
      else if (Math.max(Math.abs(x), Math.abs(y)) <= reach) person.go(x, y);
      else person.leave?.(x, y);
    },
    pointercancel: (e: PointerEvent) => { fingers.delete(e.pointerId); },
    wheel: (e: WheelEvent) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035)), e.clientX - r.left, e.clientY - r.top); },
  };
  for (const [name, f] of Object.entries(on)) canvas.addEventListener(name, f as EventListener, { passive: false });
  canvas.style.touchAction = "none";
  frame = requestAnimationFrame(draw);
  return {
    zoom: (by: number) => zoom(by),
    /** A larger map shows more of the city, with the names of its best-known buildings. */
    big(is: boolean) { labels = is; per = is ? Math.min(9, (1.6 * reach) / Math.max(300, Math.min(innerWidth, innerHeight))) : 1.6; follow = true; sharpAt = 0; },
    remove() { cancelAnimationFrame(frame); for (const [name, f] of Object.entries(on)) canvas.removeEventListener(name, f as EventListener); },
  };
}
