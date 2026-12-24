export type Demand = { key: string; bytes: number };
export type Mounted = { bytes: number; dispose: () => void };

type Timer = ReturnType<typeof setTimeout>;
type Request = { controller: AbortController; deadline: Timer };

const MAX_REQUESTS = 3;
const MAX_WARM = 6;
const RETRY_DELAY = 150;

export function stream<T>(options: {
  budget: number;
  load: (key: string, signal: AbortSignal) => Promise<T>;
  mount: (key: string, value: T) => Mounted;
  change: () => void;
  timeout?: number;
}) {
  const mounted = new Map<string, Mounted>();
  const measured = new Map<string, number>();
  const requests = new Map<string, Request>();
  const backoffs = new Map<string, Timer>();
  const retried = new Set<string>();
  const failed = new Set<string>();
  let ranked = new Map<string, number>();
  let warm: string[] = [];
  let closed = false;
  let lastStatus = '';

  function status() {
    let bytes = 0;
    for (const tile of mounted.values()) bytes += tile.bytes;
    return {
      active: [...mounted.keys()],
      pending: [...requests.keys(), ...backoffs.keys()],
      failed: [...ranked.keys()].filter(key => failed.has(key)),
      bytes,
    };
  }

  function wake() {
    const current = JSON.stringify(status());
    if (current === lastStatus) return;
    lastStatus = current;
    options.change();
  }
  lastStatus = JSON.stringify(status());

  function drop(key: string) {
    const tile = mounted.get(key);
    mounted.delete(key);
    tile?.dispose();
  }

  function stop(key: string, request: Request) {
    requests.delete(key);
    clearTimeout(request.deadline);
    request.controller.abort();
  }

  function fail(key: string, request: Request) {
    if (requests.get(key) !== request) return;
    if (retried.has(key)) {
      failed.add(key);
      retried.delete(key);
    } else {
      retried.add(key);
      backoffs.set(key, setTimeout(() => {
        backoffs.delete(key);
        reconcile();
      }, RETRY_DELAY));
    }
    stop(key, request);
    reconcile();
  }

  function start(key: string) {
    const controller = new AbortController();
    const deadline = setTimeout(() => fail(key, request), options.timeout ?? 8000);
    const request = { controller, deadline };
    requests.set(key, request);

    // A request can settle after a deadline or after the camera has left and returned.
    void Promise.resolve().then(async () => {
      if (requests.get(key) !== request) return;
      let tile: Mounted;
      try {
        const value = await options.load(key, controller.signal);
        if (requests.get(key) !== request) return;
        tile = options.mount(key, value);
        if (!Number.isSafeInteger(tile.bytes) || tile.bytes < 0) {
          tile.dispose();
          fail(key, request);
          return;
        }
      } catch {
        fail(key, request);
        return;
      }
      if (requests.get(key) !== request) {
        tile.dispose();
        return;
      }
      requests.delete(key);
      clearTimeout(deadline);
      retried.delete(key);
      measured.set(key, tile.bytes);
      mounted.set(key, tile);
      reconcile();
    });
  }

  function reconcile() {
    if (closed) return;

    const keep = new Set<string>();
    const next = new Set<string>();
    let remaining = options.budget;
    for (const [key, estimate] of ranked) {
      if (failed.has(key)) continue;
      const bytes = measured.get(key) ?? estimate;
      if (!(bytes >= 0 && bytes <= remaining)) continue;
      remaining -= bytes;
      keep.add(key);
      if (!mounted.has(key) && !backoffs.has(key) && next.size < MAX_REQUESTS) next.add(key);
    }

    let warmCount = 0;
    for (const key of warm) {
      if (warmCount === MAX_WARM) break;
      if (ranked.has(key) || keep.has(key)) continue;
      const tile = mounted.get(key);
      if (!tile || tile.bytes > remaining) continue;
      remaining -= tile.bytes;
      keep.add(key);
      warmCount++;
    }

    for (const key of mounted.keys()) {
      if (!keep.has(key)) drop(key);
    }
    for (const [key, request] of requests) {
      if (!next.has(key)) stop(key, request);
    }
    for (const key of next) {
      if (!requests.has(key)) start(key);
    }
    wake();
  }

  function update(demand: Demand[], acceptable: string[]) {
    if (closed) return;
    ranked = new Map();
    for (const { key, bytes } of demand) {
      if (!ranked.has(key)) ranked.set(key, bytes);
    }
    warm = [...acceptable];
    for (const key of retried) {
      if (ranked.has(key)) continue;
      clearTimeout(backoffs.get(key));
      backoffs.delete(key);
      retried.delete(key);
    }
    reconcile();
  }

  function retry() {
    failed.clear();
    reconcile();
  }

  function dispose() {
    if (closed) return;
    closed = true;
    for (const [key, request] of requests) stop(key, request);
    for (const timer of backoffs.values()) clearTimeout(timer);
    backoffs.clear();
    retried.clear();
    failed.clear();
    measured.clear();
    ranked.clear();
    warm = [];
    for (const key of mounted.keys()) drop(key);
    wake();
  }

  return { update, retry, dispose, status };
}
