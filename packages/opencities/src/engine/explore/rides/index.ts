import type * as THREE from "three";
import type { buildLight } from "../../light.ts";
import type { Seat } from "../avatar.ts";
import type { Going } from "./base.ts";

import { type PaintName, PAINTS, type RideName } from "../kit.ts";

export type Ride = {
  group: THREE.Object3D; jets: THREE.Object3D;
  jump(roll: number): void; land(speed: number): void; pose(dt: number, going: Going): void; dispose(): void;
  /** Open rides show the person sitting on them: how they sit, and where. The coupe has neither. */
  sit?: Seat; seat?: THREE.Object3D;
};

/** Loads one ride. Each comes in its own file, so nobody downloads the ones they didn't choose. `url` is the coupe's model. */
export async function loadRide(name: RideName, paint: PaintName, url: string, renderer: THREE.WebGLRenderer, light: ReturnType<typeof buildLight>["uniforms"], lit = false): Promise<Ride> {
  if (name === "coupe") return (await import("../car.ts")).loadCar(url, renderer, light, PAINTS[paint], lit);
  const { rideOf } = await import("./base.ts");
  const design = name === "carpet" ? (await import("./carpet.ts")).carpet() : name === "duck" ? (await import("./duck.ts")).duck() : name === "tub" ? (await import("./tub.ts")).tub() : (await import("./saucer.ts")).saucer();
  return rideOf(renderer, light, design);
}
