import type { WebGLRenderer } from "three";

/** Draws something that isn't for anyone's eyes, such as a shadow map. While someone wears a headset, three.js would otherwise draw it from where they look. */
export function aside(renderer: Pick<WebGLRenderer, "xr">, draw: () => void) {
  const { enabled } = renderer.xr;
  renderer.xr.enabled = false;
  try { draw(); } finally { renderer.xr.enabled = enabled; }
}
