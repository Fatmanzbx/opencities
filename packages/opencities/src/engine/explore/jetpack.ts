import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const SILVER = 0xd5dae0, DARK = 0x3a4048, RED = 0xd9493a, BACK = -0.235;
const paint = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
/** Where the two nozzles are, seen from the middle of the pack. */
const NOZZLES = [-0.1, 0.1].map((x) => new THREE.Vector3(x, -0.3, 0));

/** The hovering pose, hands on the controls and knees a little bent, and the jetpack that goes with it. Call it while the body still rests as it was loaded. */
export function jetpackOf(body: THREE.Object3D) {
  const bones: THREE.Bone[] = [];
  body.traverse((o) => { if (o instanceof THREE.Bone) bones.push(o); });
  const rest = bones.map((b) => b.quaternion.clone()), spine = body.getObjectByName("Spine01") ?? body, hands: THREE.Vector3[] = [];
  /** Turns one bone so that it points somewhere. */
  const aim = (from: string, to: string, x: number, y: number, z: number) => {
    const a = body.getObjectByName(from), b = body.getObjectByName(to);
    if (!a?.parent || !b) return;
    const now = b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize(), over = a.parent.getWorldQuaternion(new THREE.Quaternion());
    a.quaternion.premultiply(over).premultiply(new THREE.Quaternion().setFromUnitVectors(now, new THREE.Vector3(x, y, z).normalize())).premultiply(over.invert());
  };
  for (const [name, side] of [["Left", 1], ["Right", -1]] as const) {
    aim(`${name}Arm`, `${name}ForeArm`, side * 0.5, -1, -0.12);
    aim(`${name}ForeArm`, `${name}Hand`, side * 0.12, 0.02, 1);
    aim(`${name}UpLeg`, `${name}Leg`, side * 0.12, -1, side > 0 ? 0.3 : 0.14);
    aim(`${name}Leg`, `${name}Foot`, side * 0.03, -1, -0.4);
    const hand = body.getObjectByName(`${name}Hand`);
    if (hand) hands.push(hand.getWorldPosition(new THREE.Vector3()));
  }
  const pose = bones.map((b) => b.quaternion.clone());
  bones.forEach((b, i) => b.quaternion.copy(rest[i]));
  body.updateMatrixWorld(true);

  const parts: THREE.BufferGeometry[] = [], middle = new THREE.Vector3(0, 1.08, BACK);
  const add = (g: THREE.BufferGeometry, hex: number) => {
    const flat = g.index ? g.toNonIndexed() : g, c = paint(hex);
    flat.deleteAttribute("uv");
    flat.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: flat.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    parts.push(flat);
  };
  for (const { x } of NOZZLES) {
    add(new THREE.CylinderGeometry(0.082, 0.082, 0.34, 18).translate(x, 0, 0), SILVER);
    add(new THREE.SphereGeometry(0.082, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, 0.17, 0), RED);
    add(new THREE.CylinderGeometry(0.0845, 0.0845, 0.035, 18).translate(x, -0.09, 0), RED);
    add(new THREE.CylinderGeometry(0.082, 0.045, 0.05, 18).translate(x, -0.195, 0), DARK);
    add(new THREE.CylinderGeometry(0.036, 0.07, 0.085, 18).translate(x, -0.255, 0), DARK);
  }
  // The plate between the tanks and the person's back.
  add(new THREE.BoxGeometry(0.2, 0.3, 0.12).translate(0, 0, 0.05), DARK);
  // An arm on each side, ending in the grip that the hand holds.
  for (const hand of hands) {
    const h = hand.clone().sub(middle), side = Math.sign(h.x), grip = new THREE.Vector3(h.x, h.y - 0.01, h.z + 0.07);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.12, -0.1, 0), new THREE.Vector3(h.x + side * 0.05, h.y - 0.07, 0.02), new THREE.Vector3(h.x + side * 0.02, h.y - 0.075, h.z * 0.6), new THREE.Vector3(grip.x, grip.y - 0.06, grip.z)]), 20, 0.014, 7), DARK);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 10).translate(grip.x, grip.y, grip.z), RED);
  }
  const shape = mergeGeometries(parts), metal = new THREE.MeshLambertMaterial({ vertexColors: true });
  parts.forEach((g) => g.dispose());
  const pack = new THREE.Group(), solid = new THREE.Mesh(shape, metal);
  solid.renderOrder = 12;
  solid.frustumCulled = false;
  pack.add(solid);
  // Flames point down from their base, so they grow from the nozzle.
  const flame = new THREE.ConeGeometry(1, 1, 14, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
  const glow = [[0xff8a2a, 0.75], [0xfff0b8, 0.95]].map(([hex, opacity]) => new THREE.MeshBasicMaterial({ color: paint(hex), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  const flames = NOZZLES.flatMap((n) => glow.map((m, inner) => { const f = new THREE.Mesh(flame, m); f.position.copy(n); f.renderOrder = 13 + inner; f.frustumCulled = false; pack.add(f); return { f, inner }; }));
  // On the spine, so it stays on the back through every movement.
  const holder = new THREE.Group();
  holder.position.copy(middle);
  holder.add(pack);
  holder.visible = false;
  holder.updateMatrixWorld(true);
  spine.attach(holder);

  const moved = bones.map((b) => b.quaternion.clone());
  let time = 0;
  return {
    /** Undoes the pose, so the movement underneath carries on from where it was. */
    before() { bones.forEach((b, k) => b.quaternion.copy(moved[k])); },
    /** Puts the pose over the movement, from 0 for none to 1 for all of it. `worn` shows the pack in the same way, and `power` is how hard it burns. */
    after(open: number, worn: number, power: number, dt: number) {
      time += dt;
      bones.forEach((b, k) => { moved[k].copy(b.quaternion); if (open > 0) b.quaternion.slerp(pose[k], open); });
      holder.visible = worn > 0.02;
      pack.scale.setScalar(Math.max(0.01, worn));
      for (const { f, inner } of flames) {
        const long = power * (inner ? 0.17 : 0.34) * (1 + 0.18 * Math.sin(time * 47 + f.position.x * 30) + 0.1 * Math.sin(time * 83));
        f.visible = long > 0.01;
        f.scale.set(inner ? 0.032 : 0.056, Math.max(0.01, long), inner ? 0.032 : 0.056);
      }
    },
    /** Where the air comes out right now, and which way. */
    nozzles(each: (at: THREE.Vector3, way: THREE.Vector3) => void) {
      pack.updateWorldMatrix(true, false);
      for (const n of NOZZLES) { const at = pack.localToWorld(n.clone().setY(n.y - 0.25)); each(at, at.clone().sub(pack.localToWorld(n.clone())).normalize()); }
    },
    dispose() { holder.removeFromParent(); shape.dispose(); metal.dispose(); flame.dispose(); glow.forEach((m) => m.dispose()); },
  };
}
