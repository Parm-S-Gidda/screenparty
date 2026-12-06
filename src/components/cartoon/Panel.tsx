"use client";

// Paper-and-ink primitives: panels, tape strips, taped labels, round banners.
// Inside .pixel they wear the notched pixel frame from src/styles/pixel/ui.css
// and their tilt is dropped (rotated pixel art anti-aliases).

import { cn } from "@/lib/utils";

export function Tape({
  color = "rgba(247, 200, 67, 0.85)",
  className,
  style,
}: {
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      aria-hidden
      className={cn("tape pointer-events-none absolute block", className)}
      style={{
        width: 84,
        height: 24,
        background: color,
        boxShadow: "inset 0 var(--px, 3px) 0 0 rgba(255,250,240,0.4), inset 0 calc(-1 * var(--px, 3px)) 0 0 rgba(26,22,38,0.25)",
        clipPath: STEPPED_ENDS,
        ...style,
        transform: style?.transform?.replace(/rotate\([^)]*\)/g, "").trim() || undefined,
      }}
    />
  );
}

// pixel tape: translucent strip with stepped torn ends, never rotated
const STEPPED_ENDS =
  "polygon(0 0, calc(100% - var(--px, 3px)) 0, calc(100% - var(--px, 3px)) 33%, 100% 33%, 100% 67%, calc(100% - var(--px, 3px)) 67%, calc(100% - var(--px, 3px)) 100%, 0 100%, 0 67%, var(--px, 3px) 67%, var(--px, 3px) 33%, 0 33%)";

// Panel: the cream game board look
export function Panel({
  className,
  tilt = 0,
  tape = false,
  children,
}: {
  className?: string;
  tilt?: number;
  tape?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("panel panel-grain tilt", className)} style={tilt ? ({ "--tilt": `${tilt}deg` } as React.CSSProperties) : undefined}>
      {tape && (
        <>
          <Tape className="-top-3 left-6" style={{ transform: "rotate(-8deg)" }} />
          <Tape
            className="-top-3 right-6"
            color="rgba(47, 168, 160, 0.8)"
            style={{ transform: "rotate(6deg)" }}
          />
        </>
      )}
      {children}
    </div>
  );
}

// small paper scrap with a taped corner, for labels and side notes
export function TapedLabel({
  className,
  tilt = -2,
  color = "var(--paper)",
  children,
}: {
  className?: string;
  tilt?: number;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("panel-paper panel-grain tilt inline-block px-4 py-2", className)}
      style={{ "--tilt": `${tilt}deg`, background: color } as React.CSSProperties}
    >
      <Tape className="tape-label -top-2.5 left-1/2 -translate-x-1/2" style={{ width: 56, height: 16, transform: "translateX(-50%) rotate(-3deg)" }} />
      {children}
    </div>
  );
}

// cream text on coloured banners keeps its hard pixel shadow
const BANNER_SHADOW = {
  "--tsh": "var(--px-half) var(--px-half) 0 var(--p-ink-4)",
  "--tsh-sm": "var(--px-half) var(--px-half) 0 var(--p-ink-4)",
} as React.CSSProperties;

// hanging round banner: "BUZZ-IN TRIVIA, ROUND 3"
export function RoundBanner({
  title,
  subtitle,
  className,
}: {
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex flex-col items-center", className)}>
      <div
        className="panel-paper tilt font-display px-5 py-1.5 text-xl uppercase tracking-wider md:text-2xl"
        style={{ background: "var(--tomato)", color: "var(--cream)", ...BANNER_SHADOW, "--tilt": "-1.5deg" } as React.CSSProperties}
      >
        {title}
      </div>
      {subtitle && (
        <div
          className="panel-paper tilt font-score -mt-1.5 px-3 py-0.5 text-xs uppercase tracking-[0.2em] lg:text-base"
          style={{ background: "var(--teal)", color: "var(--cream)", ...BANNER_SHADOW, "--tilt": "1deg" } as React.CSSProperties}
        >
          {subtitle}
        </div>
      )}
    </div>
  );
}
