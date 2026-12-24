import * as THREE from "three";

const ACROSS = new THREE.Vector3();

/** The gliding pose, arms straight out and legs back, and the cloth wings that go with it. Call it while the body still rests as it was loaded. */
export function wingsOf(body: THREE.Object3D) {
  const bones: THREE.Bone[] = [];
  body.traverse((o) => { if (o instanceof THREE.Bone && o.name !== "Hips") bones.push(o); });
  const rest = bones.map((b) => b.quaternion.clone());
  for (const [arm, hand, side] of [["LeftArm", "LeftHand", 1], ["RightArm", "RightHand", -1]] as const) {
    const a = body.getObjectByName(arm), h = body.getObjectByName(hand);
    if (!a?.parent || !h) continue;
    const reach = h.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize(), over = a.parent.getWorldQuaternion(new THREE.Quaternion());
    a.quaternion.premultiply(over).premultiply(new THREE.Quaternion().setFromUnitVectors(reach, ACROSS.set(side, 0.08, 0).normalize())).premultiply(over.invert());
  }
  const pose = bones.map((b) => b.quaternion.clone());
  bones.forEach((b, i) => b.quaternion.copy(rest[i]));

  // From the neck out past the hands, then back to the feet in three curves.
  const half = new THREE.Shape().moveTo(0, 1.24).quadraticCurveTo(0.5, 1.32, 1.12, 1.3).quadraticCurveTo(0.78, 1.0, 0.82, 0.68).quadraticCurveTo(0.52, 0.66, 0.46, 0.32).quadraticCurveTo(0.28, 0.34, 0.16, 0.06).lineTo(0, 0.3);
  const one = new THREE.ShapeGeometry(half, 8), p = one.getAttribute("position"), i = one.getIndex()!, corners: number[] = [];
  for (const side of [1, -1]) for (let k = 0; k < i.count; k++) { const v = i.getX(k), x = p.getX(v); corners.push(x * side, p.getY(v), -0.13 + x * x * 0.06); }
  one.dispose();
  const cloth = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
  cloth.computeVertexNormals();
  const wings = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ color: new THREE.Color().setHex(0x2257c4, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }));
  wings.renderOrder = 12;
  wings.frustumCulled = false;
  wings.visible = false;

  const moved = bones.map((b) => b.quaternion.clone());
  return {
    wings,
    /** Undoes the pose, so the movement underneath carries on from where it was. */
    before() { bones.forEach((b, k) => b.quaternion.copy(moved[k])); },
    /** Puts the pose over the movement, from 0 for none to 1 for all of it. */
    after(open: number) {
      bones.forEach((b, k) => { moved[k].copy(b.quaternion); if (open > 0) b.quaternion.slerp(pose[k], open); });
      wings.visible = open > 0.02;
      wings.scale.x = Math.max(0.01, open);
    },
  };
}
