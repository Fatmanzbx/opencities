import * as THREE from "three";

/** Turns one bone so that it points somewhere, as seen by the whole body. */
export type Aim = (from: string, to: string, x: number, y: number, z: number) => void;

/** A way to hold the body, laid over whatever movement plays underneath. Call it while the body still rests as it was loaded. */
export function poseOf(body: THREE.Object3D, set: (aim: Aim, side: (each: (name: "Left" | "Right", side: 1 | -1) => void) => void) => void) {
  const bones: THREE.Bone[] = [];
  body.traverse((o) => { if (o instanceof THREE.Bone) bones.push(o); });
  const rest = bones.map((b) => b.quaternion.clone());
  const aim: Aim = (from, to, x, y, z) => {
    const a = body.getObjectByName(from), b = body.getObjectByName(to);
    if (!a?.parent || !b) return;
    const now = b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize(), over = a.parent.getWorldQuaternion(new THREE.Quaternion()), turn = body.getWorldQuaternion(new THREE.Quaternion());
    a.quaternion.premultiply(over).premultiply(new THREE.Quaternion().setFromUnitVectors(now, new THREE.Vector3(x, y, z).normalize().applyQuaternion(turn))).premultiply(over.invert());
    a.updateWorldMatrix(false, true);
  };
  set(aim, (each) => { each("Left", 1); each("Right", -1); });
  /** Where a bone is in this pose, as seen by the body. */
  const where = (name: string) => { const o = body.getObjectByName(name); return o ? body.worldToLocal(o.getWorldPosition(new THREE.Vector3())) : null; };
  const spots = new Map(["LeftHand", "RightHand", "LeftUpLeg", "RightUpLeg", "LeftFoot", "RightFoot", "LeftArm", "RightArm", "Head"].map((n) => [n, where(n)]));
  const held = bones.map((b) => b.quaternion.clone());
  bones.forEach((b, i) => b.quaternion.copy(rest[i]));
  body.updateMatrixWorld(true);
  const moved = bones.map((b) => b.quaternion.clone());
  return {
    /** Where a hand, hip, foot, shoulder or the head is once the pose is fully on. */
    at: (name: string) => spots.get(name)?.clone() ?? new THREE.Vector3(0, 1, 0),
    /** Undoes the pose, so the movement underneath carries on from where it was. */
    before() { bones.forEach((b, k) => b.quaternion.copy(moved[k])); },
    /** Puts the pose over the movement, from 0 for none to 1 for all of it. The bones that `part` names take at least `much` of it. */
    after(open: number, part?: RegExp, much = 0) { bones.forEach((b, k) => { moved[k].copy(b.quaternion); const by = part?.test(b.name) ? Math.max(open, much) : open; if (by > 0) b.quaternion.slerp(held[k], Math.min(1, by)); }); },
  };
}
