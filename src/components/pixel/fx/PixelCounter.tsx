"use client";

import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./fx.ts";

/** Rolls a number toward `value` in whole steps (stepped, never a smooth tween). */
export function useCountUp(value: number, { steps = 8, stepMs = 60 } = {}) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    const from = shownRef.current;
    const set = (v: number) => { shownRef.current = v; setShown(v); };
    if (from === value) return;
    if (reducedMotion()) { const t = setTimeout(() => set(value), 0); return () => clearTimeout(t); }
    let i = 0;
    const id = setInterval(() => {
      i++;
      set(i >= steps ? value : Math.round(from + ((value - from) * i) / steps));
      if (i >= steps) clearInterval(id);
    }, stepMs);
    return () => clearInterval(id);
  }, [value, steps, stepMs]);
  return shown;
}

/** Score counter: each changed digit drops in with the stepped .px-digit roll. */
export function PixelCounter({ value, className }: { value: number; className?: string }) {
  const shown = useCountUp(value);
  const digits = String(shown).split("");
  return (
    <span className={className} style={{ display: "inline-flex", fontVariantNumeric: "tabular-nums" }}>
      <span className="sr-only">{value}</span>
      {digits.map((d, i) => (
        <span key={`${digits.length - i}:${d}`} className="px-digit" aria-hidden>{d}</span>
      ))}
    </span>
  );
}
