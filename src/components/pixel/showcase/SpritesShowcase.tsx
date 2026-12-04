"use client";

// Sprites section of /dev/pixel (owned by the Sprites work stream): every
// avatar idling, then one avatar's full animation set and display scales.

import { useState } from "react";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { AVATARS } from "@/lib/constants";
import { AVATAR_ANIMATIONS, type AvatarAnimation } from "@/lib/pixel/avatarSprites";
import { cn } from "@/lib/utils";

const IDS = ["default", ...AVATARS.map((a) => a.id)];
const ANIMS = Object.keys(AVATAR_ANIMATIONS) as AvatarAnimation[];

export function SpritesShowcase() {
  const [selected, setSelected] = useState("viking");
  const [run, setRun] = useState(0);

  return (
    <section className="space-y-8 text-[#f5ecd4]">
      <h2 className="font-display text-3xl">Sprites</h2>

      <div className="flex flex-wrap gap-4">
        {IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setSelected(id)}
            aria-pressed={selected === id}
            className={cn(
              "flex flex-col items-center gap-1 bg-[#231e33] p-2 text-xs outline outline-2 outline-transparent",
              selected === id && "outline-[#f0b429]"
            )}
          >
            <PixelSprite avatarId={id} size={64} />
            {id}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-4">
          <h3 className="font-display text-xl">{selected}: every animation (4x)</h3>
          <button type="button" onClick={() => setRun((r) => r + 1)} className="bg-[#f0b429] px-3 py-1 text-sm text-[#1a1626]">
            Replay one-shots
          </button>
        </div>
        <div className="flex flex-wrap gap-4">
          {ANIMS.map((name) => {
            const m = AVATAR_ANIMATIONS[name];
            return (
              <figure key={`${name}-${run}`} className="flex flex-col items-center gap-1 bg-[#191624] p-2 text-xs">
                <PixelSprite avatarId={selected} animation={name} size={128} />
                <figcaption>
                  {name} · {m.frames}f · {m.fps}fps{m.loop ? " · loop" : ""}
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="font-display text-xl">Scales 1x-4x (AvatarBadge sm/md/lg/xl)</h3>
        <div className="flex items-end gap-6">
          {[32, 64, 96, 128].map((s) => (
            <PixelSprite key={s} avatarId={selected} size={s} />
          ))}
        </div>
      </div>
    </section>
  );
}
