"use client";

// The "they've submitted" badge pinned to a player's mascot on the big screen.
// One look across every game: teal pixel block, notched ink frame, ink check,
// pops in with a stepped scale.

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { IconCheck } from "@/components/pixel/icons";

const steps = (n: number) => (t: number) => (t >= 1 ? 1 : Math.floor(t * n) / n);

export function DoneCheck({ className }: { className?: string }) {
  return (
    <motion.span
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ duration: 0.16, ease: steps(4) }}
      className={cn("px-badge absolute -right-2 -top-1 flex h-8 w-8 items-center justify-center", className)}
      style={{ background: "var(--teal)", color: "var(--ink)" }}
    >
      <IconCheck size={16} />
      <span className="sr-only">submitted</span>
    </motion.span>
  );
}
