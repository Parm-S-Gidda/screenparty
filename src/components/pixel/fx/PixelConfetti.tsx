"use client";

import { useEffect } from "react";
import { fx } from "./fx.ts";

/** Steady pixel-confetti rain while mounted (~count pieces on screen). Renders through the shared FX canvas. */
export function PixelConfetti({ count = 80 }: { count?: number }) {
  useEffect(() => fx.ambient("confettiRain", { count }), [count]);
  return null;
}
