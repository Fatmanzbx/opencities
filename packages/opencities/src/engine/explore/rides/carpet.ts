import * as THREE from "three";
import { shapesOf } from "../shapes.ts";
import type { Design } from "./base.ts";

const WIDE = 1.7, LONG = 2.7;

/** The rug's pattern, drawn fresh: a deep red field, a gold border and a row of diamonds. */
function woven() {
  const c = document.createElement("canvas"), w = (c.width = 256), h = (c.height = 400), p = c.getContext("2d")!;
  p.fillStyle = "#8f1f2c"; p.fillRect(0, 0, w, h);
  p.strokeStyle = "#e3b34a"; p.lineWidth = 14; p.strokeRect(13, 13, w - 26, h - 26);
  p.strokeStyle = "#20466f"; p.lineWidth = 8; p.strokeRect(30, 30, w - 60, h - 60);
  p.strokeStyle = "#f1dfae"; p.lineWidth = 2; p.strokeRect(40, 40, w - 80, h - 80);
  const diamond = (x: number, y: number, r: number, color: string) => { p.fillStyle = color; p.beginPath(); p.moveTo(x, y - r * 1.3); p.lineTo(x + r, y); p.lineTo(x, y + r * 1.3); p.lineTo(x - r, y); p.fill(); };
  for (const y of [96, 200, 304]) { diamond(w / 2, y, 44, "#e3b34a"); diamond(w / 2, y, 31, "#20466f"); diamond(w / 2, y, 16, "#f1dfae"); }
  for (const y of [148, 252]) for (const x of [70, w - 70]) diamond(x, y, 15, "#e3b34a");
  for (let i = 0; i < 12; i++) for (const x of [52, w - 52]) diamond(x, 60 + i * 25.5, 5, "#f1dfae");
  const t = new THREE.CanvasTexture(c);
  // The city works in screen colors, so the picture is used as it is.
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A flying carpet. The cloth ripples from front to back, and faster the faster it goes. */
export function carpet(): Design {
  const body = new THREE.Group(), cloth = new THREE.PlaneGeometry(WIDE, LONG, 10, 22).rotateX(-Math.PI / 2), rug = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ map: woven(), side: THREE.DoubleSide }));
  rug.renderOrder = 10; rug.frustumCulled = false;
  const at = cloth.attributes.position as THREE.BufferAttribute, flat = Float32Array.from(at.array as Float32Array);
  // Tassels hang from both short ends.
  const ends = [-1, 1].map((s) => {
    const shapes = shapesOf();
    for (let i = 0; i < 15; i++) shapes.add(new THREE.CylinderGeometry(0.012, 0.02, 0.17, 5).rotateX(-s * 1.25).translate(-WIDE / 2 + 0.05 + (i * (WIDE - 0.1)) / 14, -0.03, s * 0.08), 0xe8c765);
    const fringe = shapes.mesh(10), spots = fringe.geometry.attributes.position as THREE.BufferAttribute;
    fringe.frustumCulled = false;
    fringe.position.z = (s * LONG) / 2;
    body.add(fringe);
    return { spots, still: Float32Array.from(spots.array as Float32Array), s };
  });
  body.add(rug);
  let phase = 0;
  const wave = (x: number, z: number) => { const edge = 0.35 + 0.65 * Math.min(1, Math.hypot(x / 0.5, z / 0.75) * 0.6); return edge * (0.045 * Math.sin(z * 3.4 - phase) + 0.03 * Math.sin(x * 4 + z * 1.6 - phase * 0.7)); };
  return {
    body, float: 0.55, bob: 0.06, lean: 1.5, sit: "cross", seat: [0, -0.6, -0.1], shadow: [2.3, 3.4], trail: [1, 0.86, 0.45],
    move(dt, _time, { speed, air, hovering, boost }, blow, burst) {
      phase += dt * (3.5 + Math.min(6, Math.abs(speed) * 0.09));
      for (let i = 0; i < at.count; i++) at.setY(i, wave(flat[i * 3], flat[i * 3 + 2]));
      at.needsUpdate = true;
      cloth.computeVertexNormals();
      // Each tassel moves with the bit of cloth it hangs from.
      for (const { spots, still, s } of ends) { for (let i = 0; i < spots.count; i++) spots.setY(i, still[i * 3 + 1] + wave(still[i * 3], (s * LONG) / 2)); spots.needsUpdate = true; }
      // A little gold dust from the back corners when it flies or hurries.
      if (hovering || burst || boost || (air && Math.random() < 0.5)) for (const x of [-0.7, 0.7]) blow(x, 0, -LONG / 2, 0, 0.1, -1, 0.14, 2.5);
    },
  };
}
