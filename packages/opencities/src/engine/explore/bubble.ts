import * as THREE from "three";
import type { Way } from "./kit.ts";

/** The size a bubble is planned in, how much sharper it is drawn, and how many seconds it stays unless another emoji takes its place. */
const SIZE = 192, SHARP = 2.5, LONG = 10;
const drawn = new Map<string, THREE.CanvasTexture>();
/** A white speech bubble with one emoji in it. Each one is drawn once. */
function picture(emoji: string) {
  const had = drawn.get(emoji);
  if (had) return had;
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!;
  canvas.width = canvas.height = SIZE * SHARP;
  g.scale(SHARP, SHARP);
  g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 10 * SHARP; g.shadowOffsetY = 4 * SHARP;
  g.fillStyle = "#fff";
  g.beginPath();
  g.roundRect(18, 12, SIZE - 36, SIZE - 52, 50);
  // The same way around as the bubble, or a gap is left where they meet.
  g.moveTo(SIZE / 2 + 18, SIZE - 44); g.lineTo(SIZE / 2, SIZE - 16); g.lineTo(SIZE / 2 - 18, SIZE - 44);
  g.fill();
  g.shadowColor = "transparent";
  g.font = `92px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#000";
  g.fillText(emoji, SIZE / 2, 12 + (SIZE - 52) / 2 + 6);
  const t = new THREE.CanvasTexture(canvas);
  // The city works in screen colors.
  t.colorSpace = THREE.NoColorSpace;
  drawn.set(emoji, t);
  return t;
}

/** How high over someone's feet there is room for a bubble, in meters. */
export const aboveHead = (way: Way) => ({ coupe: 1.7, balloons: 4, bird: 3.2, cloud: 2.4, carpet: 2.2, duck: 2.5, tub: 2.3, saucer: 2.5 } as Partial<Record<Way, number>>)[way] ?? 1.8;

/** Names and emoji are never hidden behind a building. */
const over = () => new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false });

/** What someone says, over their head for a while. */
export function bubbleOf() {
  const sprite = new THREE.Sprite(over()), still = matchMedia("(prefers-reduced-motion: reduce)");
  // Its tip touches the head: below it, the picture is empty.
  sprite.center.set(0.5, 14 / SIZE);
  sprite.renderOrder = 24;
  sprite.visible = false;
  let age = LONG;
  return {
    sprite,
    say(emoji: string) { sprite.material.map = picture(emoji); sprite.material.needsUpdate = true; age = 0; },
    /** `head` is just above the head. Far away it is drawn larger, so it can still be read. */
    step(dt: number, head: THREE.Vector3, eye: THREE.Vector3, scale = 1) {
      age += dt;
      sprite.visible = age < LONG;
      if (!sprite.visible) return;
      const pop = still.matches ? 1 : Math.min(1, age / 0.18), bounce = pop + (still.matches ? 0 : Math.sin(Math.min(1, age / 0.4) * Math.PI) * 0.15), size = Math.max(1.7, eye.distanceTo(head) * 0.17 * scale) * Math.max(0.01, bounce);
      sprite.scale.set(size, size, 1);
      sprite.position.copy(head);
      if (!still.matches) sprite.position.y += Math.sin(age * 3) * 0.03;
      sprite.material.opacity = Math.min(1, (LONG - age) / 0.5);
    },
    dispose() { sprite.removeFromParent(); sprite.material.dispose(); },
  };
}

/** How high a name is, for each meter away: about as wide as an emoji's bubble. */
export const NAME = 0.084;
/** Long names would be wider than a phone held upright. */
export const fits = (camera: THREE.PerspectiveCamera) => Math.min(1, Math.max(0.5, camera.aspect));

let pointer: THREE.CanvasTexture | null = null;
/** An arrow at the edge of the screen, toward someone who is out of view. */
export function arrowOf() {
  const sprite = new THREE.Sprite(over());
  sprite.renderOrder = 23;
  sprite.visible = false;
  return {
    sprite,
    /** `turn` is where it points, in radians from the right, against the clock. */
    show(at: THREE.Vector3, high: number, turn: number) {
      if (!pointer) {
        const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!;
        canvas.width = canvas.height = 128;
        g.beginPath(); g.moveTo(112, 64); g.lineTo(28, 16); g.lineTo(48, 64); g.lineTo(28, 112); g.closePath();
        g.lineJoin = "round"; g.lineWidth = 14; g.strokeStyle = "rgba(10,10,10,.8)"; g.stroke();
        g.fillStyle = "#f3c56b"; g.fill();
        pointer = new THREE.CanvasTexture(canvas);
        pointer.colorSpace = THREE.NoColorSpace;
      }
      if (!sprite.material.map) { sprite.material.map = pointer; sprite.material.needsUpdate = true; }
      sprite.material.rotation = turn;
      sprite.scale.set(high, high, 1);
      sprite.position.copy(at);
      sprite.visible = true;
    },
    dispose() { sprite.removeFromParent(); sprite.material.dispose(); },
  };
}

/** A name over someone's head. */
export function labelOf() {
  const sprite = new THREE.Sprite(over());
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 23;
  sprite.visible = false;
  let wide = 0;
  return {
    sprite,
    name(text: string) {
      sprite.material.map?.dispose();
      sprite.material.map = null;
      wide = 0;
      if (!text) return;
      const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!, font = "600 44px system-ui, sans-serif";
      g.font = font;
      canvas.width = Math.ceil(g.measureText(text).width) + 48; canvas.height = 72;
      // Changing the size clears what was set.
      g.font = font;
      g.fillStyle = "rgba(10,10,10,.72)";
      g.beginPath(); g.roundRect(0, 0, canvas.width, 72, 20); g.fill();
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(text, canvas.width / 2, 38);
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.NoColorSpace;
      sprite.material.map = t; sprite.material.needsUpdate = true;
      wide = canvas.width / 72;
    },
    /** How wide it is for its height. */
    get wide() { return wide; },
    /** Gives how much room it takes, so a bubble goes over it. */
    step(head: THREE.Vector3, eye: THREE.Vector3, seen: boolean, scale = 1) {
      sprite.visible = seen && wide > 0;
      const high = Math.max(0.2, eye.distanceTo(head) * NAME * scale);
      sprite.scale.set(high * wide, high, 1);
      sprite.center.set(0.5, 0);
      sprite.position.copy(head);
      return sprite.visible ? high * 1.15 : 0;
    },
    /** Puts it at the edge of the screen, by its middle. */
    aside(at: THREE.Vector3, high: number) { sprite.visible = wide > 0; sprite.center.set(0.5, 0.5); sprite.scale.set(high * wide, high, 1); sprite.position.copy(at); },
    dispose() { sprite.removeFromParent(); sprite.material.map?.dispose(); sprite.material.dispose(); },
  };
}
