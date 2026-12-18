"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";

// framer-motion ease that moves in n hard steps (pixel animation, no tweening)
const steps = (n: number) => (t: number) => (t >= 1 ? 1 : Math.floor(t * n) / n);

// stepped speech-bubble tail, 8 x 6 art px: c = cream fill, o = ink outline.
// Row 0 sits on the bubble's bottom frame so the two read as one shape.
const TAIL = ["occcccco", "occcco..", "occco...", "occo....", "oco.....", "oo......"];
const TAIL_RECTS = TAIL.flatMap((row, y) =>
  [...row].flatMap((c, x) => (c === "." ? [] : [{ x, y, fill: c === "o" ? "#1a1626" : "#f5ecd4" }]))
);

// AI host captions as a pixel speech bubble at the bottom of the main screen
// (PRD §18), tap to skip the voice line. The host stays an off-screen voice.
export function CaptionBar({ caption, onSkip, label = "the host" }: { caption: string | null; onSkip: () => void; label?: string }) {
  // Escape skips too (a TV remote or keyboard has no tap)
  useEffect(() => {
    if (!caption) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onSkip();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [caption, onSkip]);
  return (
    <AnimatePresence>
      {caption && (
        <motion.div
          initial={{ y: 64, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 64, opacity: 0 }}
          transition={{ duration: 0.16, ease: steps(4) }}
          className="fixed inset-x-0 bottom-8 z-40 flex justify-center px-6"
        >
          <button onClick={onSkip} title="Skip voice line (Esc)" aria-label={`${caption}. Skip host line`} className="relative max-w-3xl">
            {/* bubble */}
            <span className="panel panel-grain block px-7 py-4 text-left">
              <span className="font-hand text-xl leading-snug md:text-2xl" style={{ color: "var(--p-ink-4, #1a1626)" }}>
                {caption}
              </span>
              {/* Press Start: 12px on phones, 16px on the big screen */}
              <span className="font-score mt-2 block text-xs uppercase tracking-[0.2em] lg:text-base" style={{ color: "var(--p-cream-5)" }}>
                {label} · tap or esc to skip
              </span>
            </span>
            {/* tail */}
            <svg
              viewBox="0 0 8 6"
              shapeRendering="crispEdges"
              className="absolute left-12 top-full"
              style={{ width: "calc(var(--px, 3px) * 8)", height: "calc(var(--px, 3px) * 6)" }}
              aria-hidden
            >
              {TAIL_RECTS.map((r) => (
                <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={1} height={1} fill={r.fill} />
              ))}
            </svg>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
