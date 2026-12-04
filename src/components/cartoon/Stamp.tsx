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
  const sizes = { md: "text-2xl", lg: "text-4xl md:text-5xl", xl: "text-5xl md:text-7xl" };
  return (
    <div
      className={cn("stamp inline-block", sizes[size], className)}
      style={{ color: STAMP_COLORS[color] }}
    >
      {children}
    </div>
  );
}

// Verdict popup: slams down huge over the whole stage, holds a beat, and gets
// out of the way, the layout underneath never moves. Remount (key) to replay.
export function StampPop({
  children,
  color = "green",
  subtitle,
  holdMs = 2200,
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

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.15 }}
          transition={{ duration: 0.16, ease: steps(2) }}
          className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center"
        >
          {/* the slam itself is the .stamp CSS animation (stepped in .pixel) */}
          <div className="flex flex-col items-center gap-2">
            <Stamp color={color} size="xl" className="max-w-[90vw] text-center text-5xl md:text-7xl lg:text-8xl">
              {children}
            </Stamp>
            {subtitle && (
              <p
                className="font-hand text-3xl"
                style={{ color: "var(--cream)", textShadow: "var(--px, 3px) var(--px, 3px) 0 #0e0b16" }}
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
