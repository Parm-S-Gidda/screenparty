"use client";

// The Virtual Host on screen: Parm's pixel bust (sheet from
// scripts/pixel/gen-host.mjs). The row is the mood; while a line is up the
// mouth steps through shapes read off its text, then rests and blinks.

import { useEffect, useState } from "react";
import { HOST_MOODS, HOST_SHEET_URL, HOST_VISEMES, textVisemes, type HostMood, type HostViseme } from "@/lib/pixel/hostSprite";
import { cn } from "@/lib/utils";

const MOUTH_MS = 70; // ~14 letters a second, close to the voice's pace

export function HostSprite({ mood, text, className }: { mood: HostMood; text: string | null; className?: string }) {
  const [viseme, setViseme] = useState<HostViseme>("rest");

  // talk: one shape per letter, once through the line, then rest
  useEffect(() => {
    if (!text) return;
    const shapes = textVisemes(text);
    let i = 0;
    const timer = setInterval(() => {
      if (i >= shapes.length) {
        clearInterval(timer);
        return setViseme("rest");
      }
      setViseme(shapes[i++]);
    }, MOUTH_MS);
    return () => {
      clearInterval(timer);
      setViseme("rest");
    };
  }, [text]);

  // blink every 2-5s while the mouth is at rest
  useEffect(() => {
    if (viseme !== "rest") return;
    const t = setTimeout(() => setViseme("blink"), 2000 + Math.random() * 3000);
    return () => clearTimeout(t);
  }, [viseme]);
  useEffect(() => {
    if (viseme !== "blink") return;
    const t = setTimeout(() => setViseme("rest"), 120);
    return () => clearTimeout(t);
  }, [viseme]);

  const col = HOST_VISEMES.indexOf(viseme);
  const row = HOST_MOODS.indexOf(mood);
  return (
    <span
      aria-hidden
      className={cn("block", className)}
      style={{
        backgroundImage: `url(${HOST_SHEET_URL})`,
        backgroundSize: `${HOST_VISEMES.length * 100}% ${HOST_MOODS.length * 100}%`,
        backgroundPosition: `${(col / (HOST_VISEMES.length - 1)) * 100}% ${(row / (HOST_MOODS.length - 1)) * 100}%`,
        imageRendering: "pixelated",
      }}
    />
  );
}
