"use client";

// Player avatars: 32x32 pixel-art sprites (public/sprites/avatars, generated
// by scripts/pixel/gen-avatars.mjs), scaled by whole numbers. Same prop API
// as before, so every call site (screens, nameplates, pickers) works
// unchanged; `size` snaps to the nearest multiple of 32.

import { PixelSprite } from "@/components/pixel/PixelSprite";
import type { AvatarAnimation } from "@/lib/pixel/avatarSprites";

export type MascotExpression =
  | "idle"
  | "buzzed"
  | "correct"
  | "incorrect"
  | "winner";

const PLAY: Record<MascotExpression, { play: AvatarAnimation; then?: AvatarAnimation }> = {
  idle: { play: "idle" },
  buzzed: { play: "buzzed", then: "idle" },
  correct: { play: "cheer", then: "idle" },
  incorrect: { play: "sad" },
  winner: { play: "winner" },
};

export function Mascot({
  avatarId,
  expression = "idle",
  size = 64,
  className,
  animate = true,
}: {
  avatarId: string;
  expression?: MascotExpression;
  size?: number;
  className?: string;
  animate?: boolean;
}) {
  const { play, then } = PLAY[expression];
  return (
    <PixelSprite
      avatarId={avatarId}
      animation={play}
      then={then}
      size={size}
      // `animate` only ever stilled the idle loop; reactions always play
      paused={expression === "idle" && !animate}
      className={className}
    />
  );
}
