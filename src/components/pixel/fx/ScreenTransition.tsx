"use client";

import { useLayoutEffect, useRef } from "react";
import { artScale } from "./engine.ts";
import { reducedMotion } from "./fx.ts";

const STEPS = 8;
const STEP_MS = 45;
const COLOR = "#120f1c"; // night, deepest
const CELL = 4; // dissolve cell size in art px
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // 4x4 ordered threshold

/**
 * Phase-change wipe. When `trigger` changes the screen starts fully covered (before paint)
 * and uncovers in 8 stepped frames: a chunky ordered dissolve or a stepped iris.
 */
export function ScreenTransition({ trigger, variant = "dissolve" }: { trigger: unknown; variant?: "dissolve" | "iris" | "none" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // skip the first paint and same-trigger re-runs (dev StrictMode runs effects twice,
  // which a plain "first" flag mistakes for a change and wipes the first screen)
  const prev = useRef<{ v: unknown } | null>(null);

  useLayoutEffect(() => {
    const changed = prev.current !== null && prev.current.v !== trigger;
    prev.current = { v: trigger };
    if (!changed || variant === "none") return;
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || reducedMotion()) return;
    const s = artScale(window.innerWidth);
    const w = (c.width = Math.ceil(window.innerWidth / s));
    const h = (c.height = Math.ceil(window.innerHeight / s));
    c.style.width = `${w * s}px`;
    c.style.height = `${h * s}px`;
    ctx.imageSmoothingEnabled = false;
    const rMax = Math.ceil(Math.hypot(w, h) / 2);

    // k = remaining coverage, STEPS (full) .. 0 (clear)
    const draw = (k: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = COLOR;
      if (variant === "iris") {
        ctx.fillRect(0, 0, w, h);
        const r = Math.round(rMax * (1 - k / STEPS));
        const cx = w >> 1, cy = h >> 1;
        for (let dy = -r; dy <= r; dy++) {
          const half = Math.floor(Math.sqrt(r * r - dy * dy));
          ctx.clearRect(cx - half, cy + dy, half * 2 + 1, 1);
        }
      } else {
        for (let y = 0; y < h; y += CELL)
          for (let x = 0; x < w; x += CELL)
            if (BAYER[((y / CELL) % 4) * 4 + ((x / CELL) % 4)] < k * 2) ctx.fillRect(x, y, CELL, CELL);
      }
    };

    let k = STEPS;
    draw(k);
    const id = setInterval(() => {
      draw(--k);
      if (k <= 0) clearInterval(id);
    }, STEP_MS);
    return () => { clearInterval(id); ctx.clearRect(0, 0, w, h); };
  }, [trigger, variant]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{ position: "fixed", left: 0, top: 0, zIndex: 70, pointerEvents: "none", imageRendering: "pixelated" }}
    />
  );
}
