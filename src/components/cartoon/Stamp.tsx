"use client";

// Rubber-stamp result labels: CORRECT! / NOPE! / TIME'S UP!

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { playSfx, type SfxName } from "@/lib/sfx";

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

// Verdict popup: slams down in the top third of the stage, holds a beat, and
// gets out of the way. Capped in size so it never covers the answer or the
// avatars below it; the layout underneath never moves. Remount (key) to replay.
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
  useEffect(() => {
    if (sfx) playSfx(sfx);
    const timer = setTimeout(() => setShow(false), holdMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- play once on mount
  }, [holdMs]);

  const caps = capsLength(children);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: steps(2) }}
          className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[12vh]"
        >
          {/* the slam itself is the .stamp CSS animation (stepped in .pixel) */}
          <div className="flex max-w-[90vw] flex-col md:max-w-[60vw] items-center gap-2">
            <Stamp
              color={color}
              size="xl"
              className={cn(
                "max-w-full whitespace-normal break-words text-center",
                caps === "short"
                  ? "text-[16px] sm:text-[24px] md:text-[32px] lg:text-[48px]"
                  : caps === "long"
                    ? "text-[12px] sm:text-[16px] md:text-[24px] lg:text-[32px]"
                    : "text-3xl md:text-5xl lg:text-6xl"
              )}
            >
              {children}
            </Stamp>
            {subtitle && (
              <p
                className="font-hand text-center text-2xl md:text-3xl"
                style={{ color: "var(--cream)", textShadow: "var(--px, 3px) var(--px, 3px) 0 var(--p-ink-5, #0e0b16)" }}
              >
                {subtitle}
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
