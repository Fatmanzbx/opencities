import { createAreaWindow } from "../../packages/opencities/src/engine/area-window.ts";
import { mountCity } from "../../packages/opencities/src/engine/view.ts";

const METERS = 111_320, LOOK_AHEAD = 1300, EDGE_RESERVE = 500, FLIGHT = 55, FADE = 270, DEADLINE = 20_000;
const YERBA_BUENA = [37.81, -122.367];

const wrap = (degrees) => ((degrees + 180) % 360 + 360) % 360 - 180;
const longitudeScale = (lat) => METERS * Math.cos(lat * Math.PI / 180);
const clamp = (value, high) => Math.max(0, Math.min(high, value));

function clearance(area, at) {
  const [lat, lon] = area.center;
  return area.reach - Math.max(Math.abs(at[0] - lat) * METERS, Math.abs(wrap(at[1] - lon)) * longitudeScale(lat));
}

export const covers = (area, at) => clearance(area, at) >= 0;

/** Stop short of a missing neighbor's edge, without stranding someone already closer to it. */
export function canAdvance(area, from, to, handoffWaiting) {
  const reserve = handoffWaiting ? Math.min(EDGE_RESERVE, Math.max(0, clearance(area, from))) : 0;
  return clearance(area, to) >= reserve;
}

export function makeRoute(points) {
  let total = 0;
  const legs = [];
  for (let i = 1; i < points.length; i++) {
    const [lat, lon] = points[i - 1], [nextLat, nextLon] = points[i];
    const north = nextLat - lat, east = wrap(nextLon - lon), scale = longitudeScale((lat + nextLat) / 2);
    const dy = north * METERS, dx = east * scale, length = Math.hypot(dx, dy);
    if (length > 0) {
      legs.push({ lat, lon, north, east, dx, dy, scale, length, start: total });
      total += length;
    }
  }
  if (!total) throw new Error("The route needs two different points.");
  return {
    total,
    at(meters) {
      if (meters <= 0) return [...points[0]];
      if (meters >= total) return [...points.at(-1)];
      const leg = legs.find((l) => meters <= l.start + l.length);
      const t = (meters - leg.start) / leg.length;
      return [leg.lat + leg.north * t, wrap(leg.lon + leg.east * t)];
    },
    closest([lat, lon]) {
      let best = Infinity, meters = 0;
      for (const leg of legs) {
        const x = wrap(lon - leg.lon) * leg.scale, y = (lat - leg.lat) * METERS;
        const t = clamp((x * leg.dx + y * leg.dy) / (leg.length ** 2), 1);
        const away = Math.hypot(x - leg.dx * t, y - leg.dy * t);
        if (away < best) { best = away; meters = leg.start + leg.length * t; }
      }
      return meters;
    },
  };
}

export function cameraFor(route, meters, bridge) {
  const side = meters < bridge ? bridge : route.total - bridge;
  const t = side > 0 ? clamp(Math.abs(meters - bridge) / side, 1) : 0;
  return { at: route.at(meters), facing: 45, rise: 0.55, distance: 620 + 230 * t * t * (3 - 2 * t), height: 38 };
}

async function start() {
  const response = await fetch("./region.json", { signal: AbortSignal.timeout(DEADLINE) });
  if (!response.ok) throw new Error(`The regional map index could not load (${response.status}).`);
  const region = await response.json(), route = makeRoute(region.route), bridge = route.closest(YERBA_BUENA);
  const areas = new Map(region.areas.map((area) => [area.id, area])), map = document.querySelector("#map"), track = document.querySelector("#track");
  const lifetime = new AbortController();
  const listen = (target, name, handler) => target.addEventListener(name, handler, { signal: lifetime.signal });
  let meters = 0, desired = 0, seeking = true, playing = false, reverse = false, waiting = true, released = 0;
  let shown = null, fade = 0, fadeFrame = 0, frame = 0, previous = 0, last = "";
  const direction = () => reverse ? -1 : 1;
  const pose = (m) => cameraFor(route, m, bridge);

  const viewWindow = createAreaWindow({
    areas: region.areas,
    load(id, signal) {
      const area = areas.get(id), node = document.createElement("div");
      node.className = "area";
      node.dataset.area = id;
      node.setAttribute("aria-hidden", "true");
      node.inert = true;
      Object.assign(node.style, { opacity: "0", pointerEvents: "none", zIndex: "0", transition: `opacity ${FADE}ms ease` });
      map.append(node);
      return new Promise((resolve, reject) => {
        let settled = false, remove = () => {};
        const clean = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); };
        const fail = (error) => {
          if (settled) return;
          settled = true;
          clean();
          remove();
          node.remove();
          reject(error);
        };
        const abort = () => fail(signal.reason);
        const timer = setTimeout(() => fail(new Error(`${area.name} took too long to open.`)), DEADLINE);
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) { abort(); return; }
        try {
          const initial = covers(area, route.at(desired)) ? desired : clamp(desired + direction() * LOOK_AHEAD, route.total);
          remove = mountCity(node, {
            place: id, base: "./places", requireSquares: true, label: `3D map of ${area.name}`, camera: pose(initial),
            onReady(city) {
              if (settled) return;
              settled = true;
              clean();
              // The layer owns the fade, so its canvas is opaque from the first frame.
              const canvas = node.querySelector("canvas");
              if (canvas) canvas.style.transition = "none";
              resolve({ node, canvas, city, remove, meter: initial });
            },
            onError: fail,
            onTileError: () => report(),
          });
        } catch (error) { fail(error); }
      });
    },
    release(value) {
      value.remove();
      value.node.remove();
      released++;
    },
    change() { synchronize(); report(); },
  });

  function snapshot() {
    const status = viewWindow.status();
    const views = viewWindow.loaded().map(({ id, value: { city } }) => ({ id, tiles: city.tileStatus(), scenery: city.sceneryStatus(), terrain: city.terrainStatus() }));
    const active = views.find((view) => view.id === status.active);
    const tileError = Boolean(active?.tiles?.failed.length || active?.scenery?.failed.length);
    return { meters, total: route.total, at: route.at(meters), playing, reverse, waiting, ...status, released, tileError, views };
  }

  function report() {
    if (lifetime.signal.aborted) return;
    const key = JSON.stringify(snapshot());
    if (key !== last) { last = key; window.dispatchEvent(new Event("crossing")); }
  }

  function pointer() {
    for (const { value } of viewWindow.loaded()) {
      const enabled = value === shown && !playing;
      value.node.style.pointerEvents = enabled ? "auto" : "none";
      value.node.setAttribute("aria-hidden", String(value !== shown));
      value.node.inert = value !== shown;
      if (value.canvas) value.canvas.tabIndex = enabled ? 0 : -1;
    }
  }

  function present(next) {
    if (!next || shown === next) return;
    clearTimeout(fade);
    cancelAnimationFrame(fadeFrame);
    const prior = shown;
    shown = next;
    if (prior) Object.assign(prior.node.style, { transition: "none", opacity: "1", zIndex: "1" });
    Object.assign(next.node.style, { transition: "none", opacity: "0", zIndex: "2" });
    pointer();
    // Commit the starting styles before reversing an in-progress handoff.
    void next.node.offsetWidth;
    fadeFrame = requestAnimationFrame(() => {
      Object.assign(next.node.style, { transition: `opacity ${FADE}ms ease`, opacity: "1" });
      fade = setTimeout(() => {
        if (prior) Object.assign(prior.node.style, { opacity: "0", zIndex: "0" });
      }, FADE);
    });
  }

  function synchronize(force = false) {
    const active = viewWindow.current();
    const { pending, failed } = viewWindow.status();
    const handoffWaiting = active?.value === shown && (pending !== null || failed !== null);
    waiting = !active || !canAdvance(areas.get(active.id), route.at(meters), route.at(desired), handoffWaiting);
    if (!waiting) {
      meters = desired;
      seeking = false;
      track.value = String(meters);
    }
    for (const { value } of viewWindow.loaded()) {
      if (value.meter === meters && !force) continue;
      value.city.setCamera(pose(meters));
      value.meter = meters;
    }
    present(active?.value);
    pointer();
  }

  function advance(next, force = false) {
    desired = clamp(next, route.total);
    viewWindow.update(route.at(desired), route.at(clamp(desired + direction() * LOOK_AHEAD, route.total)));
    synchronize(force);
    report();
  }

  function seek(next) {
    if (!Number.isFinite(next)) return;
    seeking = true;
    advance(next, true);
  }

  function tick(now) {
    frame = 0;
    if (!playing) return;
    const dt = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
    previous = now;
    if (!seeking) advance(meters + direction() * dt * route.total / FLIGHT);
    if (!waiting && !seeking && meters === (reverse ? 0 : route.total)) {
      playing = false;
      pointer();
      report();
    } else frame = requestAnimationFrame(tick);
  }

  function play() {
    playing = !playing;
    previous = 0;
    cancelAnimationFrame(frame);
    if (playing) {
      if (!seeking && meters === (reverse ? 0 : route.total)) seek(reverse ? route.total : 0);
      else advance(desired, true);
      frame = requestAnimationFrame(tick);
    }
    pointer();
    report();
  }

  function retry() {
    for (const { value } of viewWindow.loaded()) value.city.retryTiles();
    viewWindow.retry();
    advance(desired);
  }

  track.max = String(route.total);
  track.step = "any";
  listen(track, "input", () => seek(track.valueAsNumber));
  listen(document.querySelector("#start"), "click", () => seek(0));
  listen(document.querySelector("#end"), "click", () => seek(route.total));
  listen(document.querySelector("#bridge"), "click", () => seek(bridge));
  listen(document.querySelector("#play"), "click", play);
  listen(document.querySelector("#reverse"), "click", () => { reverse = !reverse; seeking = false; advance(meters); });
  listen(document.querySelector("#retry"), "click", retry);
  listen(window, "online", retry);
  const monitor = setInterval(report, 200);
  listen(window, "pagehide", (event) => {
    if (event.persisted) return;
    lifetime.abort();
    clearInterval(monitor);
    clearTimeout(fade);
    cancelAnimationFrame(fadeFrame);
    cancelAnimationFrame(frame);
    viewWindow.dispose();
  });
  window.crossing = { seek, snapshot };
  advance(0);
}

if (typeof window !== "undefined") void start().catch((error) => {
  window.dispatchEvent(new CustomEvent("crossingerror", { detail: error.message }));
});
