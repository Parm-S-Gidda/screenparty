"use client";

// Plays a game's how-to-play tutorial on the big screen: one pre-recorded
// voice line per step (public/tutorials), captions in the host's speech
// bubble, and a live demo scene drawn with the real game props underneath.
// Advances itself when each clip ends; the room owner can skip at any time.

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CaptionBar } from "@/components/game/CaptionBar";
import { duckMusic } from "@/lib/sfx";
import { captionText, tutorialClipUrl, type TutorialHostMode, type TutorialSettings, type TutorialStep } from "@/lib/tutorials";
import manifest from "@/lib/tutorialManifest.json";
import type { SceneProps } from "./demo";

// Regenerated clips get a new ?v= (their checksum) so browsers and CDNs never
// replay the old recording. See scripts/voice-audit.ts.
const clipVersions = manifest.clips as Record<string, { sha256: string } | undefined>;
function clipSrc(gameType: string, hostMode: TutorialHostMode, stepId: string): string {
  const v = clipVersions[`${gameType}/${hostMode}/${stepId}`]?.sha256.slice(0, 12);
  return tutorialClipUrl(gameType, hostMode, stepId) + (v ? `?v=${v}` : "");
}
import { NumTutorialScene } from "./NumTutorialScenes";
import { TriviaTutorialScene } from "./TriviaTutorialScenes";
import { TtalTutorialScene } from "./TtalTutorialScenes";
import { WyrTutorialScene } from "./WyrTutorialScenes";
import { MltTutorialScene } from "./MltTutorialScenes";
import { HolTutorialScene } from "./HolTutorialScenes";
import { GtpTutorialScene } from "./GtpTutorialScenes";
import { TankTutorialScene } from "./TankTutorialScenes";
import { CharadesTutorialScene } from "./CharadesTutorialScenes";

// framer-motion ease that moves in n hard steps (pixel animation, no tweening)
const stepEase = (n: number) => (t: number) => (t >= 1 ? 1 : Math.floor(t * n) / n);

const SCENES: Record<string, React.ComponentType<SceneProps>> = {
  num: NumTutorialScene,
  buzz_trivia: TriviaTutorialScene,
  ttal: TtalTutorialScene,
  wyr: WyrTutorialScene,
  mlt: MltTutorialScene,
  hol: HolTutorialScene,
  gtp: GtpTutorialScene,
  tank: TankTutorialScene,
  charades: CharadesTutorialScene,
};

export function TutorialPlayer({
  gameType,
  hostMode,
  steps,
  settings = {},
  onDone,
}: {
  gameType: string;
  hostMode: TutorialHostMode;
  steps: TutorialStep[];
  settings?: TutorialSettings;
  onDone: () => void;
}) {
  const [i, setI] = useState(0);
  const skipLine = useRef<(() => void) | null>(null);
  // latest onDone without restarting the clip effect when the parent re-renders
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  const Scene = SCENES[gameType];
  const step = steps[i];

  useEffect(() => {
    duckMusic(true);
    return () => duckMusic(false);
  }, []);

  useEffect(() => {
    if (!step) {
      doneRef.current();
      return;
    }
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const audio = new Audio(clipSrc(gameType, hostMode, step.id));
    const next = () => {
      if (settled) return;
      settled = true;
      audio.pause();
      clearTimeout(timer);
      // a short beat between lines so the demo animation lands
      timer = setTimeout(() => setI((n) => n + 1), 450);
    };
    // missing clip or blocked autoplay: hold the caption for a reading-speed beat
    const fallback = () => {
      clearTimeout(timer);
      timer = setTimeout(next, Math.min(Math.max(captionText(step.line).length * 60, 2500), 10000));
    };
    skipLine.current = next;
    audio.onended = next;
    audio.onerror = fallback;
    audio.play().catch(fallback);
    return () => {
      settled = true;
      audio.pause();
      clearTimeout(timer);
    };
  }, [i, step, gameType, hostMode]);

  if (!step) return null;

  return (
    // top padding keeps the centred scene clear of the HUD strip
    <div className="flex w-full flex-col items-center gap-6 pt-16 lg:pt-20">
      {/* HUD: pinned to the top of the stage area (not the centred column, so
          it never jumps between steps) on a solid ink plate over the backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-[calc(var(--px,3px)*3)] z-30 flex justify-center px-4">
        <div
          className="nameplate pointer-events-auto flex items-center gap-3 px-3 py-2 lg:gap-5 lg:px-5"
          style={{ background: "var(--p-ink-4)" }}
        >
          <span
            className="font-score text-xs uppercase tracking-[0.15em] lg:text-base"
            style={{ color: "var(--p-cream-2)" }}
            aria-label={`How to play, step ${i + 1} of ${steps.length}`}
          >
            how to play
          </span>
          <span className="px-bar w-24 lg:w-40" aria-hidden>
            {steps.map((_, n) => (
              <span key={n} className="px-bar-seg" data-on={n <= i ? "" : undefined} />
            ))}
          </span>
          <button
            type="button"
            onClick={onDone}
            className="px-btn font-score min-h-11 px-3 text-xs uppercase tracking-[0.15em] lg:px-4 lg:text-base"
            style={{ background: "var(--p-ink-2)", color: "var(--p-cream-1)" }}
          >
            Skip<span className="hidden sm:inline"> tutorial</span>
          </button>
        </div>
      </div>

      {/* stepped dissolve between steps: no slide, no scale (pixel art never
          sits on a sub-pixel offset or a non-integer scale) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: stepEase(4) }}
          className={`flex min-h-[22rem] w-full flex-col items-center justify-center ${(gameType === "buzz_trivia" || gameType === "wyr") ? "[@media(max-height:850px)]:[zoom:0.75]" : ""}`}
        >
          {Scene && <Scene scene={step.scene} hostMode={hostMode} settings={settings} />}
        </motion.div>
      </AnimatePresence>

      <CaptionBar caption={captionText(step.line)} onSkip={() => skipLine.current?.()} label={hostMode === "virtual" ? "the host" : "the announcer"} />
    </div>
  );
}
