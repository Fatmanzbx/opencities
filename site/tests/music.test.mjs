import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { listening, roundOf, SHARED, THEMES } from "../src/lib/music.ts";

test("a place's own tune comes first, then every shared track once", () => {
  const round = roundOf("us/chicago");
  assert.equal(round[0], "places/us-chicago");
  assert.deepEqual(round.slice(1).sort(), [...SHARED].sort());
});
test("a replaced tune has a new name, so browsers don't play the old one", () => assert.equal(roundOf("us/scottsdale")[0], "places/us-scottsdale-2"));
test("the shared tracks are shuffled", () => {
  assert.notDeepEqual(roundOf("us/chicago", () => 0), roundOf("us/chicago", () => 0.99));
  assert.deepEqual(SHARED[0], "late-night-city");
});
test("a place without a tune still has music", () => assert.deepEqual(roundOf("us/nowhere").sort(), [...SHARED].sort()));
test("every tune belongs to a place on the map", () => { for (const id of THEMES) assert.ok(existsSync(new URL(`../../places/${id}/place.json`, import.meta.url)), id); });
test("listening is told once, even when a track goes on after a hidden tab", () => {
  const told = [], heard = listening((h) => told.push(h));
  heard.stop(9, "left");
  heard.start("us/chicago", "slow-soul");
  heard.stop(20.2, "left"); heard.stop(20.2, "left"); heard.stop(20.6, "changed place"); heard.stop(50.2, "skipped");
  heard.start("fr/paris", "dub-jazz"); heard.stop(NaN, "failed"); heard.stop(5, "turned off");
  assert.deepEqual(told, [
    { place: "us/chicago", track: "slow-soul", seconds: 20, ended: "left" },
    { place: "us/chicago", track: "slow-soul", seconds: 30, ended: "skipped" },
    { place: "fr/paris", track: "dub-jazz", seconds: 5, ended: "turned off" },
  ]);
});
