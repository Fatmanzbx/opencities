// Reads a .glb file, the format Blender and most 3D programs can export, into loose triangles.
import sharp from "sharp";
import { PICTURES, repeated, sheetOf, soup } from "./detail.mjs";

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, READ = { 5120: ["readInt8", 1, 127], 5121: ["readUInt8", 1, 255], 5122: ["readInt16LE", 2, 32767], 5123: ["readUInt16LE", 2, 65535], 5125: ["readUInt32LE", 4, 1], 5126: ["readFloatLE", 4, 1] };
const byte = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
const multiply = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[Math.floor(i / 4) * 4 + k], 0));
/** One color seen through another. */
export const times = (a, b) => [16, 8, 0].reduce((c, k) => c * 256 + Math.round((((a >> k) & 255) * ((b >> k) & 255)) / 255), 0);
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function matrixOf({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) {
  if (matrix) return matrix;
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];
}

/** Which surface a material is, from its name first and its settings second. */
export function surfaceOf(m = {}) {
  const name = (m.name ?? "").toLowerCase(), pbr = m.pbrMetallicRoughness ?? {}, glows = (m.emissiveFactor ?? []).some((v) => v > 0.1);
  if (pbr.baseColorTexture) return glows || m.emissiveTexture ? 10 : 11;
  for (const [words, kind] of [[/glass|window|glazing/, 8], [/lamp|glow/, 9], [/brick/, 2], [/gold|gilt|brass/, 6], [/roof|slate|lead|copper|tile/, 3], [/metal|steel|iron|alumin|chrome/, 5], [/block|ashlar|masonry/, 0], [/stone|marble|concrete|plaster|stucco/, 1], [/paint/, 4]]) if (words.test(name)) return kind;
  if (glows) return 9;
  if (m.alphaMode === "BLEND") return 8;
  // The format's own default is fully metal, so only a written setting counts.
  return (pbr.metallicFactor ?? 0) > 0.5 && !pbr.metallicRoughnessTexture ? 5 : 7;
}

export async function readGlb(file) {
  if (file.length < 20 || file.readUInt32LE(0) !== 0x46546c67) throw new Error("This isn't a .glb file. Export your model as glTF Binary (.glb).");
  const long = file.readUInt32LE(12), g = JSON.parse(file.subarray(20, 20 + long).toString()), bin = file.subarray(28 + long);
  const cannot = (g.extensionsRequired ?? []).filter((e) => !["KHR_mesh_quantization", "KHR_texture_transform", "KHR_materials_unlit", "EXT_texture_webp"].includes(e));
  if (cannot.length) throw new Error(`This file uses ${cannot.join(", ")}, which isn't supported. Export it again without compression.`);
  const list = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = SIZE[a.type], [how, wide, most] = READ[a.componentType], step = v?.byteStride ?? n * wide, from = (v?.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float64Array(a.count * n);
    if (a.sparse || !v || (v.buffer ?? 0) !== 0) throw new Error("This file keeps some of its shape in a way that isn't supported. Export it again as one plain .glb file.");
    for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) { const q = bin[how](from + k * step + j * wide); out[k * n + j] = a.normalized ? Math.max(-1, q / most) : q; }
    return out;
  };
  // Every picture goes on one sheet.
  const pictures = new Map(), used = (g.materials ?? []).map((m) => m.pbrMetallicRoughness?.baseColorTexture?.index).filter((t) => t !== undefined).map((t) => g.textures[t].extensions?.EXT_texture_webp?.source ?? g.textures[t].source);
  for (const i of new Set(used)) {
    const im = g.images[i], v = g.bufferViews[im.bufferView];
    if (!v) throw new Error("This file's pictures are in separate files. Export it again with the pictures inside.");
    const { data, info } = await sharp(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)).resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).ensureAlpha().png().toBuffer({ resolveWithObject: true });
    const mean = await sharp(data).flatten({ background: "#888" }).stats();
    pictures.set(i, { data, w: info.width, h: info.height, mean: mean.channels.slice(0, 3).reduce((c, q) => c * 256 + Math.round(q.mean), 0) });
  }
  const kept = [...pictures.values()].slice(0, PICTURES), { sheet, spots } = await sheetOf(kept);

  const s = soup();
  const mesh = (m, at) => {
    const cof = [at[5] * at[10] - at[6] * at[9], at[6] * at[8] - at[4] * at[10], at[4] * at[9] - at[5] * at[8], at[2] * at[9] - at[1] * at[10], at[0] * at[10] - at[2] * at[8], at[1] * at[8] - at[0] * at[9], at[1] * at[6] - at[2] * at[5], at[2] * at[4] - at[0] * at[6], at[0] * at[5] - at[1] * at[4]];
    for (const p of m.primitives) {
      if ((p.mode ?? 4) !== 4) continue;
      const pos = list(p.attributes.POSITION), nor = p.attributes.NORMAL !== undefined ? list(p.attributes.NORMAL) : null, mat = g.materials?.[p.material] ?? {}, pbr = mat.pbrMetallicRoughness ?? {}, tex = pbr.baseColorTexture, kind = surfaceOf(mat), factor = pbr.baseColorFactor ?? [1, 1, 1, 1];
      const uvs = tex && p.attributes[`TEXCOORD_${tex.texCoord ?? 0}`] !== undefined ? list(p.attributes[`TEXCOORD_${tex.texCoord ?? 0}`]) : null, move = tex?.extensions?.KHR_texture_transform ?? {}, pic = tex && pictures.get(g.textures[tex.index].extensions?.EXT_texture_webp?.source ?? g.textures[tex.index].source);
      const shade = p.attributes.COLOR_0 !== undefined ? list(p.attributes.COLOR_0) : null, parts = shade ? SIZE[g.accessors[p.attributes.COLOR_0].type] : 0, index = p.indices !== undefined ? list(p.indices) : Array.from({ length: pos.length / 3 }, (_, i) => i);
      const tint = (v) => [0, 1, 2].reduce((c, j) => c * 256 + byte(factor[j] * (shade ? shade[v * parts + j] : 1)), 0);
      for (let i = 0; i + 2 < index.length; i += 3) {
        const three = [index[i], index[i + 1], index[i + 2]], q = three.map((v) => [0, 1, 2].map((j) => at[j] * pos[v * 3] + at[4 + j] * pos[v * 3 + 1] + at[8 + j] * pos[v * 3 + 2] + at[12 + j]));
        const u = q[1].map((e, j) => e - q[0][j]), w = q[2].map((e, j) => e - q[0][j]), own = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], size = Math.hypot(...own);
        if (size < 1e-7) continue;
        let uv = null;
        if (pic && uvs) {
          uv = three.map((v) => [uvs[v * 2] * (move.scale?.[0] ?? 1) + (move.offset?.[0] ?? 0), uvs[v * 2 + 1] * (move.scale?.[1] ?? 1) + (move.offset?.[1] ?? 0)]);
          // One that repeats too often, or doesn't fit on the sheet, shows its usual color instead.
          uv = kept.includes(pic) ? repeated(uv) : null;
        }
        three.forEach((v, k) => {
          const n = nor ? [0, 1, 2].map((j) => cof[j] * nor[v * 3] + cof[3 + j] * nor[v * 3 + 1] + cof[6 + j] * nor[v * 3 + 2]) : own, l = Math.hypot(...n) || 1;
          s.position.push(...q[k]);
          s.normal.push(...n.map((e) => e / l));
          s.uv.push(...(uv ? uv[k] : [0, 0]));
          s.color.push(pic && !uv ? times(pic.mean, tint(v)) : tint(v));
        });
        const under = kind < 10 ? kind : surfaceOf({ name: mat.name ?? "" });
        s.kind.push(uv ? kind : under === 7 && pic ? 1 : under);
        s.under.push(under === 7 ? 1 : under);
        s.picture.push(uv ? kept.indexOf(pic) : 0);
        s.flat.push(pic ? times(pic.mean, tint(three[0])) : 0);
      }
    }
  };
  const visit = (i, above) => { const n = g.nodes[i], at = multiply(above, matrixOf(n)); if (n.mesh !== undefined) mesh(g.meshes[n.mesh], at); for (const c of n.children ?? []) visit(c, at); };
  for (const i of g.scenes?.[g.scene ?? 0]?.nodes ?? []) visit(i, ONE);
  if (!s.kind.length) throw new Error("This file has no triangles in it.");
  return { soup: s, sheet, spots };
}
