"use client";

import { PixelConfetti } from "@/components/pixel/fx/PixelConfetti";

// Pixel-art confetti rain (see src/components/pixel/fx). Same export/props as before.
export function Confetti({ count = 80 }: { count?: number }) {
  return <PixelConfetti count={count} />;
}
