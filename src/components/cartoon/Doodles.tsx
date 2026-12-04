"use client";

// Inline SVG doodles: stars, bursts, motion lines, scribbles, spotlight rays.
// All stroke-based so they read as marker drawings, not icons.

import { cn } from "@/lib/utils";
import { PixelIcon } from "@/components/pixel/icons";

const INK = "#221f30";
const PX_INK = "#1a1626";

export function DoodleStar({
  size = 26,
  color = "#f0b429",
  className,
  style,
}: {
  size?: number;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  // pixel twin shows inside .pixel (StarField is also on the marketing page)
  return (
    <>
      <svg viewBox="0 0 40 40" width={size} height={size} className={cn("cartoon-only", className)} style={style} aria-hidden>
        <path
          d="M20 3 L24 15 L37 16 L27 24 L30 37 L20 29 L10 37 L13 24 L3 16 L16 15 Z"
          fill={color}
          stroke={INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
      <PixelIcon
        name="star"
        outline={PX_INK}
        size={Math.max(32, Math.round(size / 16) * 16)}
        className={cn("px-only", className)}
        style={{ ...style, color, transform: undefined, rotate: "none" }}
      />
    </>
  );
}

export function DoodleSparkle({
  size = 22,
  color = "#f5ecd4",
  className,
  style,
}: {
  size?: number;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} style={style} aria-hidden>
      <path
        d="M12 2 C13 8 16 11 22 12 C16 13 13 16 12 22 C11 16 8 13 2 12 C8 11 11 8 12 2 Z"
        fill={color}
        opacity="0.9"
      />
    </svg>
  );
}

// pixel starburst backdrop for big moments: the comic burst polygon
// rasterised onto a 48 x 36 art-pixel grid with a 1 px ink outline. It is
// drawn much larger than the text box, stretches with the content, and never
// captures clicks, so any name length sits fully on the fill.
const BURST_W = 48;
const BURST_H = 36;
const BURST_PTS = [
  [100, 4], [114, 36], [146, 14], [142, 52], [182, 44], [158, 74], [196, 88], [158, 104], [180, 136], [142, 128],
  [148, 168], [114, 146], [100, 184], [86, 146], [52, 168], [58, 128], [20, 136], [42, 104], [4, 88], [42, 74],
  [18, 44], [58, 52], [54, 14], [86, 36],
].map(([x, y]) => [(x / 200) * BURST_W, (y / 188) * BURST_H]);
function inBurst(x: number, y: number) {
  let inside = false;
  for (let i = 0, j = BURST_PTS.length - 1; i < BURST_PTS.length; j = i++) {
    const [xi, yi] = BURST_PTS[i];
    const [xj, yj] = BURST_PTS[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const BURST_FILL = Array.from({ length: BURST_H }, (_, y) =>
  Array.from({ length: BURST_W }, (_, x) => inBurst(x + 0.5, y + 0.5))
);
const burstAt = (x: number, y: number) => BURST_FILL[y]?.[x] ?? false;
// run-length rects: kind "f" fill, "o" outline (empty cell touching fill), "h" top-left highlight
const BURST_RECTS = BURST_FILL.flatMap((row, y) => {
  const kindAt = (x: number) =>
    row[x]
      ? !burstAt(x - 1, y) || !burstAt(x, y - 1)
        ? "h"
        : "f"
      : burstAt(x - 1, y) || burstAt(x + 1, y) || burstAt(x, y - 1) || burstAt(x, y + 1)
        ? "o"
        : "";
  const out: { x: number; y: number; w: number; k: string }[] = [];
  for (let x = 0; x < BURST_W; x++) {
    const k = kindAt(x);
    if (!k) continue;
    const last = out[out.length - 1];
    if (last && last.k === k && last.x + last.w === x) last.w++;
    else out.push({ x, y, w: 1, k });
  }
  return out;
});

export function Burst({
  color = "#f0b429",
  className,
  children,
}: {
  color?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("relative inline-flex max-w-[min(88vw,40rem)] items-center justify-center", className)}>
      <svg
        viewBox={`-1 -1 ${BURST_W + 2} ${BURST_H + 2}`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ width: "180%", height: "230%" }}
        aria-hidden
      >
        {BURST_RECTS.map((r) => (
          <rect
            key={`${r.x}-${r.y}`}
            x={r.x}
            y={r.y}
            width={r.w}
            height={1}
            fill={r.k === "o" ? PX_INK : color}
          />
        ))}
        {BURST_RECTS.filter((r) => r.k === "h").map((r) => (
          <rect key={`h${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill="#fffaf0" opacity={0.45} />
        ))}
      </svg>
      <div className="relative min-w-0 break-words px-6 py-4 text-center">{children}</div>
    </div>
  );
}

// comic action lines radiating out, for buzz moments
export function MotionLines({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={cn("pointer-events-none", className)} aria-hidden>
      <g stroke={INK} strokeWidth="5" strokeLinecap="round" opacity="0.85">
        <path d="M100 12 L100 34" stroke="#f5ecd4" />
        <path d="M158 34 L144 50" stroke="#f5ecd4" />
        <path d="M188 100 L164 100" stroke="#f5ecd4" />
        <path d="M42 34 L56 50" stroke="#f5ecd4" />
        <path d="M12 100 L36 100" stroke="#f5ecd4" />
        <path d="M158 166 L144 150" stroke="#f5ecd4" />
        <path d="M42 166 L56 150" stroke="#f5ecd4" />
      </g>
    </svg>
  );
}

// stepped pixel underline for emphasis
export function ScribbleUnderline({
  color = "#e2493b",
  className,
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 60 3"
      className={cn("block h-3 w-full", className)}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden
    >
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={i * 5} y={i % 2} width={5} height={2} fill={color} />
      ))}
    </svg>
  );
}

// soft spotlight rays from a top corner: they stretch to fill whatever box
// they're given and fade out toward the far edge instead of cutting off.
export function SpotRays({ flip = false, className }: { flip?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 300 300"
      preserveAspectRatio="none"
      className={cn("spot-rays pointer-events-none opacity-[0.07]", flip && "-scale-x-100", className)}
      style={{
        maskImage: "radial-gradient(140% 140% at 0% 0%, black 35%, transparent 78%)",
        WebkitMaskImage: "radial-gradient(140% 140% at 0% 0%, black 35%, transparent 78%)",
      }}
      aria-hidden
    >
      <g fill="#f5ecd4">
        <path d="M0 0 L120 300 L60 300 L0 60 Z" />
        <path d="M0 0 L220 300 L170 300 L0 30 Z" transform="rotate(8 0 0)" />
        <path d="M0 0 L300 220 L300 170 L40 0 Z" />
      </g>
    </svg>
  );
}

// scattered background stars for the stage
export function StarField() {
  const spots = [
    { top: "8%", left: "6%", size: 22, color: "#f0b429", rotate: -12 },
    { top: "14%", right: "9%", size: 18, color: "#ee7c8e", rotate: 15 },
    { top: "38%", left: "3%", size: 14, color: "#2fa8a0", rotate: 30 },
    { bottom: "24%", right: "4%", size: 20, color: "#f0b429", rotate: -20 },
    { bottom: "10%", left: "10%", size: 15, color: "#6f5aa0", rotate: 8 },
    { top: "60%", right: "12%", size: 12, color: "#f5ecd4", rotate: 0 },
  ] as const;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {spots.map((spot, i) => (
        <DoodleStar
          key={i}
          size={spot.size}
          color={spot.color}
          className="absolute opacity-60"
          style={{
            top: "top" in spot ? spot.top : undefined,
            bottom: "bottom" in spot ? spot.bottom : undefined,
            left: "left" in spot ? spot.left : undefined,
            right: "right" in spot ? spot.right : undefined,
            transform: `rotate(${spot.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}
