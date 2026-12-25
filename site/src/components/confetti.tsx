"use client";
import { useEffect, useRef } from "react";

const COLORS = ["#f3c56b", "#0b5cad", "#1d6b4c", "#e4572e", "#7fb2dc", "#ffffff"];
export type Burst = { /** A new number starts a new burst. */ n: number; x: number; y: number; big?: boolean; /** A little more, for the third of five. */ more?: boolean };
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Paper thrown from a spot on the screen, for about a second, or three when a tour is finished. */
export function Confetti({ burst }: { burst: Burst }) {
  const canvas = useRef<HTMLCanvasElement>(null), { n, x, y, big, more } = burst;
  useEffect(() => {
    const c = canvas.current, to = c?.getContext("2d");
    if (!c || !to || still()) return;
    const k = Math.min(2, devicePixelRatio), w = innerWidth, h = innerHeight, LONG = big ? 3 : more ? 1.6 : 1.1, sources = big ? [[w * 0.1, h * 0.75, -1.15], [w * 0.9, h * 0.75, -2]] : [[x, y, -Math.PI / 2]];
    c.width = w * k; c.height = h * k;
    const bits = sources.flatMap(([x, y, way]) => Array.from({ length: big ? 90 : more ? 110 : 60 }, (_, i) => {
      const a = way + (Math.random() - 0.5) * (big ? 1.1 : 2.6), v = (big ? 650 : 260) + Math.random() * (big ? 650 : 380);
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: Math.random() * 6, rate: 4 + Math.random() * 10, size: 6 + Math.random() * 6, color: COLORS[i % COLORS.length] };
    }));
    let frame = 0, began = 0, last = 0;
    const draw = (now: number) => {
      began ||= last = now;
      const t = (now - began) / 1000, dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      to.setTransform(k, 0, 0, k, 0, 0);
      to.clearRect(0, 0, w, h);
      if (t >= LONG) return;
      to.globalAlpha = Math.min(1, (LONG - t) / 0.35);
      for (const b of bits) {
        b.vx *= 1 - 1.6 * dt; b.vy += (big ? 900 : 1000) * dt - b.vy * 1.1 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.spin += b.rate * dt;
        to.setTransform(k * Math.cos(b.spin), k * Math.sin(b.spin), -k * Math.sin(b.spin), k * Math.cos(b.spin), b.x * k, b.y * k);
        to.fillStyle = b.color;
        // It turns over as it falls, so it looks thinner and wider.
        to.fillRect(-b.size / 2, -b.size / 4, b.size, (b.size / 2) * Math.abs(Math.cos(b.spin * 1.7)) + 1);
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [n, x, y, big, more]);
  return <canvas ref={canvas} aria-hidden data-confetti={n} className="pointer-events-none fixed inset-0 z-[70] size-full" />;
}
