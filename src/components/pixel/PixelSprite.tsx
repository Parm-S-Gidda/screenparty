"use client";

// Plays one animation of a player's pixel-art avatar sheet (see
// src/lib/pixel/avatarSprites.ts). Frames advance with CSS steps() in
// src/styles/pixel/sprites.css, so playback never re-renders React.

import { useEffect, useRef, type CSSProperties } from "react";
import { AVATARS } from "@/lib/constants";
import {
  AVATAR_ANIMATIONS,
  AVATAR_FRAME,
  AVATAR_SHEET_COLS,
  AVATAR_SHEET_ROWS,
  avatarSheetUrl,
  type AvatarAnimation,
} from "@/lib/pixel/avatarSprites";
import { cn } from "@/lib/utils";

const KNOWN_IDS = new Set<string>(AVATARS.map((a) => a.id));

// whole-number scales only: nearest multiple of 32, at least 32
export const snapSpriteSize = (size: number) =>
  Math.max(1, Math.round(size / AVATAR_FRAME)) * AVATAR_FRAME;

const dur = (a: AvatarAnimation) => `${AVATAR_ANIMATIONS[a].frames / AVATAR_ANIMATIONS[a].fps}s`;

export function PixelSprite({
  avatarId,
  animation = "idle",
  then,
  size = 64,
  paused = false,
  className,
  style,
}: {
  avatarId: string;
  animation?: AvatarAnimation;
  // loop to switch to after a one-shot `animation` finishes
  then?: AvatarAnimation;
  size?: number;
  // hold the animation's key frame
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const id = KNOWN_IDS.has(avatarId) ? avatarId : "default";
  const a = AVATAR_ANIMATIONS[animation];
  const b = then ? AVATAR_ANIMATIONS[then] : null;
  const blinks = !paused && animation === "idle" && !then;

  // random blink every 2-5s: toggles a data attribute, not React state
  useEffect(() => {
    const el = ref.current;
    if (!blinks || !el) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => el.setAttribute("data-blink", ""), 2000 + Math.random() * 3000);
    };
    const onEnd = (e: AnimationEvent) => {
      if (e.animationName !== "px-sprite-k") return;
      el.removeAttribute("data-blink");
      schedule();
    };
    el.addEventListener("animationend", onEnd);
    schedule();
    return () => {
      clearTimeout(timer);
      el.removeEventListener("animationend", onEnd);
      el.removeAttribute("data-blink");
    };
  }, [blinks]);

  const s = snapSpriteSize(size);
  const vars = {
    "--s": `${s}px`,
    "--cols": AVATAR_SHEET_COLS,
    "--rows": AVATAR_SHEET_ROWS,
    "--a-row": a.row,
    "--a-frames": a.frames,
    "--a-dur": dur(animation),
    "--a-iter": a.loop ? "infinite" : 1,
    "--key-f": a.keyFrame,
    "--blink-row": AVATAR_ANIMATIONS.blink.row,
    "--blink-dur": dur("blink"),
    ...(b && then ? { "--b-row": b.row, "--b-frames": b.frames, "--b-dur": dur(then) } : {}),
    backgroundImage: `url(${avatarSheetUrl(id)})`,
    ...style,
  } as CSSProperties;

  return (
    <span
      // remount restarts the CSS animation when the requested one changes
      key={`${animation}-${then ?? ""}`}
      ref={ref}
      className={cn("px-sprite", className)}
      style={vars}
      // sprites.css bumps 32/64 up a scale on the big screen
      data-s={s}
      data-play={paused ? undefined : ""}
      data-then={b ? "" : undefined}
      aria-hidden
    />
  );
}
