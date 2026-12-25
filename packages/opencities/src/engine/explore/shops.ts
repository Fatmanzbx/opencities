import * as THREE from "three";
import type { Solid } from "../pick.ts";
import type { World } from "./collide.ts";
import { nowIn, openNow, readHours, type State, type Week } from "./hours.ts";
import type { Roads } from "./roads.ts";

export type Shop = { id: string; name: string; kind: string; at: [lat: number, lon: number]; address?: string; website?: string; hours?: string; level?: string; checked?: string };
/** `street.json`, which the builder writes for every place. */
export type ShopFile = { timeZone: string; shops: Shop[] };
/** What someone reads after choosing a sign. */
export type ShopCard = Shop & { week: Week | null; now: State | null; /** The day there now, Monday first. */ day: number };
type Sign = { shop: Shop; wall: Solid; x: number; y: number; z: number; /** Points away from the wall. */ nx: number; nz: number; wide: number };

const TALL = 0.75, SEEN = 95, MARGIN = 0.35, COLS = 4, W = 768, H = 96, CELL = 48;
const GROUPS: [RegExp, string][] = [
  [/^(cafe|coffee|tea|bakery|pastry|ice_cream|confectionery|chocolate)$/, "#6b4128"], [/^(bar|pub|nightclub|alcohol|wine|cinema|theatre|music)$/, "#4a3570"],
  [/^(restaurant|fast_food|food_court|deli|butcher|seafood)$/, "#a8382a"], [/^(supermarket|convenience|greengrocer|pharmacy|chemist|variety_store|department_store|cannabis)$/, "#2c6a4a"],
  [/^(bank|dry_cleaning|laundry|copyshop|travel_agency|ticket|storage_rental|car_repair|car|tailor|optician|hairdresser|beauty|massage|tattoo|cosmetics)$/, "#31404c"],
];
const colorOf = (kind: string) => GROUPS.find(([r]) => r.test(kind))?.[1] ?? "#1f5273";
/** A shop on another floor has no sign on the street. */
const onStreet = (s: Shop) => !s.level || s.level.split(";").some((v) => v.trim() === "0");
const wallCell = (x: number, z: number) => `${Math.floor(x / 12)},${Math.floor(z / 12)}`;

const inside = (ring: THREE.Vector2[], x: number, z: number) => { let is = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a.y > -z !== b.y > -z && x < ((b.x - a.x) * (-z - a.y)) / (b.y - a.y) + a.x) is = !is; } return is; };
/** How far a level ray goes before it meets a wall. */
const reach = (solids: Solid[], x: number, y: number, z: number, dx: number, dz: number) => {
  let near = Infinity;
  for (const s of solids) if (s.low <= y && s.high >= y) s.ring.forEach((a, i) => {
    const b = s.ring[(i + 1) % s.ring.length], ex = b.x - a.x, ez = a.y - b.y, det = dx * ez - dz * ex;
    if (Math.abs(det) < 1e-9) return;
    const wx = a.x - x, wz = -a.y - z, k = (wx * ez - wz * ex) / det, along = (wx * dz - wz * dx) / det;
    if (k > 0 && along >= 0 && along <= 1) near = Math.min(near, k);
  });
  return near;
};

/** Finds a shop's building, and a free stretch of its wall that faces the street. Signs already up are in `taken`. The way it chooses is by zhou-boxuan. */
export function hang(world: World, roads: Roads, shop: Shop, [px, pz]: readonly [x: number, z: number], taken: Map<string, Sign[]>): Sign | null {
  if (!onStreet(shop)) return null;
  const cell = (v: number) => Math.floor(v / 12), around = world.near(px, pz, 22), base = world.ground(px, pz);
  const free = (s: Sign) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of taken.get(`${cell(s.x) + i},${cell(s.z) + j}`) ?? []) {
      const dx = o.x - s.x, dz = o.z - s.z, along = Math.abs(dx * s.nz - dz * s.nx), off = Math.abs(dx * s.nx + dz * s.nz);
      if (along < (o.wide + s.wide) / 2 + 0.25 && off < 1.5) return false;
      // Around a corner, two signs only need to miss each other.
      if (Math.abs(o.nx * s.nx + o.nz * s.nz) < 0.9 && Math.hypot(dx, dz) < Math.max(o.wide, s.wide) / 2 + 0.3) return false;
    }
    return true;
  };
  // Rough outlines have gaps, so a sign on one could float.
  const close = around.filter((s) => !s.rough && s.low < base + 1.5 && s.high > base + 2.9).map((solid) => ({ solid, apart: inside(solid.ring, px, pz) ? 0 : Math.min(...solid.ring.map((a, i) => { const b = solid.ring[(i + 1) % solid.ring.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (-pz - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * t - px, a.y + dy * t + pz); })) })).filter((c) => c.apart < 15).sort((a, b) => a.apart - b.apart);
  const wide = Math.min(6, Math.max(2.2, 0.75 + shop.name.length * 0.3)), room = wide / 2 + MARGIN, options: { s: Sign; score: number }[] = [];
  // One address is often drawn as a front and a back building, so its neighbors' street walls count too.
  for (const { solid, apart } of close) {
    const { ring } = solid, turn = Math.sign(ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a.x * b.y - b.x * a.y; }, 0)) || 1;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b.x - a.x, dz = a.y - b.y, long = Math.hypot(dx, dz);
      if (long < room * 2) continue;
      const ux = dx / long, uz = dz / long, nx = -uz * turn, nz = ux * turn, near = Math.min(long - room, Math.max(room, (px - a.x) * ux + (pz + a.y) * uz)), away = Math.hypot(a.x + ux * near - px, -a.y + uz * near - pz);
      if (away > 45) continue;
      const street = Math.min(40, Math.max(0, roads.edge(a.x + ux * near + nx * 2, -a.y + uz * near + nz * 2)));
      // The nearest free stretch, stepping out from the shop's own spot.
      for (let step = 0; step < 60; step++) {
        const t = near + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.7;
        if (t < room || t > long - room) continue;
        const x = a.x + ux * t, z = -a.y + uz * t, s: Sign = { shop, wall: solid, x, y: Math.min(world.ground(x + nx, z + nz) + 4.08, solid.high - 0.5), z, nx, nz, wide };
        if (!free(s)) continue;
        // A wall on a street beats a closer one on a back courtyard.
        options.push({ s, score: away + Math.abs(t - near) + street * 0.7 + (street > 14 ? 35 : 0) + (solid === close[0].solid ? 0 : 12 + apart) });
        break;
      }
    }
  }
  options.sort((a, b) => a.score - b.score);
  for (const { s } of options.slice(0, 5)) {
    // Seen from the street, the wall must really be there across the whole sign, with open air in front.
    const walls = world.near(s.x, s.z, 10), low = walls.filter((w) => w.low <= s.y && w.high >= s.y), far = [0, -wide / 2, wide / 2].map((o) => {
      const x = s.x - s.nz * o, z = s.z + s.nx * o;
      return low.some((w) => inside(w.ring, x + s.nx * 3, z + s.nz * 3) || inside(w.ring, x + s.nx * 1.5, z + s.nz * 1.5)) ? 0 : reach(walls, x + s.nx * 3, s.y, z + s.nz * 3, -s.nx, -s.nz);
    });
    if (far.some((t) => t < 1 || t > 5.5 || Math.abs(t - far[0]) > 0.12)) continue;
    s.x += s.nx * (3 - far[0]); s.z += s.nz * (3 - far[0]);
    const k = wallCell(s.x, s.z), list = taken.get(k);
    if (list) list.push(s); else taken.set(k, [s]);
    return s;
  }
  return null;
}

const vertex = /* glsl */ `
  attribute vec2 aAt; attribute vec3 aOut; varying vec2 vAt; varying vec3 vOut; varying float vAway; varying float vDist;
  void main() { vAt = aAt; vOut = aOut; vAway = distance(cameraPosition, position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`;
const fragment = /* glsl */ `
  uniform sampler2D uSheet; uniform vec3 uSun, uBeam, uShade, uHorizon; uniform float uNight, uStorm, uFar; varying vec2 vAt; varying vec3 vOut; varying float vAway; varying float vDist;
  void main() {
    // Far signs thin out dot by dot, so the skyline stays clean.
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < smoothstep(${(SEEN * 0.72).toFixed(1)}, ${(SEEN - 3).toFixed(1)}, vAway)) discard;
    vec3 c = texture2D(uSheet, vAt).rgb;
    vec3 lit = c * (uShade * 0.74 + uBeam * 0.36 * max(dot(vOut, uSun), 0.0) * (1.0 - uStorm * 0.75));
    lit = mix(lit, c * 1.12 + 0.03, uNight * 0.85);
    gl_FragColor = vec4(mix(lit, uHorizon, smoothstep(uFar * 0.32, uFar * 1.25, vDist)), 1.0);
  }`;

/** Signs over the shop doors. They go up as someone comes near, and share one picture. */
export function shopsOf(scene: THREE.Scene, world: World, roads: Roads, file: ShopFile, spot: (at: [number, number]) => readonly [x: number, z: number], uniforms: Record<string, THREE.IUniform>, small: boolean) {
  const slots = small ? 48 : 96, rows = slots / COLS, waiting = new Map<string, Shop[]>(), taken = new Map<string, Sign[]>(), up = new Map<string, Sign[]>(), key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const put = <T>(into: Map<string, T[]>, k: string, v: T) => { const l = into.get(k); if (l) l.push(v); else into.set(k, [v]); };
  const waitForWall = (shop: Shop) => put(waiting, key(...spot(shop.at)), shop);
  for (const s of file.shops) if (onStreet(s)) waitForWall(s);
  const shown: (Sign | null)[] = Array(slots).fill(null), weeks = new Map<Shop, Week | null>();
  const sheet = new THREE.DataTexture(new Uint8Array(COLS * W * rows * H * 4), COLS * W, rows * H), strip = Object.assign(document.createElement("canvas"), { width: W, height: H }), pen = strip.getContext("2d")!, page = new THREE.CanvasTexture(strip);
  Object.assign(sheet, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  page.flipY = false;
  const at = new Float32Array(slots * 90), uv = new Float32Array(slots * 60), out = new Float32Array(slots * 90), g = new THREE.BufferGeometry();
  for (const [name, a, n] of [["position", at, 3], ["aAt", uv, 2], ["aOut", out, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...uniforms, uSheet: { value: sheet } }, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 12;
  scene.add(mesh);
  let lastX = Infinity, lastZ = 0, wanted: Sign[] = [], todo: Shop[] = [], fresh = false;
  let lastWalls: Solid[] | undefined, mounted = new Set<Solid>();

  /** Forget signs whose walls have streamed out, including their reserved space on the wall. */
  const forget = (wall: Set<Solid>) => {
    for (const [k, signs] of up) {
      const live = signs.filter((s) => {
        if (wall.has(s.wall)) return true;
        waitForWall(s.shop);
        const place = wallCell(s.x, s.z), others = taken.get(place)!.filter((o) => o !== s);
        if (others.length) taken.set(place, others); else taken.delete(place);
        return false;
      });
      if (live.length) up.set(k, live); else up.delete(k);
    }
    let removed = false;
    for (const [i, s] of shown.entries()) if (s && !wall.has(s.wall)) {
      shown[i] = null;
      at.fill(0, i * 90, (i + 1) * 90);
      removed = true;
    }
    return removed;
  };

  const paint = (renderer: THREE.WebGLRenderer, { shop, wide }: Sign, k: number) => {
    const w = (wide / TALL) * H, room = w - 40, font = (n: number) => (pen.font = `600 ${n}px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif`), long = (t: string) => pen.measureText(t).width;
    pen.fillStyle = colorOf(shop.kind); pen.fillRect(0, 0, W, H);
    pen.strokeStyle = "rgba(255,255,255,.3)"; pen.lineWidth = 3; pen.strokeRect(6, 6, w - 12, H - 12);
    let size = 52, text = shop.name;
    while (size > 28 && (font(size), long(text) > room)) size -= 2;
    font(size);
    while (text.length > 3 && long(text) > room) text = `${text.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
    pen.fillStyle = "#fffaf0"; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillText(text, w / 2, H / 2 + 3);
    page.needsUpdate = true;
    renderer.initTexture(sheet);
    renderer.copyTextureToTexture(page, sheet, null, new THREE.Vector2((k % COLS) * W, Math.floor(k / COLS) * H));
  };
  const build = ({ x, y, z, nx, nz, wide }: Sign, k: number) => {
    const u0 = (k % COLS) / COLS, v0 = Math.floor(k / COLS) / rows, u1 = u0 + ((wide / TALL) * H) / (COLS * W), v1 = v0 + 1 / rows, rx = nz, rz = -nx, h = TALL / 2, edge = [u0 + 2 / (COLS * W), v0 + 2 / (rows * H)];
    // From the street, the left end is where the text starts.
    const p = (along: number, high: number, off: number) => [x + rx * along * (wide / 2) + nx * off, y + high * h, z + rz * along * (wide / 2) + nz * off];
    const sides: [number[], number[], number[]][] = [[[-1, -1], [1, -1], [0, -1, 0]], [[-1, 1], [1, 1], [0, 1, 0]], [[-1, -1], [-1, 1], [-rx, 0, -rz]], [[1, -1], [1, 1], [rx, 0, rz]]];
    const faces: [number[][], number[][], number[]][] = [[[p(-1, -1, 0.14), p(1, -1, 0.14), p(1, 1, 0.14), p(-1, 1, 0.14)], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], [nx, 0, nz]], ...sides.map(([a, b, n]): [number[][], number[][], number[]] => [[p(a[0], a[1], 0), p(b[0], b[1], 0), p(b[0], b[1], 0.14), p(a[0], a[1], 0.14)], [edge, edge, edge, edge], n])];
    faces.forEach(([c, t, n], f) => [0, 1, 2, 0, 2, 3].forEach((q, i) => { const o = k * 30 + f * 6 + i; at.set(c[q], o * 3); uv.set(t[q], o * 2); out.set(n, o * 3); }));
  };

  return {
    /** Keeps the nearest signs up as someone moves. A little work each frame, so nothing stutters. */
    follow(renderer: THREE.WebGLRenderer, x: number, z: number, solids?: Solid[]) {
      let wallsChanged = false, removed = false;
      if (solids && solids !== lastWalls) {
        lastWalls = solids;
        const next = new Set(solids);
        wallsChanged = next.size !== mounted.size || solids.some((s) => !mounted.has(s));
        if (wallsChanged) { mounted = next; removed = forget(next); }
      }
      const moved = Math.hypot(x - lastX, z - lastZ) > 6;
      if (moved || wallsChanged) {
        lastX = x; lastZ = z;
        const n = Math.ceil((SEEN + 30) / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), cells: [number, string][] = [];
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (waiting.has(`${cx + i},${cz + j}`)) cells.push([Math.hypot(i, j), `${cx + i},${cz + j}`]);
        for (const [, k] of cells.sort((a, b) => a[0] - b[0])) { todo.push(...waiting.get(k)!); waiting.delete(k); }
      }
      const until = performance.now() + 2.5;
      while (todo.length && performance.now() < until) {
        const shop = todo.shift()!, s = hang(world, roads, shop, spot(shop.at), taken);
        if (s) { put(up, key(s.x, s.z), s); fresh = true; }
        else if (solids) waitForWall(shop);
      }
      if (moved || wallsChanged || (fresh && !todo.length) || (fresh && !wanted.length)) {
        fresh = false;
        const near: [number, Sign][] = [], n = Math.ceil(SEEN / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const s of up.get(`${cx + i},${cz + j}`) ?? []) { const d = Math.hypot(s.x - x, s.z - z); if (d < SEEN + 6) near.push([d, s]); }
        wanted = near.sort((a, b) => a[0] - b[0]).slice(0, slots).map(([, s]) => s);
      }
      const keep = new Set(wanted), has = new Set(shown);
      let changed = 0;
      for (const s of wanted) {
        if (has.has(s)) continue;
        const k = shown.findIndex((o) => !o || !keep.has(o));
        if (k < 0 || changed >= 3) break;
        shown[k] = s; changed++;
        paint(renderer, s, k); build(s, k);
      }
      if (changed || removed) for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
    },
    /** The shop whose sign a ray meets first, unless a wall is in front of it. */
    under({ origin: o, direction: d }: THREE.Ray, blocked: (far: number) => boolean): ShopCard | null {
      let best: Sign | null = null, near = SEEN;
      for (const s of shown) {
        if (!s) continue;
        const facing = d.x * s.nx + d.z * s.nz, t = ((s.x + s.nx * 0.14 - o.x) * s.nx + (s.z + s.nz * 0.14 - o.z) * s.nz) / facing;
        // A little larger than it looks, so it is easy to tap.
        if (facing > -0.02 || t < 0 || t > near || Math.abs(o.y + d.y * t - s.y) > TALL / 2 + 0.2 + t * 0.006 || Math.abs((o.x + d.x * t - s.x) * s.nz - (o.z + d.z * t - s.z) * s.nx) > s.wide / 2 + 0.1) continue;
        best = s; near = t;
      }
      if (!best || blocked(near - 0.5)) return null;
      const { shop } = best, now = nowIn(file.timeZone);
      let week = weeks.get(shop);
      if (week === undefined) weeks.set(shop, (week = readHours(shop.hours)));
      return { ...shop, week, now: week && openNow(week, now), day: now[0] };
    },
    /** How many signs are up, for tests. */
    count: () => shown.filter(Boolean).length,
    dispose() { mesh.removeFromParent(); g.dispose(); mesh.material.dispose(); sheet.dispose(); page.dispose(); },
  };
}
