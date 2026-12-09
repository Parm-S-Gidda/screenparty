"use client";

// Rubber-stamp result labels: CORRECT! / NOPE! / TIME'S UP!

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { playSfx, type SfxName } from "@/lib/sfx";
import { fx, shake } from "@/components/pixel/fx";

// pixel palette ramps (docs/PIXEL_ART.md §2), dark enough for AA on cream
const STAMP_COLORS = {
  green: "#4a7a2a",
  red: "#a8302a",
  mustard: "#8a5a12",
  ink: "#1a1626",
} as const;

// framer-motion ease that moves in n hard steps (pixel animation, no tweening)
const steps = (n: number) => (t: number) => (t >= 1 ? 1 : Math.floor(t * n) / n);

// plain text of the children (elements count as nothing)
const textOf = (n: React.ReactNode): string =>
  typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textOf).join("") : "";

// Short caps lines and anything with a number (CORRECT!, BUZZ!, +150) use
// Press Start 2P, which keeps Z/C/5 legible; Pixelify's caps and 5 misread.
// Long lines without numbers stay in mixed-case Pixelify. Press Start sizes
// are multiples of 8 (docs/PIXEL_ART.md §5).
const capsLength = (children: React.ReactNode): 0 | "short" | "long" => {
  const text = textOf(children).trim();
  if (!text || (text.length > 24 && !/\d/.test(text))) return 0;
  return text.length <= 12 ? "short" : "long";
};

export function Stamp({
  children,
  color = "green",
  className,
  size = "lg",
}: {
  children: React.ReactNode;
  color?: keyof typeof STAMP_COLORS;
  className?: string;
  size?: "md" | "lg" | "xl";
}) {
  const caps = capsLength(children);
  const sizes =
    caps === "short"
      ? { md: "text-[16px] md:text-[24px]", lg: "text-[24px] md:text-[32px]", xl: "text-[32px] md:text-[48px]" }
      : caps === "long"
        ? { md: "text-[16px]", lg: "text-[16px] md:text-[24px]", xl: "text-[24px] md:text-[32px]" }
        : { md: "text-2xl", lg: "text-4xl md:text-5xl", xl: "text-5xl md:text-7xl" };
  return (
    <div
      className={cn("stamp inline-block", sizes[size], className)}
      data-caps={caps ? "" : undefined}
      style={{ color: STAMP_COLORS[color] }}
    >
      {children}
    </div>
  );
}

// Verdict popup: takes over the whole screen so the room looks up. The stamp
// bounces in big (stepped grow, overshoot, settle), holds a beat, then
// collapses to nothing and hands the screen back. A dithered night screen sits
// behind it (no blur, no opacity panels in .pixel). Remount (key) to replay.
const RAMP = { green: "leaf", red: "tomato", mustard: "mustard", ink: "grape" } as const;

export function StampPop({
  children,
  color = "green",
  subtitle,
  holdMs = 1200,
  sfx,
}: {
  children: React.ReactNode;
  color?: keyof typeof STAMP_COLORS;
  subtitle?: string;
  holdMs?: number;
  sfx?: SfxName;
}) {
  const [show, setShow] = useState(true);
  const stampRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sfx) playSfx(sfx);
    // the stamp lands ~200ms in: burst + shockwave from it, a small shake
    const land = setTimeout(() => {
      fx.at(stampRef.current, "shockwave", { color: RAMP[color] });
      fx.at(stampRef.current, "burst", { color: RAMP[color] });
      shake(2);
    }, 200);
    const timer = setTimeout(() => setShow(false), holdMs);
    return () => {
      clearTimeout(land);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- play once on mount
  }, [holdMs]);

  const caps = capsLength(children);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.12, delay: 0.12, ease: steps(2) } }}
          transition={{ duration: 0.08, ease: steps(2) }}
          className="stamp-takeover pointer-events-none fixed inset-0 z-40 flex items-center justify-center px-4"
          role="status"
        >
          <motion.div
            ref={stampRef}
            initial={{ scale: 0 }}
            animate={{ scale: [0, 1.3, 0.9, 1.06, 1] }}
            exit={{ scale: [1, 1.12, 0], transition: { duration: 0.2, times: [0, 0.4, 1], ease: steps(5) } }}
            transition={{ duration: 0.36, times: [0, 0.35, 0.6, 0.8, 1], ease: steps(9) }}
            className="flex max-w-[94vw] flex-col items-center gap-4 md:gap-6"
          >
            <Stamp
              color={color}
              size="xl"
              className={cn(
                "stamp-takeover-stamp max-w-full whitespace-normal break-words text-center",
                caps === "short"
                  ? "text-[32px] sm:text-[48px] md:text-[64px] lg:text-[96px]"
                  : caps === "long"
                    ? "text-[24px] sm:text-[32px] md:text-[48px] lg:text-[64px]"
                    : "text-5xl md:text-7xl lg:text-8xl"
              )}
            >
              {children}
            </Stamp>
            {subtitle && (
              <p
                className="font-display text-center text-4xl md:text-6xl"
                style={{ color: "var(--p-cream-1, var(--cream))", textShadow: "var(--px, 3px) var(--px, 3px) 0 var(--p-ink-5, #0e0b16)" }}
              >
                {subtitle}
              </p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
