"use client";
import { PixelCounter } from "@/components/pixel/fx/PixelCounter";

import { motion } from "framer-motion";
import { AvatarBadge } from "./AvatarBadge";
import { IconStar } from "@/components/pixel/icons";
import type { RoomStatePlayer, RoomStateResponse } from "@/lib/game/types";
import { cn } from "@/lib/utils";

export type RankedPlayer = RoomStatePlayer & { score: number; place: number };

// At game over, results render from the standings frozen into the payload so
// players who leave the room don't vanish (or shift everyone's placing).
export function finalPlayersAndScores(state: RoomStateResponse): {
  players: RoomStatePlayer[];
  scores: { playerId: string; score: number }[];
} {
  const standings = state.session?.payload.finalStandings;
  if (!standings) return { players: state.players, scores: state.scores };
  return {
    players: standings.map((s) => ({
      id: s.playerId,
      username: s.username,
      avatarId: s.avatarId,
      isHost: false,
      team: s.team,
    })),
    scores: standings.map((s) => ({ playerId: s.playerId, score: s.score })),
  };
}

export function rankPlayers(
  players: RoomStatePlayer[],
  scores: { playerId: string; score: number }[]
): RankedPlayer[] {
  const scoreByPlayer = new Map(scores.map((s) => [s.playerId, s.score]));
  const ranked = players
    .map((p) => ({ ...p, score: scoreByPlayer.get(p.id) ?? 0, place: 0 }))
    .sort((a, b) => b.score - a.score);
  let place = 0;
  let prevScore: number | null = null;
  ranked.forEach((p, i) => {
    if (p.score !== prevScore) {
      place = i + 1;
      prevScore = p.score;
    }
    p.place = place;
  });
  return ranked;
}

// Leaderboard as a stack of pixel strips: notched cream rows with a stepped
// rank block, sprite, name, and big score. Palette ramps only.
const ROW_TINTS = ["#f5ecd4", "#fffaf0"];
const RANK_FILL: Record<number, string> = { 1: "#f7c843", 2: "#d4efff", 3: "#c98a17" };

export function Scoreboard({
  players,
  scores,
  highlightPlayerId,
  compact = false,
}: {
  players: RoomStatePlayer[];
  scores: { playerId: string; score: number }[];
  highlightPlayerId?: string | null;
  compact?: boolean;
}) {
  const ranked = rankPlayers(players, scores);
  return (
    <div className={cn("flex w-full flex-col", compact ? "gap-2" : "gap-3")}>
      {ranked.map((p, i) => (
        <motion.div
          key={p.id}
          layout
          transition={{ type: "spring", stiffness: 350, damping: 28 }}
          className={cn(
            "panel-paper panel-grain flex items-center gap-3 px-4",
            compact ? "py-1" : "py-1.5"
          )}
          style={{
            background: ROW_TINTS[i % ROW_TINTS.length],
            outline: highlightPlayerId === p.id ? "var(--px, 3px) solid var(--p-mustard-2, #f7c843)" : undefined,
            // drawn inside the row so it never overlaps the next row or gets clipped
            outlineOffset: "calc(var(--px, 3px) * -1)",
          }}
        >
          {/* stepped rank block */}
          <span
            className={cn(
              "px-badge font-score flex shrink-0 items-center justify-center leading-none",
              compact ? "h-7 w-7 text-xs" : "h-9 w-9 text-base"
            )}
            style={{ background: RANK_FILL[p.place] ?? "#d9c9a3", color: "#1a1626" }}
          >
            {p.place}
          </span>
          <AvatarBadge avatarId={p.avatarId} size={compact ? "sm" : "md"} className="px-fixed-size" />
          <span
            className={cn("font-display flex-1 truncate uppercase tracking-wide", compact ? "text-base" : "text-xl")}
            style={{ color: "#1a1626" }}
          >
            {p.username}
          </span>
          {p.place === 1 && p.score > 0 && (
            <IconStar size={compact ? 16 : 32} outline="#1a1626" className="shrink-0" style={{ color: "#f7c843" }} />
          )}
          <span
            className={cn("font-score tabular-nums", compact ? "text-base" : "text-2xl")}
            style={{ color: "#1a1626" }}
          >
            <PixelCounter value={p.score} />
          </span>
        </motion.div>
      ))}
    </div>
  );
}
