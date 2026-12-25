"use client";
import { type CityView, mountCity } from "opencities/engine";
import { mountWorld, type WorldStatus, type WorldView } from "opencities/world";
import { useEffect, useRef, useState } from "react";

type Pose = ReturnType<WorldView["pose"]>;
const VIEWS: Record<string, Pose> = {
  "City Hall": { at: [39.9528, -75.16565], facing: 299, distance: 1010, rise: 0.33 },
  "The bridge": { at: [39.9529, -75.1335], facing: 280, distance: 1500, rise: 0.3 },
  Camden: { at: [39.94645, -75.12285], facing: 310, distance: 1950, rise: 0.43 },
  "Woods in the distance": { at: [39.968, -75.187], facing: 315, distance: 1600, rise: 0.22 },
  "Both cities": { at: [39.9495, -75.14], facing: 0, distance: 6500, rise: 0.8 },
};

/** The shared map and today's, one at a time from the same spot, so only one is ever drawn. */
export function SharedMap() {
  const box = useRef<HTMLDivElement>(null), pose = useRef<() => Pose>(() => VIEWS["City Hall"]);
  const [at, setAt] = useState({ shared: true, pose: VIEWS["City Hall"] }), [status, setStatus] = useState<WorldStatus | null>(null), [error, setError] = useState("");
  useEffect(() => {
    const el = box.current!;
    setError("");
    if (at.shared) {
      const view = mountWorld(el, { camera: at.pose, onStatus: setStatus, onError: (e) => setError(e.message) });
      pose.current = view.pose;
      return view.remove;
    }
    pose.current = () => at.pose;
    return mountCity(el, {
      place: at.pose.at[1] < -75.1353 ? "us/philadelphia" : "us/camden", base: "/places", camera: at.pose, onError: (e) => setError(e.message),
      onReady: (view: CityView) => { pose.current = () => { const { goal } = view.gaze(); return { at: goal.at, facing: (-goal.angle * 180) / Math.PI, rise: goal.rise, distance: goal.distance }; }; },
    });
  }, [at]);
  const button = (on: boolean) => `rounded-full px-4 py-2 text-sm font-medium ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"}`;
  return (
    <main className="fixed inset-0">
      <div ref={box} className="absolute inset-0" />
      <div className="absolute left-4 top-4 flex flex-wrap gap-2">
        <button type="button" className={button(at.shared)} onClick={() => setAt({ shared: true, pose: pose.current() })}>Shared map</button>
        <button type="button" className={button(!at.shared)} onClick={() => setAt({ shared: false, pose: pose.current() })}>Today&apos;s map</button>
      </div>
      <div className="absolute bottom-10 left-4 flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([name, to]) => <button type="button" key={name} className={button(false)} onClick={() => setAt({ shared: at.shared, pose: { ...to } })}>{name}</button>)}
      </div>
      <p className="absolute right-4 top-4 rounded-full bg-white px-4 py-2 text-sm text-neutral-900" role="status">
        {error || (at.shared ? (status ? `${status.full} full tiles, ${status.simple} simple${status.waiting ? `, ${status.waiting} loading` : ""}${status.failed ? `, ${status.failed} failed` : ""}` : "Loading") : "Today's map")}
      </p>
    </main>
  );
}
