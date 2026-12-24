import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("reading something again doesn't reuse an old answer", async () => {
  const folder = mkdtempSync(join(tmpdir(), "net-")), real = globalThis.fetch;
  process.env.OPENCITIES_CACHE = folder;
  let asked = 0;
  globalThis.fetch = async () => new Response(JSON.stringify({ n: ++asked }));
  try {
    const { getJson, RECENT } = await import("../src/builder/net.mjs"), url = "https://example.org/a";
    assert.equal((await getJson(url)).n, 1);
    assert.equal((await getJson(url, { maxAge: RECENT })).n, 1, "a recent answer is kept");
    const [file] = readdirSync(folder), old = new Date(Date.now() - RECENT - 1000);
    utimesSync(join(folder, file), old, old);
    assert.equal((await getJson(url)).n, 1);
    assert.equal((await getJson(url, { maxAge: RECENT })).n, 2);
  } finally { globalThis.fetch = real; rmSync(folder, { recursive: true }); }
});
