import * as THREE from "three";
import { paint, shapesOf } from "../shapes.ts";
import type { Design } from "./base.ts";

const SILVER = 0xc3cad3, DARK = 0x6d7682, LAMPS = 14;
/** The hull from the middle of its belly, around the rim, to the foot of the dome: how far out, and how high. */
const HULL: [number, number][] = [[0, 0.34], [0.5, 0.36], [0.9, 0.5], [1.3, 0.74], [1.46, 0.84], [1.48, 0.89], [1.3, 0.96], [1, 1.1], [0.82, 1.18]];

/** A little flying saucer with a glass dome. It never touches the road, and its lights chase around the rim. */
export function saucer(): Design {
  const shapes = shapesOf(), body = new THREE.Group();
  shapes.add(new THREE.LatheGeometry(HULL.map(([r, y]) => new THREE.Vector2(r, y)), 36), SILVER);
  shapes.add(new THREE.CylinderGeometry(0.82, 0.82, 0.04, 30).translate(0, 1.16, 0), DARK);
  shapes.add(new THREE.CylinderGeometry(0.5, 0.36, 0.14, 20).translate(0, 0.3, 0), DARK);
  // The seat inside.
  shapes.add(new THREE.BoxGeometry(0.6, 0.5, 0.12).translate(0, 1.42, -0.42), DARK);
  body.add(shapes.mesh(10, { side: THREE.DoubleSide }));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 26, 13, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.22, 1).translate(0, 1.16, 0), new THREE.MeshLambertMaterial({ color: paint(0xbfe6f2), transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
  dome.renderOrder = 14; dome.frustumCulled = false;
  const lamp = new THREE.SphereGeometry(0.075, 10, 6), lamps = Array.from({ length: LAMPS }, (_, i) => {
    const a = (i / LAMPS) * Math.PI * 2, m = new THREE.Mesh(lamp, new THREE.MeshBasicMaterial());
    m.position.set(Math.sin(a) * 1.36, 0.86, Math.cos(a) * 1.36); m.renderOrder = 10;
    body.add(m);
    return m.material;
  });
  // A soft beam under it while it lifts.
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.3, 1, 24, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: paint(0xbff7d8), transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 0.32; beam.renderOrder = 13; beam.frustumCulled = false;
  body.add(dome, beam);
  const on = paint(0xfff3a8), dim = paint(0x7a5c1e), green = paint(0x9dffc9);
  let reach = 0;
  return {
    body, float: 0.75, bob: 0.07, lean: 2.2, sit: "bench", seat: [0, 0.42, -0.22], shadow: [3.2, 3.2], trail: [0.72, 1, 0.86],
    sway: (time) => 0.03 * Math.sin(time * 1.3),
    move(dt, time, { speed, hovering, high, boost }, blow, burst) {
      const turn = time * (5 + Math.min(12, Math.abs(speed) * 0.2));
      lamps.forEach((m, i) => { const k = (((i - turn) % LAMPS) + LAMPS) % LAMPS; m.color.copy(k < 3 ? (hovering ? green : on) : dim); });
      reach += ((hovering || burst ? Math.min(9, high + 1.6) : 1.05) - reach) * Math.min(1, dt * 5);
      beam.scale.set(1, reach, 1);
      (beam.material as THREE.MeshBasicMaterial).opacity = hovering || burst ? 0.2 : 0.08;
      if (boost || burst) for (let i = 0; i < 2; i++) { const a = Math.random() * Math.PI * 2; blow(Math.sin(a) * 1.3, 0.8, Math.cos(a) * 1.3, Math.sin(a), -0.2, Math.cos(a), 0.3, 4); }
    },
  };
}
