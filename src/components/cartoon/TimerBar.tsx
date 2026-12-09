"use client";

// The countdown line every game shares: a segmented pixel bar (styled by
// .px-bar in src/styles/pixel/ui.css) with one block per second, so a block
// drops exactly when the number ticks, turning tomato in the last stretch and
// flashing in the last 5 seconds.

// past this many blocks the 1-art-px gaps would outweigh the blocks, so the
// bar runs gapless (still one block per second)
const DENSE = 40;

import { useEffect, useState } from "react";
import { phaseTimer, timerMsLeft } from "@/lib/game/phaseTimer";
import type { RoomStateResponse } from "@/lib/game/types";
import { cn } from "@/lib/utils";

export function TimerBar({
  openedAt,
  seconds,
  usedMs,
  className,
}: {
  openedAt: string;
  seconds: number;
  usedMs?: number;
  className?: string;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [openedAt, seconds, usedMs]);

  const msLeft = timerMsLeft({ openedAt, seconds, usedMs }, now);
  const left = Math.ceil(msLeft / 1000);
  const frac = Math.min(1, msLeft / (seconds * 1000));
  const segments = Math.max(1, Math.round(seconds));
  const on = Math.min(segments, left);
  // colour steps mustard -> tomato under 25% (or the last 5s), flashing at
  // 2 Hz in the last 5s (docs/PIXEL_ART.md §6)
  const low = frac < 0.25 || left <= 5;
  const flash = left <= 5 && left > 0;

  return (
    <div
      role="timer"
      aria-label={`${left} seconds left`}
      className={cn("flex w-full max-w-3xl items-center gap-3", className)}
    >
      <div
        className={cn("px-bar flex-1", flash && "px-bar-flash")}
        data-tone={low ? "low" : undefined}
        data-dense={segments > DENSE ? "" : undefined}
        aria-hidden
      >
        {Array.from({ length: segments }, (_, n) => (
          <span key={n} className="px-bar-seg" data-on={n < on ? "" : undefined} />
        ))}
      </div>
      <span
        className="font-score w-14 text-right text-2xl leading-none tabular-nums"
        style={{ color: low ? "var(--p-tomato-2, var(--tomato))" : "var(--cream)" }}
      >
        {left}
      </span>
    </div>
  );
}

// Drop-in for any game view: shows the current phase's timer, or nothing.
export function PhaseTimerBar({ state, className }: { state: RoomStateResponse; className?: string }) {
  const timer = state.session ? phaseTimer(state.session) : null;
  if (!timer) return null;
  return <TimerBar key={timer.openedAt} openedAt={timer.openedAt} seconds={timer.seconds} usedMs={timer.usedMs} className={className} />;
}
