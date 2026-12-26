import assert from "node:assert/strict";
import test from "node:test";
import { EMOJI, isAvatar, limits, LONGEST, pack, read, roomIn, unpack, homeOf, deviceIn, EACH, CROWD } from "../src/rules.ts";

const here = { lat: 40.7061234, lon: -73.9969876, y: 41.25, turn: 1.5, air: true, hover: true, way: "coupe", coat: "blue" };
const at = pack(here), say = (m) => read(JSON.stringify(m));

test("a spot arrives as it was sent", () => {
  assert.deepEqual(unpack(at), here);
  assert.ok(Math.abs(unpack(pack({ ...here, turn: 1.5 + Math.PI * 8 })).turn - 1.5) < 0.01, "turns stay small");
  assert.ok(JSON.stringify({ t: "at", at }).length < LONGEST);
});
test("only what we know gets through", () => {
  assert.deepEqual(say({ t: "at", at, name: "hi" }), { t: "at", at });
  assert.deepEqual(say({ t: "join", avatar: "a+hero", note: "x" }), { t: "join", avatar: "a+hero" });
  for (const n of EMOJI.keys()) assert.deepEqual(say({ t: "emoji", n, text: "hello" }), { t: "emoji", n });
});
test("every emoji is there once", () => { assert.equal(new Set(EMOJI).size, EMOJI.length); assert.ok(EMOJI.length >= 50 && EMOJI.length <= 100); });
test("anything else is left out", () => {
  const bent = (i, v) => ({ t: "at", at: at.map((x, k) => (k === i ? v : x)) });
  for (const m of [null, 5, [], {}, { t: "chat", text: "hi" }, { t: "emoji", n: EMOJI.length }, { t: "emoji", n: -1 }, { t: "emoji", n: 0.5 }, { t: "emoji", n: "0" }, { t: "at" }, { t: "at", at: [...at, 1] },
    bent(0, 91), bent(0, "40"), bent(0, null), bent(1, 181), bent(2, 1e9), bent(3, 9), bent(4, 4), bent(4, 0.5), bent(5, "rocket"), bent(6, "pink"), bent(6, "toString"), bent(6, ["red"])]) assert.equal(say(m), null, JSON.stringify(m));
  for (const text of ["", "{", "ping", "x".repeat(LONGEST + 1), new ArrayBuffer(8), undefined]) assert.equal(read(text), null);
});
test("avatars come from the list", () => {
  for (const a of ["a", "i", "c+astronaut"]) assert.ok(isAvatar(a), a);
  for (const a of ["", "z", "a+", "a+hoodie", "a+hero+hero", "../a", "a+../x", 1, null]) assert.ok(!isAvatar(a), String(a));
});
test("a room belongs to a map", () => {
  assert.equal(roomIn("/us/new-york"), "us/new-york");
  assert.equal(roomIn("/connector/bay-bridge"), "connector/bay-bridge");
  for (const p of ["/", "/us", "/us/new-york/", "/us/new-york/1", "/US/x", "/us/a b", "/us/..", "/us/x/1/2"]) assert.equal(roomIn(p), null, p);
});
test("4 steps a second is fine for hours, and the ninth in a second is left out", () => {
  const allow = limits();
  for (let i = 0; i < 4 * 3600; i++) assert.equal(allow("at", i * 250), "ok");
  const quick = limits(), got = Array.from({ length: 12 }, () => quick("at", 5000));
  assert.deepEqual([got.filter((x) => x === "ok").length, got.at(-1)], [8, "skip"]);
  assert.equal(quick("at", 6001), "ok");
});
test("one emoji a second", () => {
  const allow = limits();
  assert.deepEqual([0, 500, 1000, 1500].map((t) => allow("emoji", t)), ["ok", "skip", "ok", "skip"]);
});
test("a flood ends", () => {
  const burst = limits();
  assert.equal(Array.from({ length: 101 }, () => burst(null, 0)).at(-1), "flood");
  const steady = limits();
  let ended = false;
  for (let i = 0; i < 400 && !ended; i++) ended = steady("at", i * 25) === "flood";
  assert.ok(ended, "40 a second doesn't go on");
});
test("one home counts as one address", () => {
  assert.equal(homeOf("203.0.113.7"), "203.0.113.7");
  assert.equal(homeOf("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), homeOf("2001:0DB8:1:2::5"));
  assert.notEqual(homeOf("2001:db8:1:2::5"), homeOf("2001:db8:1:3::5"));
  assert.equal(homeOf("2001:db8::1"), "2001:db8:0:0");
  assert.equal(homeOf("::1"), "0:0:0:0");
});
test("a name is a number from the list, never words", () => {
  const join = (name) => read(JSON.stringify({ t: "join", avatar: "a", name }));
  assert.equal(join(0).name, 0);
  assert.equal(join(99).name, 99);
  for (const bad of ["Panda", "5", -1, 100, 1.5, null, [1], {}]) assert.deepEqual(join(bad), { t: "join", avatar: "a" });
});
test("a browser's id is 32 hex digits, or nothing", () => {
  const id = "0123456789abcdef0123456789abcdef";
  assert.equal(deviceIn(`?d=${id}`), id);
  assert.equal(deviceIn(`?x=1&d=${id}`), id);
  for (const search of ["", "?d=", `?d=${id}0`, `?d=${id.slice(1)}`, `?d=${id.toUpperCase()}`, "?d=<script>", `?e=${id}`, `?d=${id.slice(0, 31)}%0a`]) assert.equal(deviceIn(search), null, search);
});
test("a classroom fits behind one address, and a browser gets two avatars", () => { assert.equal(EACH, 2); assert.equal(CROWD, 100); });
