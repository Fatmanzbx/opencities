import assert from "node:assert/strict";
import test from "node:test";
import { pieceOf as built } from "../../packages/opencities/src/builder/about.mjs";
import { pieceOf } from "../src/lib/about.ts";

test("the site looks for a building in the piece the builder put it in", () => {
  for (const id of ["w5", "w123456", "r7833034", "w1415647781"]) assert.equal(pieceOf(id), built(id));
});
