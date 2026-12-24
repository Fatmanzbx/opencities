import { createAreaWindow } from "../../packages/opencities/src/engine/area-window.ts";
import { mountCity } from "../../packages/opencities/src/engine/view.ts";
import { covers, makeRoute } from "./journey.mjs";
import { createMotor } from "./motor.mjs";

const SF = "us/san-francisco";
const LOOK_AHEAD = 750, BRIDGE_ENTRY = 1320, EDGE_MARGIN = 20, DEADLINE = 20_000;

/** Keeps one car while the maps underneath it change. */
export function startDrive(region, road, carUrl, map) {
  const route = makeRoute(region.route), motor = createMotor(route);
  const areas = region.areas.map((area) => area.id === SF ? { ...area, reach: 3500 } : area);
  const byId = new Map(areas.map((area) => [area.id, area])), loading = new Map();
  let shown = null, waiting = true, released = 0, frame = 0, closed = false;

  const viewWindow = createAreaWindow({
    areas,
    load(id, signal) {
      const area = byId.get(id), node = document.createElement("div");
      node.className = "area";
      node.dataset.area = id;
      node.setAttribute("aria-hidden", "true");
      node.inert = true;
      Object.assign(node.style, { opacity: "0", pointerEvents: "none", zIndex: "0", transition: "none" });
      map.append(node);
      let removeCity = () => {};
      const layer = {
        id, area, node, city: null, vehicle: null, warmFrame: -1, arrived: null,
        remove() { layer.vehicle?.remove(); removeCity(); node.remove(); },
      };
      loading.set(id, layer);
      return new Promise((resolve, reject) => {
        let settled = false;
        const finish = (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          if (loading.get(id) === layer) loading.delete(id);
          if (error) { layer.remove(); reject(error); }
          else resolve(layer);
        };
        const abort = () => finish(signal.reason);
        const timer = setTimeout(() => finish(new Error(`${area.name} took too long to open.`)), DEADLINE);
        layer.arrived = () => finish();
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) { abort(); return; }
        const { meters, heading } = motor.snapshot();
        const initial = covers(area, route.at(meters)) ? meters : Math.min(meters + LOOK_AHEAD, route.total);
        try {
          removeCity = mountCity(node, {
            place: id, base: "./places", requireSquares: true, label: `3D map of ${area.name}`,
            camera: { at: route.at(initial), facing: heading, rise: 0.36, distance: 140, height: road.localHeight(initial, area.center) },
            async onReady(city) {
              if (settled) return;
              layer.city = city;
              const canvas = node.querySelector("canvas");
              if (canvas) { canvas.tabIndex = -1; canvas.style.transition = "none"; canvas.style.pointerEvents = "none"; }
              try {
                const vehicle = await city.attachVehicle(carUrl, road.mount);
                if (settled) { vehicle.remove(); return; }
                layer.vehicle = vehicle;
              } catch (error) { finish(error); }
            },
            onError: finish,
          });
          if (settled) removeCity();
        } catch (error) { finish(error); }
      });
    },
    release(layer) {
      layer.remove();
      released++;
    },
    change() {},
  });

  const layers = () => [...viewWindow.loaded().map(({ value }) => value), ...loading.values()];
  function update(state) {
    viewWindow.update(state.at, route.at(Math.min(route.total, state.meters + LOOK_AHEAD)));
  }

  function present(layer) {
    if (!layer || layer === shown || !layer.vehicle.ready()) return;
    if (shown) {
      shown.node.setAttribute("aria-hidden", "true");
      shown.node.inert = true;
      Object.assign(shown.node.style, { opacity: "0", pointerEvents: "none", zIndex: "0" });
    }
    shown = layer;
    layer.node.setAttribute("aria-hidden", "false");
    layer.node.inert = false;
    Object.assign(layer.node.style, { opacity: "1", pointerEvents: "auto", zIndex: "1" });
  }

  function safe(state, dt) {
    if (!shown?.vehicle.ready()) return false;
    if (state.finished) return true;
    const next = Math.min(route.total, state.meters + state.speed * dt + 24 * dt * dt);
    // A map can extend beyond the drivable surface. Keep braking room on the
    // modeled road even when only the next area's manifest is unavailable.
    const end = road.end(shown.area.center);
    if (end < route.total && next >= end - EDGE_MARGIN) return false;
    if (shown.id === SF && next >= BRIDGE_ENTRY) return false;
    return covers({ ...shown.area, reach: shown.area.reach - EDGE_MARGIN }, route.at(next));
  }

  function step(dt = 0, inputs) {
    if (closed) return snapshot();
    frame++;
    const before = motor.snapshot();
    const elapsed = Math.max(0, Math.min(0.24, Number.isFinite(dt) ? dt : 0));
    const canMove = safe(before, elapsed);
    const state = canMove && elapsed ? motor.step(elapsed, inputs) : before;
    update(state);
    const slope = (road.height(state.meters + 2) - road.height(state.meters - 2)) / 4;
    for (const layer of layers()) {
      if (!layer.vehicle) continue;
      layer.vehicle.pose({ ...state, dt: canMove ? elapsed : 0, height: road.localHeight(state.meters, layer.area.center), slope });
      if (!loading.has(layer.id)) continue;
      // Let a frame render with the current pose before the loaded area may replace the visible one.
      if (!layer.vehicle.ready()) layer.warmFrame = -1;
      else if (layer.warmFrame < 0) layer.warmFrame = frame;
      else if (layer.warmFrame < frame) layer.arrived();
    }
    present(viewWindow.current()?.value);
    waiting = !safe(state, elapsed);
    return snapshot();
  }

  function snapshot() {
    const state = motor.snapshot(), status = viewWindow.status();
    let bytes = 0, squares = 0, tileError = false;
    for (const { city } of layers()) {
      if (!city) continue;
      const tiles = city.tileStatus(), scenery = city.sceneryStatus?.();
      bytes += (tiles?.bytes ?? 0) + (scenery?.bytes ?? 0);
      squares += tiles?.active.length ?? 0;
      tileError ||= Boolean(tiles?.failed.length || scenery?.failed.length);
    }
    return {
      ...state, ready: Boolean(shown), waiting, active: shown?.id ?? null,
      pending: status.pending ?? (status.active !== shown?.id ? status.active : null),
      failed: status.failed, resident: status.resident, released, tileError, bytes, squares,
      height: road.height(state.meters), tunnel: road.tunnel(state.meters), total: route.total,
    };
  }

  update(motor.snapshot());
  return {
    step, snapshot,
    retry() {
      if (closed) return;
      for (const { city } of layers()) city?.retryTiles();
      viewWindow.retry();
    },
    dispose() {
      if (closed) return;
      closed = true;
      viewWindow.dispose();
      shown = null;
      waiting = true;
    },
  };
}
