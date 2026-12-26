import * as THREE from "three";
import type { Pit } from "../pit.ts";
import { CLEARANCE, type Tunnel, tunnelAt, tunnelLevel, WALL_HALF } from "../tunnel.ts";
import { addTraveler } from "../beside.ts";
import type { buildCity } from "../build.ts";
import type { Deck } from "../hills.ts";
import { pick, type Solid } from "../pick.ts";
import { type Body, stopsOf } from "../traffic.ts";
import { loadAvatar } from "./avatar.ts";
import { aboveHead, bubbleOf, fits, labelOf } from "./bubble.ts";
import { lampOf } from "./lamp.ts";
import { type Other, othersOf } from "./others.ts";
import { isGear, isRide, type PaintName, type RideName, type Way } from "./kit.ts";
import { loadRide, type Ride } from "./rides/index.ts";
import { worldOf } from "./collide.ts";
import { roofsNear } from "./roofs.ts";
import { driveOf } from "./drive.ts";
import { ceilingOf, diveOf, FALL, hoverOf, launch } from "./jump.ts";
import { postsOf } from "./posts.ts";
import { FLYING, heldFor, ON_FOOT, rushOf, gearOf } from "./rush.ts";
import { roadsOf } from "./roads.ts";
import { type ShopFile, shopsOf } from "./shops.ts";
import { thingsOf } from "./things.ts";
import { streetNear } from "./street-near.ts";
import { streetsOf } from "./streets.ts";
import { PACE, type Roam, strideOf } from "./headset.ts";

export type StreetLoading = {
  /** Prepare the whole neighborhood at a snapped destination before moving there. */
  prepare(x: number, z: number): Promise<boolean>;
  ready(x: number, z: number): boolean;
  solids(x: number, z: number): Solid[];
  placed(): void;
};
type Setting = { tunnels?: Tunnel[]; pits?: Pit[]; street?: StreetLoading; cancelled?: () => boolean; city: Awaited<ReturnType<typeof buildCity>>; solids: Solid[]; decks: Deck[]; renderer: THREE.WebGLRenderer; green: number[][]; roads: [width: number, ...line: number[]][]; reach: number; /** The highest ground on the map, in meters. */ highest: number; /** People drive on the left here. */ left: boolean; /** The place's shops, and where a latitude and longitude are in the scene. */ shops: Promise<ShopFile | null>; spot: (at: [number, number]) => readonly [x: number, z: number] };
/** Where someone starts, in the scene's meters. */
export type Start = { x: number; z: number; facing: number; /** Stands right there, instead of beside the nearest street. */ exact?: boolean; /** How far they look down at first. */ rise?: number; /** Starts hovering in the air at this height, instead of on the ground. */ high?: number };
/** Where a flight to a landmark goes: first to a spot with a clear view of it, then toward its middle, `cx` and `cz`, until `left` meters are gone. `cy` is the height of its middle. `over` is the height that clears the buildings on the way, and `peak` the hills. */
export type Route = { x: number; z: number; high: number; cx: number; cz: number; cy: number; over: number; peak: number; left: number };
/** Where someone with a headset can put themselves down. */
export type Landing = { x: number; y: number; z: number };
const RADIUS = 0.35, TALL = 1.8, WALK = 16, RUN = 45, HAND = 1.5;
/** What someone is doing, for the buttons on the screen. */
export type Doing = { driving: boolean; hovering: boolean; /** Well above the ground. */ high: boolean; /** Coming down fast. */ diving: boolean };

/** Everything about someone on the move, so another map can take over in the middle of a step. */
export type Passing = { x: number; y: number; z: number; held: string[]; way: Way; coat: PaintName; /** Which raised road they are on, counted from the lowest, and how many are there. */ deck: { level: number; of: number } | null } & Record<"yaw" | "pitch" | "turn" | "away" | "rising" | "above" | "close" | "jumps" | "from" | "speed" | "sideways" | "forward" | "pace" | "onward" | "ahead", number> & Record<"air" | "soaring" | "high" | "diving" | "pack", boolean>;

/** Someone in the city, on foot or on something to ride, seen from behind. */
export async function explorer({ tunnels = [], pits, city, renderer, solids, decks, green, roads, reach, highest, shops: file, spot, left, street, cancelled = () => false }: Setting, folder: string, name: string, start: Start) {
  const avatar = await loadAvatar(folder, name, renderer, city.light);
  if (cancelled()) { avatar.dispose(); return null; }
  const walls = worldOf(solids, city.ground, decks, roofsNear(street ? [] : city.pieces()), tunnels, pits), streetsNow = city.streets(), net = roadsOf(streetsNow), things = thingsOf(city.ground, net);
  /** Buildings, and also trees, posts and cars. */
  const world = { ...walls, push(p: { x: number; y: number; z: number }, radius: number, tall: number) { const a = things.push(p, radius, tall), b = walls.push(p, radius, tall); return a || b; } };
  const at = new THREE.Vector3(start.x, 0, start.z), held = new Set<string>(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), ray = new THREE.Ray();
  let yaw = start.facing, pitch = 0.12, turn = 0, away = 4.6, rising = 0, air = false, soaring = false, above = 0, close = 0, jumps = 0, from = 0, speed = 1, sideways = 0, forward = 0;
  /** `pack` is on from the first jump, or from when someone asks to hover, until they land or turn it off. `carry` is on while they have flying gear with them, on the ground too. */
  /** `high` is on from well above the ground until landing. `diving` is on while someone asks to come down. */
  let high = false, diving = false;
  /** The speed while hovering. It starts from how fast someone was already going, and changes gently. */
  let pace = 0;
  /** How long someone has been going forward, which builds up speed. */
  let onward = 0;
  /** How fast they really get ahead, in meters per second, so the map can load far enough in front of them. */
  let swift = 0;
  let pack = false, carry = false, driving = false, car: Ride | null = null, ride: RideName | null = null, coat: PaintName = "red", now: Way = "walk", asked = 0, gone = false, alone = 0, tell: (d: Doing) => void = () => {};
  /** Someone with a headset, who sees through the person's own eyes. */
  let roam: Roam | null = null;
  /** The light on everybody, what this person says, and the other people here, once there are any. */
  const lamp = lampOf(city.light), bubble = bubbleOf(), label = labelOf(), head = new THREE.Vector3();
  let others: ReturnType<typeof othersOf> | null = null;
  const drive = driveOf(world), say = () => tell({ driving, hovering: pack, high, diving });
  const closed = () => gone || cancelled();
  const ready = () => !closed() && (!street || street.ready(at.x, at.z));
  let planted: Int16Array | null = null, contact = solids, moving = 0;
  const refresh = (x: number, z: number) => {
    const next = street?.solids(x, z);
    if (next && next !== contact) { contact = next; walls.setSolids(next, roofsNear(city.pieces())); }
    const list = city.trees();
    if (list !== planted) { things.plant(list, city.streamTrees); planted = list; }
  };
  /** Puts the person beside the nearest street or on the nearest bridge, never inside a building. */
  const placeAt = (px: number, pz: number, side: ReturnType<typeof streetNear>) => {
    refresh(side?.x ?? px, side?.z ?? pz);
    const facing = yaw;
    if (side) { at.set(side.x, side.y ?? world.ground(side.x, side.z), side.z); yaw = Math.cos(side.along - facing) < 0 ? side.along + Math.PI : side.along; }
    else at.set(px, world.ground(px, pz), pz);
    if (!driving) world.push(at, RADIUS, TALL);
    // Looking down the street, whichever way is closer to where they looked before.
    pitch = 0.12; turn = yaw + Math.PI; away = driving ? 8 : 4.6; rising = 0; above = 0; air = false;
    drive.set(0, turn);
    if (driving) drive.settle(at, turn);
    if (pack) { pack = false; say(); }
  };
  const go = async (px: number, pz: number, exact = false) => {
    if (closed()) return false;
    finish(false);
    const move = ++moving;
    const side = exact ? null : streetNear(roads, decks, px, pz, driving ? { left, facing: yaw } : undefined);
    if (street && !await street.prepare(side?.x ?? px, side?.z ?? pz)) return false;
    if (closed() || move !== moving) return false;
    placeAt(px, pz, side);
    street?.placed();
    return true;
  };
  /** Keeps whoever just arrived in the air, facing one way. */
  const aloft = (y: number, facing: number) => {
    from = at.y;
    at.y = Math.max(y, world.floor(at.x, 1e5, at.z) + 25);
    yaw = facing; turn = yaw + Math.PI; pitch = -0.02; pace = onward = rising = 0; jumps = speed = 1;
    drive.set(0, turn);
    air = pack = soaring = high = true; diving = false;
    say();
  };
  /** The flight to a landmark that is under way. Any control ends it. */
  let trip: { look: () => Route | null; end: (there: boolean) => void; last: boolean; long: number } | null = null;
  const finish = (there: boolean) => { const t = trip; if (!t) return; trip = null; onward = 0; pace = there ? 0 : Math.min(pace, 170); t.end(there); };
  /** One step of that flight: one arc up, over everything in between, and down to the landmark. */
  const glide = (dt: number) => {
    const to = trip!.look();
    if (!to) return finish(false);
    const back = [to.x - to.cx, to.z - to.cz], far = Math.hypot(back[0], back[1]), mid = Math.hypot(at.x - to.cx, at.z - to.cz);
    // Someone already on the side with the clear view flies straight in.
    trip!.last ||= Math.hypot(to.x - at.x, to.z - at.z) < 40 || (mid <= far + 30 && ((at.x - to.cx) * back[0] + (at.z - to.cz) * back[1]) / (mid * far || 1) > 0.5);
    const last = trip!.last;
    if (last && (to.left <= 0 || (mid < 20 && at.y - to.high < 40))) return finish(true);
    const dx = (last ? to.cx : to.x) - at.x, dz = (last ? to.cz : to.z) - at.z, d = Math.hypot(dx, dz) || 1, left = last ? to.left : d + far;
    trip!.long ||= left;
    // It ends a little to one side, so nobody stands in front of what they came to see. A narrow screen has less room for that.
    const beside = last ? 0.18 * Math.min(1, (lens?.aspect ?? 1) / 1.6) * Math.max(0, 1 - left / 200) : 0;
    const way = Math.atan2(-dx, -dz) + beside, off = Math.atan2(Math.sin(way - yaw), Math.cos(way - yaw));
    yaw += off * Math.min(1, dt * 3); turn = yaw + Math.PI;
    // On the way down, the view tilts to keep the landmark in the middle.
    const tilt = last || d < 500 ? Math.max(-0.35, Math.min(0.6, Math.atan2(at.y - to.cy, mid) * 0.85 - above * 0.12)) : -0.02;
    pitch += (tilt - pitch) * Math.min(1, dt * 2);
    const down = last ? 0 : Math.min(1, Math.max(0, (d - 100) / Math.min(trip!.long * 0.6, Math.max(900, (Math.max(to.peak, to.over) - to.high) * 1.5)))), arc = down * down * (3 - 2 * down), over = (y: number) => to.high + (Math.max(to.high, y) - to.high) * arc;
    // `least` is what it must clear before it speeds up, and `need` the whole arc.
    let least = over(to.over);
    const need = Math.max(least, over(Math.max(to.peak, world.ground(at.x, at.z) + Math.min(420, 60 + trip!.long * 0.12))));
    const ahead = Math.min(last ? d / 2 : d, 40 + pace * 1.5);
    for (let k = 1; k <= 10; k++) least = Math.max(least, world.ground(at.x + (dx / d) * ahead * k / 10, at.z + (dz / d) * ahead * k / 10) + 40);
    // Close to the landmark, coming down goes before going on.
    const most = Math.max(140, pace, trip!.long / 30);
    at.y = Math.max(at.y + Math.max(-most, Math.min(most, (Math.max(need, least) - at.y) * 2.2)) * dt, world.ground(at.x, at.z) + 3);
    // Longer trips fly faster, so even the longest one takes seconds.
    const free = Math.max(0, Math.min(1, 1 - (least - at.y - 20) / (60 + trip!.long * 0.01))) * Math.max(0, Math.cos(off)) * (d < 700 ? Math.max(0, Math.min(1, 1.3 - (at.y - Math.max(need, least)) / 150)) : 1);
    pace += (Math.min(Math.max(170, trip!.long / 6), 25 + left * 0.9) * free - pace) * Math.min(1, dt * 2.5);
    const go = Math.min(pace * dt, d);
    at.x = Math.max(-reach, Math.min(reach, at.x + (dx / d) * go)); at.z = Math.max(-reach, Math.min(reach, at.z + (dz / d) * go));
    if (driving) drive.set(pace, turn);
  };
  const jump = () => {
    if (roam || !ready()) return;
    finish(false);
    if (!air) { from = at.y; jumps = 0; }
    jumps++;
    diving = false;
    // The first jump turns hovering on, so nobody drops back down at the top. Turned off in the air, it stays off until the next first jump.
    if (jumps === 1 && !pack) { pack = true; say(); }
    rising = speed = launch(at.y - from, jumps, ceilingOf(highest, from));
    air = true;
    if (driving) car!.jump(jumps > 1 ? 1 : 0);
    else if (jumps > 1) avatar.flip();
  };
  const hover = (on: boolean) => {
    if (roam) return;
    finish(false);
    if (on === pack || (on && !ready())) return;
    pack = on;
    if (pack && at.y - world.floor(at.x, at.y, at.z) < 6) jump();
    say();
  };
  /** Gets on what was chosen, or off it. On an open ride, the person is seen sitting on it. */
  const mount = (on: boolean) => {
    const already = driving === on;
    driving = on;
    if (car) car.group.visible = car.jets.visible = on;
    avatar.group.visible = !on || Boolean(car!.seat);
    avatar.sit(on ? car!.sit ?? null : null);
    if (on) {
      car!.group.position.copy(at);
      car!.group.rotation.y = turn;
    }
    if (already) return;
    const safe = ready();
    if (safe) refresh(at.x, at.z);
    if (on) {
      const side = air || !safe ? null : streetNear(roads, decks, at.x, at.z, { left, facing: turn - Math.PI });
      // From the sidewalk, it starts on the road beside it.
      const lane = side && side.far < 14 && Math.abs((side.y ?? world.ground(side.x, side.z)) - at.y) < 3
        ? streetNear(roads, decks, at.x, at.z, { left, facing: yaw }) : null;
      if (lane && (!street || street.ready(lane.x, lane.z))) placeAt(at.x, at.z, lane);
      else { drive.set(air ? WALK : 0, turn); if (safe) drive.settle(at, turn); }
    } else if (safe) world.push(at, RADIUS, TALL);
    if (on) car!.group.position.copy(at);
    say();
  };
  if (!await go(start.x, start.z, start.exact)) { avatar.dispose(); return null; }
  pitch = start.rise ?? pitch;
  if (start.high !== undefined) aloft(start.high, start.facing);
  avatar.group.position.copy(at);
  addTraveler(city.scene, avatar.group, avatar.jets, lamp.group, bubble.sprite, label.sprite);
  const streets = streetsOf(city.scene, roads, green, city.ground, city.skin, city.country), surface = { ...city.skin.uniforms, ...city.light }, posts = postsOf(city.scene, net, walls, surface, city.spots, city.dim, left, things.stand, city.country);
  const who: Body[] = [];
  // Traffic follows the same lights that people see.
  const met = net.crossings(net.pieces), long = new Map(net.pieces.map((p) => [p.road, p.from + p.long]));
  city.obey({ stops: streetsNow.map((_, i) => (met.has(i) && !city.country ? stopsOf(met.get(i)!, long.get(i)!) : [])), round: posts.round, who });
  let shops: ReturnType<typeof shopsOf> | null = null, lens: THREE.PerspectiveCamera | null = null;
  // Signs go up when the list arrives. Without it, the streets work as before.
  void file.then((f) => { if (f && !closed()) shops = shopsOf(city.scene, walls, net, f, spot, surface, city.closeUp.small); });
  const caster = new THREE.Raycaster();
  const poseCar = (dt: number, floor: number, hovering: boolean, boost: boolean, wheel: number) => {
    const ground = (o: number) => world.floor(at.x + Math.sin(turn) * o, at.y, at.z + Math.cos(turn) * o), rise = ground(1.4) - ground(-1.4);
    car!.pose(dt, { x: at.x, y: at.y, z: at.z, heading: turn, speed: drive.along(turn), wheel: wheel, slope: Math.abs(rise) > 1.6 ? 0 : Math.atan(rise / 2.8), high: at.y - floor, air, hovering, boost, rising });
  };
  /** One step with a headset: a calm pace, straight where they look, and up or down only when they ask. */
  const tread = (dt: number, asks: Roam) => {
    yaw = asks.facing; turn = yaw + Math.PI;
    const [dx, dz] = strideOf(asks, pack, dt), n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
    asks.step[0] = asks.step[1] = 0;
    for (let i = 0; i < n; i++) { at.x += dx / n; at.z += dz / n; world.push(at, RADIUS, TALL); }
    at.x = Math.max(-reach, Math.min(reach, at.x)); at.z = Math.max(-reach, Math.min(reach, at.z));
    const floor = world.floor(at.x, at.y, at.z), was = pack, wasHigh = high;
    if (asks.lift > 0 && !pack) { pack = air = soaring = true; from = at.y; }
    if (pack) {
      rising = 0;
      at.y = Math.min(Math.max(floor, at.y + asks.lift * (asks.fast ? PACE.climb : PACE.lift) * dt), highest + 1500);
      if (asks.lift <= 0 && at.y <= floor + 0.01) pack = air = soaring = false;
    } else if (air || at.y > floor + 0.7) {
      air = true;
      rising -= 9.8 * dt;
      at.y = Math.max(floor, at.y + rising * dt);
      if (at.y <= floor) { air = false; rising = 0; }
    } else at.y += (floor - at.y) * Math.min(1, dt * 12);
    // Under a hill, the roof of the tunnel stops them.
    const bore = tunnels.length ? tunnelLevel(tunnels, at.x, at.y, at.z, 0) : null;
    if (bore !== null && at.y > bore + CLEARANCE - TALL) at.y = bore + CLEARANCE - TALL;
    high = pack && at.y - floor > 8;
    if (pack !== was || high !== wasHigh) say();
    // Cars see them too.
    who.length = 0;
    who.push({ x: at.x, y: at.y, z: at.z, r: RADIUS });
  };
  const poseAvatar = (dt: number) => {
    if (driving && car!.seat) { car!.seat.getWorldPosition(avatar.group.position); car!.seat.getWorldQuaternion(avatar.group.quaternion); }
    else { avatar.group.position.copy(at); avatar.group.rotation.set(0, turn, 0); }
    avatar.step(dt);
  };

  return {
    at, held, go,
    /** Walls and roofs changed, as when a building shows its detail. */
    resurface(next: Solid[]) { contact = next; walls.setSolids(next, roofsNear(city.pieces())); },
    /** Flies to a landmark by itself, on foot or on a ride, from the ground or the air. It gives true once there, and false if someone takes over. */
    fly(look: () => Route | null) {
      if (roam) return Promise.resolve(false);
      finish(false);
      from = at.y; air = pack = soaring = high = true; diving = false; rising = jumps = onward = 0; speed = 1;
      return new Promise<boolean>((end) => { trip = { look, end, last: false, long: 0 }; say(); });
    },
    /** Goes to a spot in the air and hovers there. */
    async soar(to: { x: number; z: number; high: number; facing: number }) { if (roam || !await go(to.x, to.z, true)) return false; aloft(to.high, to.facing); return true; },
    /** Where the person looks: 0 is north, and it grows toward the west. */
    facing: () => yaw,
    /** How fast they really move over the ground, in meters per second. */
    speed: () => swift,
    /** A thumb stick, from -1 to 1 each way. */
    push(x: number, y: number) { sideways = x; forward = y; },
    /** Again and again without landing, on the way up, falling or hovering. The first one turns hovering on. */
    jump,
    /** Starts or stops hovering. From the ground it jumps first, and it lasts until landing. */
    hover() { hover(!pack); },
    /** Comes down fast for as long as it is on, falling or hovering. It does nothing on the ground, so holding the key to run doesn't cut a jump short. */
    dive(on: boolean) { if (roam) return; if (on) finish(false); const to = on && air; if (to !== diving) { diving = to; say(); } },
    /** Changes how someone gets around, right where they are: on foot, on something to ride, or with something to fly with. Nothing takes off by itself, and whoever is in the air stays there. A ride is loaded when it is chosen. If that fails, everything stays as it was. */
    async use(way: Way, paint: PaintName, url: string) {
      if (closed() || roam) return;
      finish(false);
      const turn = ++asked;
      if (isRide(way)) {
        if (way !== ride || paint !== coat) {
          const made = await loadRide(way, paint, url, renderer, city.light).catch((e) => { if (turn === asked && !closed()) throw e; });
          // Something else was chosen while it loaded, or the city was left.
          if (!made) return;
          if (turn !== asked || closed()) return made.dispose();
          car?.dispose();
          car = made; ride = way; coat = paint;
          addTraveler(city.scene, car.group, car.jets);
        }
        carry = false;
        now = way;
        mount(true);
      } else {
        mount(false);
        now = way;
        carry = isGear(way);
        avatar.wear(isGear(way) ? way : "jetpack");
        if (!carry) hover(false);
      }
    },
    /** What they are doing right now, for the next map. */
    pass: (): Passing => {
      const decks = air ? [] : world.levels(at.x, at.z), level = decks.findIndex((d) => Math.abs(d - at.y) < 1.5);
      return { deck: level < 0 ? null : { level, of: decks.length }, x: at.x, y: at.y, z: at.z, held: [...held], way: now, coat, yaw, pitch, turn, away, rising, above, close, jumps, from, speed, sideways, forward, pace, onward, ahead: drive.along(turn), air, soaring, high, diving, pack };
    },
    /** Goes on from where someone was in another map, without losing speed. They should already be on the same ride. */
    take(p: Passing) {
      finish(false);
      moving++;
      refresh(p.x, p.z);
      at.set(p.x, p.air ? p.y : Math.max(p.y, world.ground(p.x, p.z)), p.z);
      held.clear();
      for (const k of p.held) held.add(k);
      ({ yaw, pitch, turn, away, rising, above, close, jumps, from, speed, sideways, forward, pace, onward, air, soaring, high, diving, pack } = p);
      drive.set(p.ahead, turn);
      // The same bridge can be a few meters higher or lower on the next map, so they stay on the same deck.
      const decks = p.deck ? world.levels(p.x, p.z) : [];
      if (p.deck && decks.length) {
        const road = decks.length === p.deck.of ? decks[p.deck.level] : decks.reduce((a, b) => (Math.abs(b - p.y) < Math.abs(a - p.y) ? b : a));
        // Maps project longitude at different latitudes. Keep the exact height
        // when they agree to a tenth of a millimeter on the same slope.
        at.y = Math.abs(road - p.y) < 0.0001 ? p.y : road;
      }
      // The two maps can differ a little, and nobody may arrive inside a wall.
      if (driving) drive.settle(at, turn); else world.push(at, RADIUS, TALL);
      say();
    },
    /** Tells someone each time driving or hovering starts or stops. */
    watch(f: (d: Doing) => void) { tell = f; say(); },
    /** Another person is here, or has moved. `car` is the file of the car. */
    meet(id: string, who: string, step: Other, car: string, name = "") { if (!closed()) (others ??= othersOf({ scene: city.scene, light: city.light, renderer, ground: world.ground, folder, car })).set(id, who, step, name); },
    /** They left. Without an id, everybody did. */
    part(id?: string) { if (id === undefined) others?.clear(); else others?.remove(id); },
    /** A name over this person. */
    name: label.name,
    /** An emoji over someone's head, or over this person's own. */
    say(emoji: string, id?: string) { if (id === undefined) bubble.say(emoji); else others?.say(id, emoji); },
    /** The shop whose sign is at a spot on the screen, from -1 to 1 each way. */
    shop(x: number, y: number) {
      if (!shops || !lens) return null;
      caster.setFromCamera(new THREE.Vector2(x, y), lens);
      const r = caster.ray, o = r.origin, d = r.direction;
      return shops.under(r, (far) => { const wall = pick(r, world.between(o.x, o.z, o.x + d.x * far, o.z + d.z * far)); return Boolean(wall) && distanceTo(r, wall!) < far; });
    },
    /** Hands the person to someone with a headset, or back to the keys. They go on foot, and whoever is in the air stays there. */
    embody(asks: Roam | null) {
      if (roam === asks) return;
      finish(false);
      held.clear();
      sideways = forward = pace = onward = rising = 0; diving = false;
      if (asks) { asked++; mount(false); now = "walk"; carry = false; avatar.hover(false, false, 0, 0, 0); }
      else { pitch = 0.12; away = 1; }
      roam = asks;
      say();
    },
    /** Follows something thrown from a hand to where it lands. There is no spot when a wall is in the way, or nobody could stand there. */
    throw(start: THREE.Vector3, way: THREE.Vector3): { line: THREE.Vector3[]; spot: Landing | null } {
      const line: THREE.Vector3[] = [], p = start.clone(), v = way.clone().multiplyScalar(11);
      for (let i = 0; i < 48; i++) {
        const before = p.y;
        p.addScaledVector(v, 0.05); v.y -= 9.8 * 0.05;
        const floor = world.floor(p.x, before, p.z);
        if (p.y <= floor) {
          const spot = { x: p.x, y: floor, z: p.z };
          world.push(spot, RADIUS, TALL);
          const fits = Math.hypot(spot.x - p.x, spot.z - p.z) < 1 && Math.abs(spot.x) < reach && Math.abs(spot.z) < reach && (!street || street.ready(spot.x, spot.z));
          line.push(new THREE.Vector3(spot.x, floor, spot.z));
          return { line, spot: fits ? { ...spot, y: world.floor(spot.x, floor, spot.z) } : null };
        }
        if (walls.push({ x: p.x, y: p.y, z: p.z }, 0.05, 0.05)) break;
        line.push(p.clone());
      }
      return { line, spot: null };
    },
    /** Puts someone with a headset down where they pointed. */
    land(spot: Landing) { if (!ready()) return; at.set(spot.x, spot.y, spot.z); pack = air = soaring = high = false; rising = 0; say(); },
    look(dx: number, dy: number) { alone = HAND; yaw -= dx * 0.005; pitch = Math.max(-0.5, Math.min(1.2, pitch + dy * 0.004)); },
    /** Moves the person one step, and puts the camera behind them. */
    step(dt: number, camera: THREE.PerspectiveCamera) {
      const safe = ready(), before = at.y, { x: wasX, z: wasZ } = at;
      if (safe) refresh(at.x, at.z);
      // Only traffic that could be reached in this step.
      things.drive(city.cars.filter((c) => Math.abs(c.x - at.x) < 14 && Math.abs(c.z - at.z) < 14));
      const ahead = Number(held.has("up")) - Number(held.has("down")) + forward, side = Number(held.has("right")) - Number(held.has("left")) + sideways, hovering = air && pack && rising < 3 && (soaring || at.y - world.floor(at.x, at.y, at.z) > 4), going = !hovering && !driving && Math.hypot(ahead, side) > 0.15, fast = (held.has("fast") && !diving) || Math.hypot(sideways, forward) > 0.92 ? RUN : WALK;
      let floor = at.y;
      if (trip && Math.hypot(ahead, side) > 0.15) finish(false);
      if (roam) { if (safe && dt > 0) tread(dt, roam); }
      else if (trip && dt > 0) {
        glide(dt);
        floor = world.floor(at.x, at.y, at.z);
        avatar.hover(!driving, !driving, 0, Math.min(1, pace / 85), 1);
        if (driving) poseCar(dt, floor, true, false, 0); else avatar.fly(0, at.y - floor);
        poseAvatar(dt);
        who.length = 0;
      } else if (safe && dt > 0) {
        // A ride that a wall has stopped builds up its speed again.
        onward = heldFor(driving && !hovering && drive.along(turn) < 5 ? Math.min(onward, 0.5) : onward, ahead > 0.5, dt);
        const rush = rushOf(onward), gear = gearOf(onward), run = fast * (1 + (ON_FOOT - 1) * rush) * gear;
        if (going) {
          const way = Math.atan2(-Math.sin(yaw) * ahead + Math.cos(yaw) * side, -Math.cos(yaw) * ahead - Math.sin(yaw) * side), off = Math.atan2(Math.sin(way - turn), Math.cos(way - turn));
          turn += off * Math.min(1, dt * 12);
          // Small steps, so nobody runs through a wall when the computer is slow.
          const n = Math.ceil((run * dt) / 0.25);
          for (let i = 0; i < n; i++) { at.x += (Math.sin(way) * run * dt) / n; at.z += (Math.cos(way) * run * dt) / n; world.push(at, RADIUS, TALL); }
          at.x = Math.max(-reach, Math.min(reach, at.x)); at.z = Math.max(-reach, Math.min(reach, at.z));
        }
        const boost = driving && !hovering && !diving && held.has("fast") && ahead > 0;
        if (driving && !hovering) turn = drive.step(at, turn, dt, { gas: Math.max(-1, Math.min(1, ahead)), steer: Math.max(-1, Math.min(1, side)), boost, air, rush, gear });
        if (hovering && !soaring) pace = driving ? drive.along(turn) : Math.hypot(ahead, side) > 0.15 ? run : 0;
        soaring = hovering;
        if (hovering) {
          // Left and right turn, forward flies, and with neither it stays where it is.
          const { ahead: to, sink } = hoverOf(Math.max(-1, Math.min(1, ahead)));
          pace += (to * (1 + (FLYING - 1) * rush) * gearOf(onward, true) - pace) * Math.min(1, dt * 2.5);
          yaw -= side * 1.1 * dt;
          const off = yaw + Math.PI - turn, n = Math.max(1, Math.ceil((Math.abs(pace) * dt) / 0.25));
          turn += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 6);
          if (!diving) rising += (-sink - rising) * Math.min(1, dt * 5);
          for (let i = 0; i < n; i++) { at.x -= (Math.sin(yaw) * pace * dt) / n; at.z -= (Math.cos(yaw) * pace * dt) / n; if (driving) drive.settle(at, turn); else world.push(at, RADIUS, TALL); }
          // The car keeps this speed when it stops hovering.
          if (driving) drive.set(pace, turn);
          at.x = Math.max(-reach, Math.min(reach, at.x)); at.z = Math.max(-reach, Math.min(reach, at.z));
        }
        // A car can leave the edge of the map only as far as people can.
        if (driving) { at.x = Math.max(-reach, Math.min(reach, at.x)); at.z = Math.max(-reach, Math.min(reach, at.z)); }
        // Rising takes the most power, and coming down fast almost none.
        avatar.hover(hovering && !driving, (carry || (pack && air)) && !driving, side, Math.min(1, pace / 85), !pack ? 0 : diving ? 0.2 : rising > 3 ? 1.2 : 0.7 + 0.3 * Math.min(1, Math.abs(pace) / 85));
        floor = driving ? drive.floor(at, turn) : world.floor(at.x, at.y, at.z);
        // Small drops, such as a slope, are walked down instead of fallen.
        if (!air && at.y > floor + 0.5) { air = true; from = at.y; jumps = 0; speed = 1; }
        if (air) { if (diving) rising = diveOf(rising, dt, ceilingOf(highest, from)); else if (!hovering) rising -= FALL * dt; at.y += rising * dt; if (rising <= 0 && at.y <= floor) { at.y = floor; air = false; if (driving) car!.land(-rising); else if (!going) avatar.land(); if (pack) { pack = false; say(); } } } else at.y = floor;
        if (!air) rising = 0;
        // Under a hill, the roof of the tunnel stops them.
        const bore = tunnels.length ? tunnelLevel(tunnels, at.x, before, at.z, 0) : null;
        if (bore !== null && at.y > bore + CLEARANCE - TALL) { at.y = bore + CLEARANCE - TALL; rising = Math.min(0, rising); }
        const up = air && (high || at.y - floor > 8);
        if (up !== high || (diving && !air)) { high = up; diving &&= air; say(); }
        if (driving) {
          poseCar(dt, floor, hovering, boost, hovering ? -side * 0.4 : drive.wheel);
          // The view swings behind the car, unless someone has just looked around.
          alone = Math.max(0, alone - dt);
          if (!hovering && !alone && drive.along(turn) > 3) { const off = turn - Math.PI - yaw; yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 3.5); }
        } else if (air) avatar.fly(rising / speed, at.y - floor);
        else if (going) avatar.play("run", (fast === RUN ? 1.8 : 1.1) + 0.7 * rush, (fast === RUN ? 0.16 : -0.1) + 0.12 * rush);
        else avatar.play("idle");
        poseAvatar(dt);
        // Cars see the person, or the whole length of the car.
        who.length = 0;
        for (const o of driving ? [-1.45, 0, 1.45] : [0]) who.push({ x: at.x + Math.sin(turn) * o, y: at.y, z: at.z + Math.cos(turn) * o, r: driving ? 0.95 : RADIUS });
        // A car that comes too close pushes, and nobody stands inside one.
        if (!going && !driving) world.push(at, RADIUS, TALL);
        else if (driving && Math.abs(drive.along(turn)) < 0.5) drive.settle(at, turn);
      } else {
        // A newly transferred frame must place the ride without simulating
        // another collision or a step down onto the receiving deck.
        if (driving) poseCar(0, drive.floor(at, turn), hovering, false, drive.wheel);
        poseAvatar(0);
      }
      if (dt > 0) swift += (Math.min(1000, Math.hypot(at.x - wasX, at.z - wasZ) / dt) - swift) * Math.min(1, dt * 4);
      streets.follow(at.x, at.z);
      posts.follow(at.x, at.z, dt);
      shops?.follow(renderer, at.x, at.z, street ? contact : undefined);
      lens = camera;
      const coupe = driving && !car!.seat;
      lamp.step(coupe);
      if (roam) {
        avatar.group.visible = false;
        others?.step(dt, at, camera, 1);
        bubble.sprite.visible = label.sprite.visible = false;
        return aim.set(at.x, at.y + 1.5, at.z);
      }

      aim.set(at.x, at.y + (driving ? 1.3 : 1.5), at.z);
      // High up, the camera moves back and looks down a little, to show the city.
      above += (Math.min(3, Math.max(0, at.y - floor) / 25) - above) * Math.min(1, dt * 5);
      close += (Number(hovering) - close) * Math.min(1, dt * 2);
      const far = ((driving ? 7.4 + Math.max(0, drive.along(turn)) * 0.022 : 4.6) + 5 * Math.sqrt(above)) * (1 - 0.4 * close), down = Math.min(1.2, pitch + above * 0.12);
      const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(down), Math.sin(down), Math.cos(yaw) * Math.cos(down));
      ray.set(aim, back);
      const wall = pick(ray, world.between(at.x, at.z, at.x + back.x * (far + 0.5), at.z + back.z * (far + 0.5))), hit = new THREE.Vector3();
      let room = far;
      if (wall) { const d = distanceTo(ray, wall); if (d < room + 0.4) room = Math.max(0.8, d - 0.4); }
      // The camera stops at the inside of a tunnel wall unless the ray goes out a portal.
      const tunnel = tunnels.length ? tunnelAt(tunnels, aim.x, aim.y, aim.z, 0) : null;
      if (tunnel) {
        const across = back.x * tunnel.dz - back.z * tunnel.dx;
        if (Math.abs(across) > 1e-9) {
          const distance = (Math.sign(across) * (tunnel.half - WALL_HALF) - tunnel.side) / across;
          const along = tunnel.along + distance * (back.x * tunnel.dx + back.z * tunnel.dz);
          if (distance >= 0 && along >= 0 && along <= tunnel.length) {
            const inside = Math.max(0.05, distance - 0.35);
            room = Math.min(room, inside);
            away = Math.min(away, inside);
          }
        }
      }
      // In quickly, so a wall never fills the view, and out slowly.
      away += (room - away) * Math.min(1, dt * (room < away ? 30 : 3));
      // With no room behind, the person would fill the view.
      avatar.group.visible = (!driving || Boolean(car?.seat)) && away > 1.5;
      if (car) car.group.visible = driving && away > 3;
      eye.copy(aim).addScaledVector(back, away);
      const level = tunnels.length ? tunnelLevel(tunnels, eye.x, at.y, eye.z) : null;
      eye.y = level === null ? Math.max(eye.y, city.ground(eye.x, eye.z) + 0.3) : Math.max(level + 0.3, Math.min(eye.y, level + CLEARANCE - 0.3));
      camera.position.copy(eye);
      // High up nothing is close, and distant buildings would flicker.
      camera.near = Math.max(0.3, (away - 5) * 0.5);
      camera.updateProjectionMatrix();
      camera.lookAt(hit.copy(aim));
      camera.updateMatrixWorld();
      others?.step(dt, at, camera, coupe ? 1.7 : 1);
      head.set(at.x, at.y + aboveHead(now), at.z);
      head.y += label.step(head, eye, away > 1.5, fits(camera));
      bubble.step(dt, head, eye);
      return aim;
    },
    leave() { if (gone) return; finish(false); gone = true; moving++; asked++; city.obey(null); others?.dispose(); bubble.dispose(); label.dispose(); lamp.dispose(); avatar.dispose(); car?.dispose(); streets.dispose(); posts.dispose(); shops?.dispose(); },
  };
}

/** How far along a ray a building's nearest wall is. */
function distanceTo(ray: THREE.Ray, s: Solid) {
  const { origin: o, direction: d } = ray;
  let near = Infinity;
  s.ring.forEach((a, i) => {
    const b = s.ring[(i + 1) % s.ring.length], ex = b.x - a.x, ez = a.y - b.y, det = d.x * ez - d.z * ex;
    if (Math.abs(det) < 1e-9) return;
    const wx = a.x - o.x, wz = -a.y - o.z, k = (wx * ez - wz * ex) / det, along = (wx * d.z - wz * d.x) / det;
    if (k > 0 && along >= 0 && along <= 1) near = Math.min(near, k);
  });
  return near;
}
