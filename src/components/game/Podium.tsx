"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mascot } from "@/components/cartoon/Mascot";
import { IconStar } from "@/components/pixel/icons";
import type { PodiumEntry, RoomStatePlayer } from "@/lib/game/types";

// 3-place podium as stacked pixel plinths (PRD §20). Ties cycle through the
// tied players' names and mascots on a timer.

// framer-motion ease that moves in n hard steps (pixel animation, no tweening)
const steps = (n: number) => (t: number) => (t >= 1 ? 1 : Math.floor(t * n) / n);
// cream numerals keep a hard ink shadow on the coloured plinth
const NUMERAL_SHADOW = {
  color: "#fffaf0",
  "--tsh": "var(--px) var(--px) 0 #1a1626, calc(var(--px) * 2) calc(var(--px) * 2) 0 #0e0b16",
} as React.CSSProperties;
export function Podium({
  podium,
  players,
}: {
  podium: PodiumEntry[];
  players: RoomStatePlayer[];
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 1800);
    return () => clearInterval(interval);
  }, []);

  const playerById = new Map(players.map((p) => [p.id, p]));
  // Use ordinal rank order so a 1st-place tie (place: 1 → 3) still fills
  // the 2nd slot rather than leaving it empty.
  const sorted = [...podium].sort((a, b) => a.place - b.place).slice(0, 3);
  const slots = [sorted[1] ?? null, sorted[0] ?? null, sorted[2] ?? null];
  const heights = { 1: 176, 2: 136, 3: 112 } as const;
  const boxColors = { 1: "#f0b429", 2: "#5fd0c2", 3: "#ee7c8e" } as const;

  return (
    <div className="flex items-end justify-center gap-5">
      {slots.map((entry, i) => {
        const place = ([2, 1, 3] as const)[i];
        if (!entry) return <div key={place} className="w-40" />;
        const shown = playerById.get(entry.playerIds[tick % entry.playerIds.length]);
        if (!shown) return <div key={place} className="w-40" />;
        return (
          // the whole column, mascot riding its podium, rises as one piece
          <motion.div
            key={place}
            initial={{ opacity: 0, y: 110 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + (3 - place) * 0.35, duration: 0.42, ease: steps(6) }}
            className="flex w-40 flex-col items-center gap-2"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={shown.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.16, ease: steps(3) }}
                className="flex flex-col items-center gap-1"
              >
                <Mascot
                  avatarId={shown.avatarId}
                  expression={place === 1 ? "winner" : "correct"}
                  size={place === 1 ? 96 : 76}
                />
                <span className="font-display max-w-36 truncate text-xl uppercase tracking-wide">
                  {shown.username}
                </span>
                {entry.playerIds.length > 1 && (
                  <span className="font-hand text-sm" style={{ color: "var(--mustard)" }}>
                    {entry.playerIds.length}-way tie!
                  </span>
                )}
              </motion.div>
            </AnimatePresence>
            <div
              style={{ height: heights[place], background: boxColors[place] }}
              className="panel-paper panel-grain flex w-full flex-col items-center justify-start gap-2 pt-3"
            >
              <span className="font-score text-4xl leading-none" style={NUMERAL_SHADOW}>
                {place}
              </span>
              <span className="font-score text-lg tabular-nums" style={{ color: "#1a1626" }}>
                {entry.score}
              </span>
              {place === 1 && <IconStar size={32} outline="#1a1626" style={{ color: "#fffaf0" }} />}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
