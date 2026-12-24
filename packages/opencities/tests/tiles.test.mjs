import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { stream } from '../src/engine/tiles.ts';

const demands = (...keys) => keys.map(key => ({ key, bytes: 1 }));

function fixture(t, options = {}) {
  const requests = [];
  const mounts = [];
  const drops = [];
  let changes = 0;
  const scheduler = stream({
    budget: 100,
    load(key, signal) {
      return new Promise((resolve, reject) => requests.push({ key, signal, resolve, reject }));
    },
    mount(key, bytes) {
      mounts.push(key);
      return { bytes, dispose: () => drops.push(key) };
    },
    change: () => changes++,
    ...options,
  });
  t.after(scheduler.dispose);
  return {
    ...scheduler, requests, mounts, drops,
    keys: () => requests.map(request => request.key),
    changes: () => changes,
  };
}

test('starts at most three distinct requests and uses the latest rank for the next slot', async t => {
  const tiles = fixture(t);
  tiles.update(demands('a', 'a', 'b', 'c', 'd', 'e'), []);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['a', 'b', 'c']);
  tiles.update(demands('a', 'b', 'c', 'e', 'd'), []);
  tiles.requests[2].resolve(1);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['a', 'b', 'c', 'e']);
  assert.deepEqual(tiles.status().active, ['c']);
});

test('new nearest demand can take a slot from outstanding slower work', async t => {
  const tiles = fixture(t);
  tiles.update(demands('a', 'b', 'c', 'd'), []);
  await setImmediate();
  tiles.update(demands('d', 'a', 'b', 'c'), []);
  await setImmediate();
  assert.equal(tiles.requests[2].signal.aborted, true);
  assert.deepEqual(tiles.keys(), ['a', 'b', 'c', 'd']);
});

test('warm entries are capped and re-evaluated without visible demand changes', async t => {
  const tiles = fixture(t);
  const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  tiles.update(demands(...keys), []);
  for (let index = 0; index < keys.length; index++) {
    await setImmediate();
    tiles.requests[index].resolve(1);
  }
  await setImmediate();

  tiles.update(demands('a'), ['unloaded', 'b', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  assert.deepEqual(tiles.status().active, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.deepEqual(tiles.drops, ['h']);

  tiles.update(demands('a'), ['g']);
  assert.deepEqual(tiles.status().active, ['a', 'g']);
  assert.deepEqual(tiles.keys(), keys);

  tiles.dispose();
  tiles.dispose();
  assert.deepEqual([...tiles.drops].sort(), keys);
  assert.deepEqual(tiles.status(), { active: [], pending: [], failed: [], bytes: 0 });
});

test('reserves ranked demand before warm geometry and corrects underestimated bytes', async t => {
  const tiles = fixture(t, { budget: 10 });
  tiles.update([{ key: 'warm', bytes: 7 }], []);
  await setImmediate();
  tiles.requests[0].resolve(7);
  await setImmediate();

  const ranked = [{ key: 'near', bytes: 6 }, { key: 'far', bytes: 4 }, { key: 'tiny', bytes: 2 }];
  tiles.update(ranked, ['warm']);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['warm', 'near', 'far']);
  assert.deepEqual(tiles.drops, ['warm']);
  tiles.requests[1].resolve(8);
  await setImmediate();
  assert.equal(tiles.requests[2].signal.aborted, true);
  assert.deepEqual(tiles.keys(), ['warm', 'near', 'far', 'tiny']);
  tiles.requests[2].resolve(4);
  tiles.requests[3].resolve(2);
  await setImmediate();
  assert.deepEqual(tiles.mounts, ['warm', 'near', 'tiny']);
  assert.equal(tiles.status().bytes, 10);
});

test('does not rediscover an actual size that cannot fit', async t => {
  const tiles = fixture(t, { budget: 10 });
  tiles.update([{ key: 'known oversized', bytes: 11 }, ...demands('underestimated')], []);
  await setImmediate();
  tiles.requests[0].resolve(11);
  await setImmediate();
  assert.deepEqual(tiles.mounts, ['underestimated']);
  assert.deepEqual(tiles.drops, ['underestimated']);
  assert.equal(tiles.status().bytes, 0);

  tiles.update([], []);
  tiles.update(demands('underestimated'), []);
  tiles.retry();
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['underestimated']);
});

test('ignores late completion after cancellation, reversal, and disposal', async t => {
  const tiles = fixture(t);
  tiles.update(demands('a'), []);
  await setImmediate();
  tiles.update(demands('b'), []);
  await setImmediate();
  tiles.update(demands('a', 'c'), []);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['a', 'b', 'a', 'c']);
  assert.ok(tiles.requests.slice(0, 2).every(request => request.signal.aborted));

  tiles.requests[0].resolve(2);
  tiles.requests[1].reject(new Error('late'));
  tiles.requests[2].resolve(3);
  await setImmediate();
  assert.deepEqual(tiles.mounts, ['a']);
  assert.equal(tiles.status().bytes, 3);
  tiles.dispose();
  assert.equal(tiles.requests[3].signal.aborted, true);
  tiles.requests[3].resolve(2);
  tiles.update(demands('c'), []);
  await setImmediate();
  assert.deepEqual(tiles.mounts, ['a']);
  assert.deepEqual(tiles.drops, ['a']);
});

test('a hanging load times out, lets other work progress, then fails after two retries', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tiles = fixture(t, { timeout: 20, budget: 1 });
  const ranked = demands('hang', 'next');
  tiles.update(ranked, []);
  await setImmediate();
  t.mock.timers.tick(20);
  await setImmediate();
  assert.equal(tiles.requests[0].signal.aborted, true);
  // Keep room for the retry without downloading a tile we would immediately evict.
  assert.deepEqual(tiles.keys(), ['hang']);
  t.mock.timers.tick(1000);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['hang', 'hang']);
  t.mock.timers.tick(20);
  await setImmediate();
  assert.deepEqual(tiles.status().failed, []);
  t.mock.timers.tick(3000);
  await setImmediate();
  t.mock.timers.tick(20);
  await setImmediate();
  assert.deepEqual(tiles.status().failed, ['hang']);
  assert.equal(tiles.requests[2].signal.aborted, true);
  assert.deepEqual(tiles.keys(), ['hang', 'hang', 'hang', 'next']);
  for (const request of tiles.requests) request.resolve(1);
  tiles.update(ranked, []);
  await setImmediate();
  t.mock.timers.tick(5000);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['hang', 'hang', 'hang', 'next']);
  assert.deepEqual(tiles.mounts, ['next']);

  tiles.retry();
  await setImmediate();
  assert.deepEqual(tiles.status().failed, []);
  assert.equal(tiles.keys().at(-1), 'hang');
});

test('leaving demand cancels backoff and returning starts a clean attempt', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tiles = fixture(t, { timeout: 5000 });
  tiles.update(demands('a'), []);
  await setImmediate();
  tiles.requests[0].reject(new Error('transient'));
  await setImmediate();
  assert.deepEqual(tiles.status().pending, ['a']);
  tiles.update([], ['a']);
  t.mock.timers.tick(1000);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['a']);

  tiles.update(demands('a'), []);
  await setImmediate();
  tiles.requests[1].reject(new Error('transient'));
  await setImmediate();
  t.mock.timers.tick(1000);
  await setImmediate();
  assert.deepEqual(tiles.keys(), ['a', 'a', 'a']);
  tiles.requests[2].resolve(1);
  await setImmediate();
  assert.deepEqual(tiles.status().active, ['a']);
});

test('state changes wake rendering and identical updates stay quiet', async t => {
  const tiles = fixture(t);
  tiles.update(demands('a'), []);
  await setImmediate();
  const pendingChanges = tiles.changes();
  assert.ok(pendingChanges > 0);
  tiles.update(demands('a'), []);
  assert.equal(tiles.changes(), pendingChanges);
  tiles.requests[0].resolve(1);
  await setImmediate();
  const mountedChanges = tiles.changes();
  assert.ok(mountedChanges > pendingChanges);
  tiles.update(demands('a'), []);
  assert.equal(tiles.changes(), mountedChanges);
  tiles.update([], []);
  assert.ok(tiles.changes() > mountedChanges);
});

test('an invalid measured size releases the mount and reports failure after retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tiles = fixture(t, { load: async () => Number.NaN });
  tiles.update(demands('a'), []);
  await setImmediate();
  t.mock.timers.tick(1000);
  await setImmediate();
  t.mock.timers.tick(3000);
  await setImmediate();
  assert.deepEqual(tiles.drops, ['a', 'a', 'a']);
  assert.deepEqual(tiles.status().failed, ['a']);
  assert.equal(tiles.status().bytes, 0);
});

test('many turns and reversals stay within budget and release each mount exactly once', async t => {
  const live = new Set();
  let duplicates = 0, releases = 0, mounts = 0;
  const tiles = fixture(t, {
    budget: 9,
    load: async key => key,
    mount(key) {
      if (live.has(key)) duplicates++;
      live.add(key);
      mounts++;
      return { bytes: 1 + Number(key) % 3, dispose() { live.delete(key); releases++; } };
    },
  });
  for (let i = 0; i < 500; i++) {
    const keys = Array.from({ length: 12 }, (_, k) => String((i * (i % 5 ? 1 : 17) + k) % 23));
    tiles.update(demands(...keys.slice(0, 6)), keys.slice(6));
    await setImmediate();
    const { bytes, active } = tiles.status();
    assert.ok(bytes <= 9 && active.every(key => keys.includes(key)));
    assert.deepEqual(new Set(active), live);
  }
  tiles.dispose();
  assert.equal(duplicates, 0);
  assert.equal(releases, mounts);
  assert.equal(live.size, 0);
});

test('a renderer failure is retried and cannot strand other squares', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tiles = fixture(t, {
    load: async key => key,
    mount(key) {
      if (key === 'broken') throw new Error('attach failed');
      return { bytes: 1, dispose() {} };
    },
  });
  tiles.update(demands('broken', 'near'), []);
  await setImmediate();
  assert.deepEqual(tiles.status().active, ['near']);
  t.mock.timers.tick(1000);
  await setImmediate();
  t.mock.timers.tick(3000);
  await setImmediate();
  assert.deepEqual(tiles.status().failed, ['broken']);
});

test('only the last try may use another source, and a manual retry starts over', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tries = [];
  let up = false;
  const tiles = fixture(t, { load: async (key, signal, last) => { tries.push(last); if (!up) throw new Error('offline'); return 1; } });
  tiles.update(demands('a'), []);
  await setImmediate();
  for (const wait of [1000, 3000]) { t.mock.timers.tick(wait); await setImmediate(); }
  assert.deepEqual(tries, [false, false, true]);
  assert.deepEqual(tiles.status().failed, ['a']);
  up = true;
  tiles.retry();
  await setImmediate();
  assert.deepEqual(tries, [false, false, true, false]);
  assert.deepEqual(tiles.status().active, ['a']);
});

test('a square finishing during teardown is released exactly once', async t => {
  let drops = 0;
  const tiles = fixture(t, {
    load: async () => 1,
    mount() { tiles.dispose(); return { bytes: 1, dispose() { drops++; } }; },
  });
  tiles.update(demands('a'), []);
  await setImmediate();
  assert.equal(drops, 1);
  assert.deepEqual(tiles.status().active, []);
});

test('recovery clears failures outside demand without restarting a hidden request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tiles = fixture(t);
  assert.equal(tiles.retry(), false);
  assert.equal(tiles.changes(), 0);
  tiles.update(demands('offscreen'), []);
  await setImmediate();
  for (const [index, delay] of [1000, 3000, 0].entries()) {
    tiles.requests[index].reject(new Error('offline'));
    await setImmediate();
    if (delay) {
      t.mock.timers.tick(delay);
      await setImmediate();
    }
  }
  assert.deepEqual(tiles.status().failed, ['offscreen']);
  tiles.update([], []);
  assert.deepEqual(tiles.status().failed, []);
  const before = tiles.changes();
  assert.equal(tiles.retry(), true);
  await setImmediate();
  assert.equal(tiles.changes(), before);
  assert.equal(tiles.requests.length, 3);
  assert.equal(tiles.retry(), false);
  tiles.update(demands('offscreen'), []);
  await setImmediate();
  assert.equal(tiles.keys().at(-1), 'offscreen');
  assert.equal(tiles.requests.length, 4);
});
