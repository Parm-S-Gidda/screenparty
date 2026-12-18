"use client";

// "Start game" boot sequence: in a pixel living room, the game's cartridge
// drops into a console under a CRT, the TV powers on, the camera zooms into
// the screen until it fills the window, then static, the picture collapses
// to black and we land in the lobby. SetupShell drives the phases and sounds;
// looks live in src/styles/pixel/site-setup.css (.boot-*).

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Cartridge } from "@/components/Cartridge";
import { BRAND_NAME } from "@/lib/constants";
import type { AVAILABLE_GAMES } from "@/lib/games";

export type BootPhase = "insert" | "zoom" | "static";

export function CartridgeBoot({
  game,
  phase,
  writing,
}: {
  game: (typeof AVAILABLE_GAMES)[number];
  phase: BootPhase;
  writing?: boolean;
}) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<React.CSSProperties>();

  // Zoom so the TV screen's centre lands on the window's centre and the screen covers it.
  useLayoutEffect(() => {
    if (phase !== "zoom" || !sceneRef.current || !screenRef.current) return;
    const scene = sceneRef.current.getBoundingClientRect();
    const screen = screenRef.current.getBoundingClientRect();
    const ox = screen.left + screen.width / 2 - scene.left;
    const oy = screen.top + screen.height / 2 - scene.top;
    const scale =
      Math.max(
        window.innerWidth / screen.width,
        window.innerHeight / screen.height,
      ) * 1.08;
    const dx = window.innerWidth / 2 - (scene.left + ox);
    const dy = window.innerHeight / 2 - (scene.top + oy);
    setZoom({
      transformOrigin: `${ox}px ${oy}px`,
      transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
    });
  }, [phase]);

  return (
    <div
      className="pixel boot"
      data-phase={phase}
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">Opening the room…</span>
      <div ref={sceneRef} className="boot-scene" style={zoom}>
        <div className="boot-set">
          {/* the room is anchored to the set so it lines up at any size and zooms with it */}
          <div aria-hidden className="boot-room">
            <span className="boot-floor" />
            <span className="boot-rug" />
            <span className="boot-window" />
            <span className="boot-frame" />
            <span className="boot-shelf" />
            <span className="boot-lamp" />
            <span className="boot-plant" />
            <span className="boot-stand" />
          </div>
          <div aria-hidden className="boot-tv">
            <div
              ref={screenRef}
              className="boot-screen"
              style={{ ["--cart" as string]: game.color }}
            >
              <div className="boot-screen-on">
                <span className="boot-screen-brand font-score">
                  {BRAND_NAME}
                </span>
                <span className="boot-screen-title font-display">
                  {game.name}
                </span>
                <span className="boot-screen-status font-score">
                  {phase !== "insert"
                    ? "Ready!"
                    : writing
                      ? "Writing your pack"
                      : "Loading"}
                </span>
                {/* AI packs take ~10s: a stepped bar that fills as it writes */}
                {writing && phase === "insert" && (
                  <span className="boot-progress" />
                )}
              </div>
            </div>
            <span className="boot-tv-knobs" />
          </div>
          <div aria-hidden className="boot-console">
            <div className="boot-slot">
              <div className="boot-cart">
                <Cartridge game={game} />
              </div>
            </div>
            <div className="boot-console-face">
              <span className="boot-led" />
              <span className="boot-console-name font-score">{BRAND_NAME}</span>
              <span className="boot-console-btn" />
              <span className="boot-console-btn" />
            </div>
          </div>
        </div>
      </div>
      {phase === "static" && <BootStatic />}
    </div>
  );
}

/** Full-window TV static: a low-res canvas of random greys, scaled up with hard pixels. */
function BootStatic() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = ctx.canvas;
    const img = ctx.createImageData(w, h);
    let raf = 0;
    let frame = 0;
    const draw = () => {
      // every other frame: ~30fps reads as static, 60 is a smear
      if (frame++ % 2 === 0) {
        for (let i = 0; i < img.data.length; i += 4) {
          const v = Math.random() * 255;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          img.data[i + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div aria-hidden className="boot-static">
      <canvas ref={ref} width={160} height={90} />
    </div>
  );
}
