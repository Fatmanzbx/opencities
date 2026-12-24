import * as THREE from "three";
import { flatten } from "../../packages/opencities/src/engine/data.ts";

const WIDTH = 9, EDGE = WIDTH / 2, CHUNK = 360, STEP = 4;
const START_RUNOUT = 12, END_RUNOUT = 18;
const ROOF = [[-5.12, 0], [-5.12, 4.1], [-4.1, 5.35], [-2.3, 5.95], [2.3, 5.95], [4.1, 5.35], [5.12, 4.1], [5.12, 0]];
const sameCenter = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-7;

function pointsBetween(from, to, step) {
  return Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step).concat(to);
}

function faces() {
  const positions = [], colors = [];
  return {
    quad(a, b, c, d, shade = 1) {
      for (const p of [a, b, c, a, c, d]) {
        positions.push(...p);
        colors.push(shade, shade, shade);
      }
    },
    mesh(group, name, material) {
      if (!positions.length) return;
      const geometry = new THREE.BufferGeometry()
        .setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
        .setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geometry.computeBoundingBox();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      group.add(mesh);
    },
  };
}

function surfacePaint(color, grain = false) {
  const material = new THREE.MeshBasicMaterial({ color, vertexColors: true, side: THREE.DoubleSide });
  if (grain) {
    material.onBeforeCompile = shader => {
      shader.vertexShader = "varying vec2 vBayGrain;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvBayGrain = position.xz;");
      shader.fragmentShader = `
        varying vec2 vBayGrain;
        float bayGritHash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
      ` + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        vec2 stone = vBayGrain * 4.8;
        vec2 cell = floor(stone), f = fract(stone);
        vec2 blend = f * f * (3.0 - 2.0 * f);
        float lower = mix(bayGritHash(cell), bayGritHash(cell + vec2(1.0, 0.0)), blend.x);
        float upper = mix(bayGritHash(cell + vec2(0.0, 1.0)), bayGritHash(cell + vec2(1.0)), blend.x);
        vec2 footprint = fwidth(stone);
        float resolve = 1.0 - smoothstep(0.27, 0.9, max(footprint.x, footprint.y));
        diffuseColor.rgb *= 1.0 + (mix(lower, upper, blend.y) - 0.5) * 0.105 * resolve;`);
    };
  }
  return material;
}

function cutPortals(scene, cross, entry, exit) {
  // The base terrain remains intact above the tunnel. Trim two short road
  // cuts where the stock elevation mesh otherwise crosses a tunnel mouth.
  const stations = [[entry - 48, entry + 21], [exit - 22, exit + 99]];
  const start = [], end = [];
  for (const [from, to] of stations) {
    const samples = pointsBetween(from, to, 16);
    for (let i = 0; i + 1 < samples.length; i++) {
      start.push(new THREE.Vector3(...cross(samples[i], 0, 0)));
      end.push(new THREE.Vector3(...cross(samples[i + 1], 0, 0)));
    }
  }
  const materials = new Set();
  scene.traverse(object => {
    const m = object.material;
    if (m?.uniforms?.uPaint && typeof m.fragmentShader === "string" && m.fragmentShader.includes("vec4 plain = texture2D(uPaint")) materials.add(m);
  });
  const undo = [];
  for (const material of materials) {
    const source = material.fragmentShader;
    material.uniforms.uBayPortalStart = { value: start };
    material.uniforms.uBayPortalEnd = { value: end };
    const cut = `
uniform vec3 uBayPortalStart[${start.length}];
uniform vec3 uBayPortalEnd[${end.length}];
bool bayPortal(vec3 p) {
  for (int i = 0; i < ${start.length}; i++) {
    vec3 a = uBayPortalStart[i], b = uBayPortalEnd[i];
    vec2 along = b.xz - a.xz;
    float t = clamp(dot(p.xz - a.xz, along) / dot(along, along), 0.0, 1.0);
    if (distance(p.xz, mix(a.xz, b.xz, t)) < 6.2 && p.y < mix(a.y, b.y, t) + 6.65) return true;
  }
  return false;
}
`;
    material.fragmentShader = cut + source.replace("vec4 plain = texture2D(uPaint", "if (bayPortal(vPos)) discard;\n    vec4 plain = texture2D(uPaint");
    material.needsUpdate = true;
    undo.push(() => {
      material.fragmentShader = source;
      delete material.uniforms.uBayPortalStart;
      delete material.uniforms.uBayPortalEnd;
      material.needsUpdate = true;
    });
  }
  return () => undo.forEach(restore => restore());
}

export function createRoad(route, profile) {
  const { samples, tunnel: [entry, exit], rails, areas } = profile;
  const areaOf = center => {
    const area = areas.find(candidate => sameCenter(candidate.center, center));
    if (!area) throw new Error("This scene does not have a Bay road profile.");
    return area;
  };
  const height = meters => {
    let lo = 0, hi = samples.length - 1;
    if (meters <= samples[lo][0]) return samples[lo][1];
    if (meters >= samples[hi][0]) return samples[hi][1];
    while (hi - lo > 1) {
      const i = (lo + hi) >>> 1;
      if (samples[i][0] <= meters) lo = i;
      else hi = i;
    }
    const [a, low] = samples[lo], [b, high] = samples[hi];
    return low + (high - low) * (meters - a) / (b - a);
  };
  const tunnel = meters => meters >= entry && meters <= exit;
  const localHeight = (meters, center) => height(meters) - areaOf(center).datum;

  function mount(scene, center) {
    const area = areaOf(center), flat = flatten(center), group = new THREE.Group();
    group.name = "Bay driving corridor";
    const from = area.from === 0 ? -START_RUNOUT : area.from;
    const to = area.to >= route.total ? route.total + END_RUNOUT : area.to;
    const material = {
      asphalt: surfacePaint("#454b53", true), white: surfacePaint("#e4e6df"), yellow: surfacePaint("#e4b552"),
      rail: surfacePaint("#8d979d"), concrete: surfacePaint("#8e999d"), light: surfacePaint("#fff0cf"),
    };

    const onRoute = m => { const [x, y] = flat(route.at(m)); return [x / 2, height(m) - area.datum, -y / 2]; };
    const world = m => {
      if (m >= 0 && m <= route.total) return onRoute(m);
      const end = m < 0 ? 0 : route.total, inside = m < 0 ? 2 : route.total - 2;
      const a = onRoute(end), b = onRoute(inside);
      return a.map((value, i) => value + (b[i] - value) * (m - end) / (inside - end));
    };
    const frames = new Map();
    const cross = (m, side, up) => {
      let frame = frames.get(m);
      if (!frame) {
        const [x, y, z] = world(m), [a, , b] = world(m - 2), [c, , d] = world(m + 2);
        const norm = Math.hypot(c - a, d - b) || 1;
        frame = [x, y, z, (b - d) / norm, (c - a) / norm];
        frames.set(m, frame);
      }
      const [x, y, z, u, v] = frame;
      return [x + side * u, y + up, z + side * v];
    };
    const stripe = (mesh, a, b, inner, outer, lift, shade = 1) =>
      mesh.quad(cross(a, inner, lift), cross(b, inner, lift), cross(b, outer, lift), cross(a, outer, lift), shade);
    const wall = (mesh, a, b, side, low, top, shade = 1) =>
      mesh.quad(cross(a, side, low), cross(a, side, top), cross(b, side, top), cross(b, side, low), shade);
    const repeated = (a, b, interval, length, draw) => {
      for (let at = Math.floor(a / interval) * interval; at < b; at += interval) {
        const start = Math.max(at, a), end = Math.min(at + length, b);
        if (end > start) draw(start, end);
      }
    };

    for (let first = from; first < to; first += CHUNK) {
      const last = Math.min(to, first + CHUNK), path = pointsBetween(first, last, STEP);
      const bed = faces(), paint = faces(), yellow = faces(), rail = faces(), concrete = faces(), lamp = faces();
      for (let i = 0; i + 1 < path.length; i++) {
        const a = path[i], b = path[i + 1], shade = tunnel((a + b) / 2) ? 0.69 : 1;
        stripe(bed, a, b, -EDGE, EDGE, 0, shade);
        stripe(yellow, a, b, -4.23, -4.09, 0.035, shade);
        stripe(paint, a, b, 4.09, 4.23, 0.035, shade);
      }
      repeated(first, last, 10, 3, (a, b) => stripe(paint, a, b, -0.07, 0.07, 0.04, tunnel((a + b) / 2) ? 0.82 : 1));
      for (const [railFrom, railTo] of [[rails[0], entry], [exit, rails[1]]]) {
        const lo = Math.max(first, railFrom), hi = Math.min(last, railTo);
        if (hi <= lo) continue;
        const runs = pointsBetween(lo, hi, STEP);
        for (let i = 0; i + 1 < runs.length; i++) for (const side of [-4.40, 4.40]) {
          const a = runs[i], b = runs[i + 1];
          wall(rail, a, b, side, 0.68, 0.92);
          stripe(rail, a, b, side - 0.06, side + 0.06, 0.92);
        }
        repeated(lo, hi, 7, 0.14, (a, b) => {
          for (const side of [-4.43, 4.43]) wall(rail, a, b, side, 0, 0.92, 0.78);
        });
      }
      const lo = Math.max(first, entry), hi = Math.min(last, exit);
      if (hi > lo) {
        const rings = pointsBetween(lo, hi, 3);
        for (let i = 0; i < rings.length - 1; i++) {
          const a = rings[i], b = rings[i + 1];
          for (let j = 0; j + 1 < ROOF.length; j++) {
            const [p, h] = ROOF[j], [q, k] = ROOF[j + 1];
            concrete.quad(cross(a, p, h), cross(b, p, h), cross(b, q, k), cross(a, q, k), j === 0 || j === ROOF.length - 2 ? 0.84 : 0.56);
          }
        }
        repeated(lo, hi, 11, 2.4, (a, b) => {
          stripe(lamp, a, b, -2.85, -2.57, 5.83);
          stripe(lamp, a, b, 2.57, 2.85, 5.83);
        });
      }

      // Flared concrete cuts continue beyond the lining at the two mouths.
      for (const [a, b, direction] of [[entry - 48, entry, 1], [exit, exit + 99, -1]]) {
        const lo = Math.max(first, a), hi = Math.min(last, b);
        if (hi <= lo) continue;
        const sections = pointsBetween(lo, hi, STEP);
        const ratio = m => direction > 0 ? (m - a) / (b - a) : (b - m) / (b - a);
        for (let i = 0; i + 1 < sections.length; i++) for (const side of [-1, 1]) {
          const a = sections[i], b = sections[i + 1], u = ratio(a), v = ratio(b), x = side * (6.2 - 1.08 * u), y = side * (6.2 - 1.08 * v);
          concrete.quad(cross(a, x, 0), cross(b, y, 0), cross(b, y, 0.5 + v * 3.6), cross(a, x, 0.5 + u * 3.6), 0.9);
        }
      }
      bed.mesh(group, "Bay road surface", material.asphalt);
      paint.mesh(group, "Bay road markings", material.white);
      yellow.mesh(group, "Bay roadway shoulder", material.yellow);
      rail.mesh(group, "Bay road guardrails", material.rail);
      concrete.mesh(group, "Yerba Buena tunnel lining", material.concrete);
      lamp.mesh(group, "Yerba Buena tunnel lights", material.light);
    }
    const restoreTerrain = entry >= from && exit <= to ? cutPortals(scene, cross, entry, exit) : () => {};
    scene.add(group);
    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      restoreTerrain();
      group.removeFromParent();
      group.traverse(object => { if (object.isMesh) object.geometry.dispose(); });
      for (const paint of Object.values(material)) paint.dispose();
    };
  }

  return { height, localHeight, tunnel, mount, end: center => areaOf(center).to };
}
