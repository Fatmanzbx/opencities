import * as THREE from "three";

/** A pretend headset, so VR can be tried on a computer without one: both eyes show side by side on the page. It is only loaded by the development server, for an address with ?vr=emulator, and never by the real site.
 *
 * The keys do what they do when roaming on a screen: WASD or the arrows walk, dragging looks around, Space goes up, H hovers or lands, Shift runs on the ground and comes down in the air, and Escape leaves. Only what a screen doesn't have gets keys of its own: Q and E turn a step, T is the trigger, and X hides the board. To test a headset's room, I, J, K and L walk in it, and C sits down. */
export const KEYS_HELP = "WASD or arrows: walk\nDrag: look around\nShift: run, or come down in the air\nSpace: go up\nH: hover or land\nQ, E: turn a step\nHold T and let go: jump to a spot\nX: show or hide this\nEsc: leave VR";

/** `flying` says whether the person is in the air, so H knows whether to rise or land. */
export function emulate(flying: () => boolean) {
  const keys = new Set<string>(), head = { x: 0, z: 0, yaw: 0, pitch: 0 };
  let live: EventTarget | null = null, risen = 0, landing = false;
  const any = (...codes: string[]) => codes.some((code) => keys.has(code)), shift = () => any("ShiftLeft", "ShiftRight");
  /** What each button of the controllers listens to. A tap on Space or H still rises for a moment. */
  const held: Record<string, () => boolean> = {
    trigger: () => keys.has("KeyT"), board: () => keys.has("KeyX"), none: () => false,
    grip: () => shift() || landing,
    up: () => !shift() && !landing && (keys.has("Space") || performance.now() < risen),
    down: () => { if (landing && !flying()) landing = false; return shift() || landing; },
  };
  const at = (m: THREE.Matrix4) => ({ matrix: new Float32Array(m.elements), inverse: { matrix: new Float32Array(m.clone().invert().elements) } });
  const headAt = () => new THREE.Matrix4().compose(new THREE.Vector3(head.x, keys.has("KeyC") ? 1.15 : 1.7, head.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(head.pitch, head.yaw, 0, "YXZ")), new THREE.Vector3(1, 1, 1));
  const handAt = (side: number) => headAt().multiply(new THREE.Matrix4().makeTranslation(side * 0.2, -0.22, -0.45));
  class Layer {
    framebuffer = null; framebufferWidth: number; framebufferHeight: number;
    constructor(_: unknown, gl: WebGL2RenderingContext) { this.framebufferWidth = gl.drawingBufferWidth; this.framebufferHeight = gl.drawingBufferHeight; }
    getViewport(view: { eye: string }) { const width = Math.floor(this.framebufferWidth / 2); return { x: view.eye === "left" ? 0 : width, y: 0, width, height: this.framebufferHeight }; }
  }
  const session = () => {
    const it = new EventTarget() as EventTarget & { end: () => Promise<void> }, press = (name: string) => { const on = held[name](); return { pressed: on, touched: on, value: Number(on) }; }, axis = (less: string[], more: string[]) => Number(any(...more)) - Number(any(...less));
    const hand = (handedness: "left" | "right", buttons: string[], axes: () => number[]) => ({ handedness, targetRayMode: "tracked-pointer", targetRaySpace: { side: handedness === "left" ? -1 : 1 }, gripSpace: null, profiles: ["generic-trigger-squeeze-thumbstick"], gamepad: { mapping: "xr-standard", connected: true, get buttons() { return buttons.map(press); }, get axes() { return axes(); } } });
    const inputSources = [hand("left", ["none", "grip", "none", "none", "board", "none"], () => [0, 0, axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]), axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"])]), hand("right", ["trigger", "none", "none", "none", "up", "down"], () => [0, 0, axis(["KeyQ"], ["KeyE"]), 0])];
    const state: Record<string, unknown> = { depthNear: 0.1, depthFar: 1000 };
    let over = false, met = false, before = performance.now();
    const tell = (type: string, more: object) => it.dispatchEvent(Object.assign(new Event(type), more));
    const frame = {
      getViewerPose() {
        const { framebufferWidth: w, framebufferHeight: h } = state.baseLayer as Layer, up = Math.tan(THREE.MathUtils.degToRad(45)), wide = (up * w) / 2 / h, n = state.depthNear as number, f = state.depthFar as number;
        const views = (["left", "right"] as const).map((eye, i) => ({ eye, transform: at(headAt().multiply(new THREE.Matrix4().makeTranslation((i - 0.5) * 0.064, 0, 0))), projectionMatrix: new Float32Array(new THREE.Matrix4().makePerspective(-wide * n, wide * n, up * n, -up * n, n, f).elements) }));
        return { transform: at(headAt()), views };
      },
      getPose: (space: { side: number }) => ({ transform: at(handAt(space.side)), emulatedPosition: false }),
    };
    const down = (e: KeyboardEvent) => { if (e.repeat || e.metaKey || e.ctrlKey) return; keys.add(e.code); if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      if (e.code === "Space") { landing = false; risen = performance.now() + 350; }
      if (e.code === "KeyH") { landing = flying(); risen = landing ? 0 : performance.now() + 1200; }
      if (e.code === "Escape") void it.end();
      if (e.code === "KeyT") tell("selectstart", { inputSource: inputSources[1], frame }); };
    const up = (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === "KeyT") tell("selectend", { inputSource: inputSources[1], frame }); };
    const drag = (e: PointerEvent) => { if (e.buttons !== 1) return; head.yaw -= e.movementX * 0.005; head.pitch = Math.max(-1.5, Math.min(1.5, head.pitch - e.movementY * 0.004)); };
    const blur = () => { keys.clear(); risen = 0; landing = false; };
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("pointermove", drag); addEventListener("blur", blur);
    live = it;
    return Object.assign(it, {
      inputSources, renderState: state, enabledFeatures: ["viewer", "local", "local-floor"], environmentBlendMode: "opaque", visibilityState: "visible",
      updateRenderState: (more: object) => { Object.assign(state, more); },
      requestReferenceSpace: async (type: string) => Object.assign(new EventTarget(), { type }),
      requestAnimationFrame: (f: (time: number, frame: unknown) => void) => requestAnimationFrame((time) => {
        if (over) return;
        if (!met) { met = true; tell("inputsourceschange", { added: inputSources, removed: [] }); }
        const dt = Math.min(0.05, Math.max(0, (time - before) / 1000)), x = axis(["KeyJ"], ["KeyL"]) * dt, z = axis(["KeyI"], ["KeyK"]) * dt;
        before = time;
        head.x += Math.cos(head.yaw) * x + Math.sin(head.yaw) * z; head.z += Math.cos(head.yaw) * z - Math.sin(head.yaw) * x;
        f(time, Object.assign(frame, { session: it }));
      }),
      cancelAnimationFrame: (id: number) => cancelAnimationFrame(id),
      async end() {
        if (over) throw new DOMException("The session has ended.", "InvalidStateError");
        over = true; live = null; blur();
        removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("pointermove", drag); removeEventListener("blur", blur);
        tell("end", {});
      },
    });
  };
  // The newer way to hand over pictures needs a real headset.
  const binding = (globalThis as { XRWebGLBinding?: { prototype: object } }).XRWebGLBinding;
  if (binding) Reflect.deleteProperty(binding.prototype, "createProjectionLayer");
  WebGL2RenderingContext.prototype.makeXRCompatible = async () => {};
  Object.defineProperty(globalThis, "XRWebGLLayer", { value: Layer, configurable: true, writable: true });
  Object.defineProperty(navigator, "xr", { configurable: true, value: Object.assign(new EventTarget(), { isSessionSupported: async (mode: string) => mode === "immersive-vr", requestSession: async () => { if (live) throw new DOMException("There is already a session.", "InvalidStateError"); return session(); } }) });
}
