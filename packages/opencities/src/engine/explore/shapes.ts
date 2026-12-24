import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** A color as the city's own pictures have it, so nothing comes out washed. */
export const paint = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

/** Collects simple shapes, each in one color, and joins them into one mesh. */
export function shapesOf() {
  const parts: THREE.BufferGeometry[] = [];
  return {
    add(g: THREE.BufferGeometry, hex: number) {
      const flat = g.index ? g.toNonIndexed() : g, c = paint(hex), n = flat.attributes.position.count, colors = new Float32Array(n * 3);
      if (flat !== g) g.dispose();
      flat.deleteAttribute("uv");
      for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
      flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      parts.push(flat);
      return flat;
    },
    /** The joined shape. `order` is when it is drawn: 10 for something to ride, 12 for something worn. */
    mesh(order: number, more: THREE.MeshLambertMaterialParameters = {}) {
      const shape = mergeGeometries(parts), solid = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ vertexColors: true, ...more }));
      parts.forEach((g) => g.dispose());
      parts.length = 0;
      solid.renderOrder = order;
      solid.frustumCulled = false;
      return solid;
    },
  };
}

/** A ball stretched to a size, at a spot. */
export const ball = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, round = 16) => new THREE.SphereGeometry(1, round, Math.max(6, round >> 1)).scale(rx, ry, rz).translate(x, y, z);

/** A thin rod from one spot to another. */
export function rod(from: THREE.Vector3, to: THREE.Vector3, thick: number, sides = 6) {
  const long = from.distanceTo(to), g = new THREE.CylinderGeometry(thick, thick, long, sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  return g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
}

/** Frees every shape and material under something. */
export function free(o: THREE.Object3D) {
  o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) { (x as THREE.MeshLambertMaterial).map?.dispose(); x.dispose(); } } });
}
