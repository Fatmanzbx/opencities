import { inside as inOutline } from "../builder/geo.mjs";

type Position = [lat: number, lon: number];
export type Area = { id: string; center: Position; reach: number; preferred?: Position[] };
type Resident<T> = { id: string; value: T };
type Pending = { id: string; controller: AbortController };

const METERS = 111_320;
const HYSTERESIS = 250;

/** Distance from the nearest edge, negative outside the square. */
function inside({ center: [lat, lon], reach }: Area, at: Position) {
  const north = Math.abs(at[0] - lat) * METERS;
  const turn = ((at[1] - lon + 180) % 360 + 360) % 360 - 180;
  const east = Math.abs(turn) * Math.cos(lat * Math.PI / 180) * METERS;
  return reach - Math.max(east, north);
}

/** Keep the visible map within a meter of its outline so position rounding cannot reverse a crossing. */
function prefers(outline: Position[], point: Position, current: boolean) {
  if (inOutline(point, outline)) return true;
  if (!current) return false;
  const [lat, lon] = point, north = 1 / METERS, east = north / Math.cos(lat * Math.PI / 180);
  return inOutline([lat + north, lon], outline) || inOutline([lat - north, lon], outline)
    || inOutline([lat, lon + east], outline) || inOutline([lat, lon - east], outline);
}

/** Retain the last usable area and one warm or loading neighbor. */
export function createAreaWindow<T>({ areas, first = null, load, release, change }: {
  areas: Area[];
  /** An area that is already open. */
  first?: { id: string; value: T } | null;
  load: (id: string, signal: AbortSignal) => Promise<T>;
  release: (value: T, id: string) => void;
  change: () => void;
}) {
  const byId = new Map(areas.map((area) => [area.id, area])), failures = new Set<string>();
  const releases: Resident<T>[] = [];
  let at: Position | undefined, ahead: Position | undefined;
  let active: Resident<T> | null = first, warm: Resident<T> | null = null, pending: Pending | null = null;
  let wanted: string | null = null, disposed = false, running = false, again = false;

  const loaded = () => [...(active ? [active] : []), ...(warm ? [warm] : [])];
  const status = () => ({
    active: active?.id ?? null,
    pending: pending?.id ?? null,
    failed: wanted !== null && failures.has(wanted) ? wanted : null,
    resident: loaded().map(({ id }) => id),
  });
  let last = JSON.stringify(status());

  function prefer(point?: Position) {
    if (!point) return null;
    let best: Area | null = null, margin = -Infinity;
    for (const area of byId.values()) {
      const here = inside(area, point);
      if (here >= 0 && area.preferred && prefers(area.preferred, point, area.id === active?.id)) return area.id;
      if (here >= 0 && here > margin) { best = area; margin = here; }
    }
    if (!best) return null;
    if (!active || best.id === active.id) return best.id;
    const incumbent = inside(byId.get(active.id)!, point);
    return incumbent >= 0 && margin - incumbent <= HYSTERESIS ? active.id : best.id;
  }

  function stop() {
    const request = pending;
    pending = null;
    request?.controller.abort();
  }

  function start(id: string) {
    const request = { id, controller: new AbortController() };
    pending = request;
    // Let updates and callbacks change their minds before opening the request.
    void Promise.resolve().then(async () => {
      if (pending !== request) return;
      let value: T;
      try {
        value = await load(id, request.controller.signal);
      } catch {
        if (pending !== request) return;
        pending = null;
        failures.add(id);
        run();
        return;
      }
      if (pending !== request) releases.push({ id, value });
      else {
        pending = null;
        warm = { id, value };
      }
      run();
    });
  }

  function reconcile() {
    const here = prefer(at);
    if (warm && warm.id === here) [active, warm] = [warm, active];
    const next = here !== null && here !== active?.id ? here : prefer(ahead);
    wanted = next !== active?.id ? next : null;
    if (pending && pending.id !== wanted) stop();
    if (wanted === null || pending || warm?.id === wanted || failures.has(wanted)) return;
    if (warm) { releases.push(warm); warm = null; }
    start(wanted);
  }

  // Abort, release and change can all call back into the controller. Reconcile from the
  // latest position once the callback returns, and notify only after the state settles.
  function run() {
    again = true;
    if (running) return;
    running = true;
    try {
      while (again) {
        again = false;
        if (!disposed) reconcile();
        for (const entry of releases.splice(0)) release(entry.value, entry.id);
        if (again || disposed) continue;
        const next = JSON.stringify(status());
        if (next !== last) { last = next; change(); }
      }
    } finally { running = false; }
  }

  return {
    update(point: Position, toward?: Position) {
      if (disposed) return;
      at = [...point];
      ahead = toward && [...toward];
      run();
    },
    current: () => active,
    loaded,
    status,
    retry() {
      if (disposed) return;
      failures.clear();
      run();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      releases.push(...loaded());
      active = warm = null;
      wanted = null;
      stop();
      run();
    },
  };
}
