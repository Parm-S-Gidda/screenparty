"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HostSprite } from "@/components/pixel/HostSprite";
import { hostMood } from "@/lib/pixel/hostSprite";

// framer-motion ease that moves in n hard steps (pixel animation, no tweening)
const steps = (n: number) => (t: number) => (t >= 1 ? 1 : Math.floor(t * n) / n);

// stepped speech-bubble tail pointing left at the host, 6 x 8 art px:
// c = cream fill, o = ink outline. The right column sits on the bubble's left
// frame and the bottom row continues its bottom frame, so they read as one shape.
const TAIL = [".....o", ".....c", "....oc", "...occ", "..occc", ".occcc", "occccc", "oooooo"];
const TAIL_RECTS = TAIL.flatMap((row, y) =>
  [...row].flatMap((c, x) => (c === "." ? [] : [{ x, y, fill: c === "o" ? "#1a1626" : "#f5ecd4" }]))
);

// AI host captions as a pixel speech bubble coming from the host sprite at the
// bottom left of the main screen (PRD §18); tapping the bubble (or Esc) still
// skips the voice line, unlabelled. `moment` (host moment or tutorial step id)
// picks his face; `host` keeps him on screen between lines.
export function CaptionBar({
  caption,
  onSkip,
  moment,
  host = false,
}: {
  caption: string | null;
  onSkip: () => void;
  moment?: string | null;
  host?: boolean;
}) {
  // Escape skips too (a TV remote or keyboard has no tap)
  useEffect(() => {
    if (!caption) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onSkip();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [caption, onSkip]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-end pl-2 pr-6 lg:pl-4">
      <AnimatePresence>
        {(host || caption) && (
          <motion.div
            key="host"
            initial={{ y: 64, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 64, opacity: 0 }}
            transition={{ duration: 0.16, ease: steps(4) }}
            className="shrink-0"
          >
            {/* 64 art px at whole-number scales: 2x, 3x on the big screen */}
            <HostSprite mood={caption ? hostMood(moment, caption) : "neutral"} text={caption} className="size-32 lg:size-48" />
          </motion.div>
        )}
        {caption && (
          <motion.div
            key="bubble"
            initial={{ y: 64, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 64, opacity: 0 }}
            transition={{ duration: 0.16, ease: steps(4) }}
            // bottom edge at his mouth so the tail lands there
            className="pointer-events-auto relative -ml-4 mb-14 min-w-0 max-w-3xl lg:-ml-6 lg:mb-20"
          >
            <button onClick={onSkip} title="Skip voice line (Esc)" aria-label={`${caption}. Skip host line`} className="relative block">
              {/* bubble */}
              <span className="panel panel-grain block px-7 py-4 text-left">
                <span className="font-hand text-xl leading-snug md:text-2xl" style={{ color: "var(--p-ink-4, #1a1626)" }}>
                  {caption}
                </span>
              </span>
              {/* tail */}
              <svg
                viewBox="0 0 6 8"
                shapeRendering="crispEdges"
                className="absolute bottom-0"
                style={{ right: "calc(100% - var(--px, 3px))", width: "calc(var(--px, 3px) * 6)", height: "calc(var(--px, 3px) * 8)" }}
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
    </div>
  );
}
