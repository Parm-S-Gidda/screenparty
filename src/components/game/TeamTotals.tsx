"use client";

import { motion } from "framer-motion";
import type { RoomStatePlayer, TeamId } from "@/lib/game/types";
import { cn } from "@/lib/utils";

export const TEAM_META: Record<TeamId, { name: string; emoji: string; text: string; bg: string; ring: string }> = {
  red: { name: "Team Red", emoji: "🔴", text: "text-[var(--p-tomato-1,#f87171)]", bg: "bg-[var(--p-tomato-5,#7f1d1d)]", ring: "ring-[var(--p-tomato-3,#ef4444)]" },
  blue: { name: "Team Blue", emoji: "🔵", text: "text-[var(--p-sky-2,#38bdf8)]", bg: "bg-[var(--p-sky-5,#0c4a6e)]", ring: "ring-[var(--p-sky-3,#0ea5e9)]" },
};

export function teamTotals(
  players: RoomStatePlayer[],
  scores: { playerId: string; score: number }[]
): Record<TeamId, number> {
  const scoreOf = new Map(scores.map((s) => [s.playerId, s.score]));
  const totals: Record<TeamId, number> = { red: 0, blue: 0 };
  for (const p of players) {
    if (p.team === "red" || p.team === "blue") totals[p.team] += scoreOf.get(p.id) ?? 0;
  }
  return totals;
}

export function TeamTotalsBar({
  players,
  scores,
}: {
  players: RoomStatePlayer[];
  scores: { playerId: string; score: number }[];
}) {
  const totals = teamTotals(players, scores);
  return (
    <div className="flex w-full max-w-md items-center justify-center gap-3">
      {(["red", "blue"] as const).map((team) => (
        <motion.div
          key={team}
          layout
          className={cn("panel-paper panel-grain tilt flex flex-1 items-center justify-between gap-3 px-4 py-2")}
          style={
            {
              background: team === "red" ? "#e2493b" : "#5aa9e6",
              "--tilt": `${team === "red" ? -0.8 : 0.8}deg`,
              // cream name on the team colour keeps its hard pixel shadow
              "--tsh": `var(--px) var(--px) 0 ${team === "red" ? "#6e1f22" : "#24467a"}`,
            } as React.CSSProperties
          }
        >
          <span className="font-display whitespace-nowrap text-lg uppercase" style={{ color: "#fffaf0" }}>
            {TEAM_META[team].name}
          </span>
          <span className="font-score text-2xl tabular-nums" style={{ color: "#1a1626", textShadow: "none" }}>
            {totals[team]}
          </span>
        </motion.div>
      ))}
    </div>
  );
}
