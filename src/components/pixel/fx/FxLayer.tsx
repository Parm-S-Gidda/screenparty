"use client";

import { useEffect, useRef } from "react";
import { styleCanvas } from "./engine.ts";
import { engine } from "./fx.ts";

/** Mount once per page: the shared low-res FX canvas. Clears particles/emitters on unmount. */
export function FxLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    styleCanvas(c);
    engine.attach(c);
    return () => engine.detach(c);
  }, []);
  return <canvas ref={ref} aria-hidden />;
}
