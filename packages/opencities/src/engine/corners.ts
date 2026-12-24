import * as THREE from "three";

/**
 * Collects the triangles of a whole city, storing each repeated corner once.
 * Use it for any shape drawn for every building: it takes about a quarter less memory than loose triangles, and looks the same.
 * `layout` names what a corner holds and how many numbers each takes, such as `{ position: 3, normal: 3 }`, and `back` is how many earlier corners to compare with.
 */
export function cornersOf(layout: Record<string, number>, back = 4) {
  const parts = Object.entries(layout), wide = parts.reduce((n, [, size]) => n + size, 0);
  let list = new Float32Array(wide * 4096), order = new Uint32Array(8192), corners = 0, used = 0;
  /** Where the next corner's numbers go. */
  let to = 0, k = 0;
  return {
    start() {
      if ((corners + 1) * wide > list.length) { const more = new Float32Array(list.length * 2); more.set(list); list = more; }
      if (used === order.length) { const more = new Uint32Array(order.length * 2); more.set(order); order = more; }
      to = corners * wide;
      k = to;
    },
    add(a: number, b: number, c?: number, d?: number) {
      list[k++] = a;
      list[k++] = b;
      if (c !== undefined) list[k++] = c;
      if (d !== undefined) list[k++] = d;
    },
    /** Keeps the corner, or points at the same one if it was among the last few. A flat roof has as many corners as its outline, so it needs a longer look back. */
    end(far = back) {
      for (let i = corners - 1; i >= 0 && i >= corners - far; i--) {
        const from = i * wide;
        let j = 0;
        while (j < wide && list[from + j] === list[to + j]) j++;
        if (j === wide) { order[used++] = i; return; }
      }
      order[used++] = corners++;
    },
    done() {
      const g = new THREE.BufferGeometry();
      let at = 0;
      for (const [name, size] of parts) {
        const own = new Float32Array(corners * size);
        for (let i = 0; i < corners; i++) for (let j = 0; j < size; j++) own[i * size + j] = list[i * wide + at + j];
        g.setAttribute(name, new THREE.BufferAttribute(own, size));
        at += size;
      }
      return g.setIndex(new THREE.BufferAttribute(order.slice(0, used), 1));
    },
  };
}

/** The same shape in smaller numbers: 36 bytes a corner instead of 48, or 40 instead of 60 with paint. Positions, and what picks a wall's colors and windows, stay exact. `buildingVertex` in `shaders.ts` reads it. */
export function compact(g: THREE.BufferGeometry) {
  const count = g.attributes.position.count, normal = g.attributes.normal.array, about = g.attributes.aBuild.array, paint = g.attributes.aPaint?.array, order = g.index!.array;
  // Which way a wall faces, with its kind of wall and how much is known about it in the fourth number.
  const turn = new Int16Array(count * 4), low = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) turn[i * 4 + k] = Math.round(normal[i * 3 + k] * 32767);
    turn[i * 4 + 3] = about[i * 4 + 1] * 8 + about[i * 4 + 2];
    low[i * 2] = about[i * 4];
    low[i * 2 + 1] = about[i * 4 + 3];
  }
  g.deleteAttribute("normal");
  g.deleteAttribute("aBuild");
  g.setAttribute("aTurn", new THREE.BufferAttribute(turn, 4, true));
  g.setAttribute("aLow", new THREE.BufferAttribute(low, 2));
  if (paint) {
    const own = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) if (paint[i * 3] >= 0) { for (let k = 0; k < 3; k++) own[i * 4 + k] = Math.round(paint[i * 3 + k] * 255); own[i * 4 + 3] = 255; }
    g.setAttribute("aPaint", new THREE.BufferAttribute(own, 4, true));
  }
  if (count < 65536) g.setIndex(new THREE.BufferAttribute(new Uint16Array(order), 1));
  return g;
}

/** Lets go of the page's copy of a shape once the graphics chip has its own. Whoever needs the corners later makes the shape again. */
export function letGo(g: THREE.BufferGeometry) {
  g.computeBoundingSphere();
  for (const a of [...Object.values(g.attributes), g.index!] as THREE.BufferAttribute[]) a.onUpload(function (this: THREE.BufferAttribute) { (this as { array: unknown }).array = null; });
  return g;
}
