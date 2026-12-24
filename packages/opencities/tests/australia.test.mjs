import assert from "node:assert/strict";
import { test } from "node:test";
import { readHeights } from "../src/builder/australia.mjs";

/** A picture of 4 by 2 heights in two tiles. The second tile is left out, as the service does for open sea. */
function picture() {
  const b = Buffer.alloc(400), tags = [[256, 3, 1, 4], [257, 3, 1, 2], [258, 3, 1, 32], [259, 3, 1, 1], [322, 3, 1, 2], [323, 3, 1, 2], [324, 4, 2, 200], [325, 4, 2, 208], [339, 3, 1, 3]];
  b.write("II", 0, "latin1"); b.writeUInt16LE(42, 2); b.writeUInt32LE(8, 4); b.writeUInt16LE(tags.length, 8);
  tags.forEach(([tag, kind, count, v], i) => { const at = 10 + i * 12; b.writeUInt16LE(tag, at); b.writeUInt16LE(kind, at + 2); b.writeUInt32LE(count, at + 4); if (kind === 3) b.writeUInt16LE(v, at + 8); else b.writeUInt32LE(v, at + 8); });
  b.writeUInt32LE(300, 200); b.writeUInt32LE(16, 208);
  [1.5, 2.5, 3.5, -9999].forEach((v, i) => b.writeFloatLE(v, 300 + i * 4));
  return b;
}

test("ground heights from Australia, with the sea left out", () => {
  const { width, height, up } = readHeights(picture());
  assert.deepEqual([width, height], [4, 2]);
  assert.deepEqual([...up].map((v) => (Number.isNaN(v) ? null : v)), [1.5, 2.5, null, null, 3.5, null, null, null]);
  assert.throws(() => readHeights(Buffer.from("<html>an error page</html>")), /another form/);
});
