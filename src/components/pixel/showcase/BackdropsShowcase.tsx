"use client";

import { useState } from "react";
import { BACKDROP_SCENES, PixelBackdrop, type BackdropScene } from "@/components/pixel/backdrops/PixelBackdrop";

// Backdrops section of /dev/pixel: one big live scene with a mock centred panel
// (to judge contrast), plus every scene as a clickable live thumbnail.
export function BackdropsShowcase() {
  const [scene, setScene] = useState<BackdropScene>("lobby");
  return (
    <section className="space-y-4">
      <h2 className="text-2xl">Backdrops</h2>
      <div className="relative aspect-video w-full max-w-5xl overflow-hidden">
        <PixelBackdrop contained scene={scene} />
        <div className="absolute inset-0 grid place-items-center">
          <div className="w-1/2 border-4 border-[#1a1626] bg-[#f5ecd4] p-6 text-center text-[#2b2540] shadow-[4px_4px_0_#0e0b16]">
            <p className="text-xl">Sample panel on {scene}</p>
            <p>Content sits here; the scene frames the edges.</p>
          </div>
        </div>
      </div>
      <div className="grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-4">
        {BACKDROP_SCENES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setScene(s)}
            aria-pressed={s === scene}
            className="relative aspect-video overflow-hidden border-4 border-[#1a1626] aria-pressed:border-[#f0b429]"
          >
            <PixelBackdrop contained scene={s} />
            <span className="absolute bottom-1 left-1 bg-[#0e0b16] px-1 text-xs text-[#f5ecd4]">{s}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
