import { type Listed, where } from "@/lib/brand";

const roll = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296); };

/** A fine line drawing for a place that has no picture yet: a skyline, or a park's ridges. */
function Drawing({ place }: { place: Listed }) {
  const r = roll(place.name), park = place.kind === "park";
  const skyline = (n: number, tall: number) => { let d = "M0 200"; for (let i = 0; i < n; i++) d += `V${(200 - 34 - r() * r() * tall * (1.25 - Math.abs(i / n - 0.5) * 1.6)).toFixed(1)}H${(((i + 1) * 320) / n).toFixed(1)}`; return `${d}V200Z`; };
  const [a, b, c, e] = [r() * 6, r() * 6, 0.6 + r() * 0.5, r() * 90 + 110];
  const ridge = (k: number) => { let d = "M-2 202"; for (let x = -2; x <= 322; x += 6) d += `L${x} ${(150 - k * 9 + 22 - (Math.max(0, Math.sin(x / 38 * c + a + k * 0.16)) * 46 + Math.sin(x / 13 + b + k * 0.5) * 5 + 30 * Math.exp(-(((x - e) / 60) ** 2))) * (1 - k * 0.055)).toFixed(1)}`; return `${d}L322 202Z`; };
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" className="size-full bg-[#0c0d0f]" fill="#0c0d0f" strokeWidth="1" aria-hidden>
      {park ? [7, 6, 5, 4, 3, 2, 1, 0].map((k) => <path key={k} d={ridge(k)} stroke={`rgb(140 214 170 / ${0.75 - k * 0.075})`} transform={`translate(0 ${-14 + k * 1})`} />)
        : [[26, 130, 0.28], [20, 100, 0.5], [15, 62, 0.85]].map(([n, tall, o]) => <path key={n} d={skyline(n, tall)} stroke={`rgb(255 214 140 / ${o})`} />)}
    </svg>
  );
}

export function PlaceCard({ place, current, onPick, onHover, lit }: { place: Listed; current?: boolean; onPick: (p: Listed) => void; onHover?: (id: string | null) => void; lit?: boolean }) {
  return (
    <button
      onClick={() => onPick(place)} aria-current={current || undefined}
      onPointerEnter={onHover && (() => onHover(place.id))} onPointerLeave={onHover && (() => onHover(null))} onFocus={onHover && (() => onHover(place.id))}
      className={`group relative block aspect-[8/5] w-full overflow-hidden rounded-lg text-left ring-offset-2 ring-offset-page [content-visibility:auto] ${current ? "ring-2 ring-blue" : lit ? "ring-2 ring-ink" : ""}`}
    >
      <span className="absolute inset-0 transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {place.picture ? <img src={`/places/${place.id}/preview-small.webp`} alt="" loading="lazy" className="size-full object-cover" /> : <Drawing place={place} />}
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/40 to-transparent px-3.5 pt-7 pb-2.5 text-white">
        <span className="block truncate text-lg leading-tight font-medium">{place.name}</span>
        <span className="block truncate text-[15px] leading-tight">{where(place)}</span>
      </span>
      {place.status === "draft" && <span className="absolute top-2 right-2 rounded-lg glass label rounded-md px-2 py-0.5">Draft</span>}
    </button>
  );
}
