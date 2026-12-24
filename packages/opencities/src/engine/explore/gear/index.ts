import type * as THREE from "three";
import type { GearName } from "../kit.ts";
import { jetpackOf } from "../jetpack.ts";
import { balloonsOf } from "./balloons.ts";
import { birdOf } from "./bird.ts";
import { broomOf } from "./broom.ts";
import { cloudOf } from "./cloud.ts";

export type Gear = {
  before(): void;
  /** `open` is how much of the flying pose shows, `worn` how much of the gear, and `power` how hard it works. */
  after(open: number, worn: number, power: number, dt: number): void;
  /** Where its trail comes out, and which way. */
  nozzles(each: (at: THREE.Vector3, way: THREE.Vector3) => void): void;
  dispose(): void;
  /** How far the body leans forward at full speed, in radians. The jetpack leans most. */
  lean?: number;
  /** What it leaves behind: a color, how big each puff is, how fast it leaves and how many come each step at full power. */
  trail?: { color: [number, number, number]; big: number; fast: number; many: number };
};

const MAKERS: Record<GearName, (body: THREE.Object3D) => Gear> = { jetpack: jetpackOf, balloons: balloonsOf, bird: birdOf, broom: broomOf, cloud: cloudOf };
/** Call it while the body still rests as it was loaded. */
export const gearOf = (name: GearName, body: THREE.Object3D): Gear => MAKERS[name](body);
