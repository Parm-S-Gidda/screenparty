"use client";

// Fx section of /dev/pixel (owned by the Fx work stream). `?demo=1` auto-fires effects
// on a loop so headless screenshots catch particles mid-flight.
import { useEffect, useRef, useState } from "react";
import {
  FxLayer, PixelCounter, ScreenTransition, afterimage, ambients, flash, fx, hitStop, presets, shake,
  type AmbientName, type PresetName,
} from "@/components/pixel/fx";

const PRESETS = Object.keys(presets) as PresetName[];
const AMBIENTS = (Object.keys(ambients) as AmbientName[]).filter((a) => a !== "confettiRain");

const btn =
  "border-2 border-[#1a1626] bg-[#f7c843] px-3 py-2 text-xs uppercase text-[#1a1626] shadow-[4px_4px_0_#0e0b16] active:translate-y-1 active:shadow-none font-[family-name:var(--font-score)]";

export function FxShowcase() {
  const target = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState<Partial<Record<AmbientName, () => void>>>({});
  const [score, setScore] = useState(1250);
  const [phase, setPhase] = useState(0);
  const [variant, setVariant] = useState<"dissolve" | "iris">("dissolve");

  const fire = (p: PresetName) => fx.at(target.current, p);

  const toggle = (a: AmbientName) => {
    on[a]?.();
    setOn({ ...on, [a]: on[a] ? undefined : fx.ambient(a) });
  };

  // Stop any running ambient emitters when leaving the page.
  const onRef = useRef(on);
  useEffect(() => { onRef.current = on; }, [on]);
  useEffect(() => () => Object.values(onRef.current).forEach((stop) => stop?.()), []);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("demo")) return;
    const stopStars = fx.ambient("stars", { rate: 20 });
    const stopEmbers = fx.ambient("embers");
    let i = 0;
    const id = setInterval(() => {
      const el = target.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      fx.emit("burst", r.left + r.width * 0.2, r.top + r.height / 2, { color: "tomato" });
      fx.emit("confetti", r.left + r.width / 2, r.bottom);
      fx.emit("sparkle", r.left + r.width * 0.8, r.top + r.height / 2);
      fx.emit(i++ % 2 ? "shockwave" : "spawnPoof", r.left + r.width / 2, r.top + r.height / 2);
      setScore((s) => s + 150);
    }, 700);
    return () => { clearInterval(id); stopStars(); stopEmbers(); };
  }, []);

  return (
    <section className="space-y-6 text-[#fffaf0]">
      <FxLayer />
      <ScreenTransition trigger={phase} variant={variant} />
      <h2 className="text-3xl font-[family-name:var(--font-display)]">Fx</h2>

      <div
        ref={target}
        className="mx-auto flex h-48 max-w-xl items-center justify-center border-4 border-[#1a1626] bg-[#231e33] text-center font-[family-name:var(--font-score)] text-sm text-[#f5ecd4]"
      >
        TARGET
        <br />
        <PixelCounter value={score} className="mt-4 text-3xl text-[#f7c843]" />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm uppercase font-[family-name:var(--font-score)]">Presets (fire at target)</h3>
        <div className="flex flex-wrap gap-3">
          {PRESETS.map((p) => (
            <button key={p} className={btn} onClick={() => fire(p)}>{p}</button>
          ))}
          <button className={btn} onClick={() => fx.at(target.current, "burst", { color: "teal" })}>burst teal</button>
          <button className={btn} onClick={() => fx.at(target.current, "speedLines", { dir: "left" })}>lines left</button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm uppercase font-[family-name:var(--font-score)]">Ambient</h3>
        <div className="flex flex-wrap gap-3">
          {AMBIENTS.map((a) => (
            <button key={a} className={btn} aria-pressed={!!on[a]} onClick={() => toggle(a)}>
              {on[a] ? "stop" : "start"} {a}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm uppercase font-[family-name:var(--font-score)]">Game feel</h3>
        <div className="flex flex-wrap gap-3">
          <button className={btn} onClick={() => shake()}>shake</button>
          <button className={btn} onClick={() => { fx.at(target.current, "burst"); hitStop(80); }}>hit-stop</button>
          <button className={btn} onClick={() => flash()}>flash</button>
          <button className={btn} onClick={() => {
            const el = target.current;
            if (!el) return;
            el.classList.remove("px-shake");
            void el.offsetWidth;
            el.classList.add("px-shake");
            afterimage(el, 200);
          }}>afterimage</button>
          <button className={btn} onClick={() => {
            hitStop(75); flash(); shake(); fx.at(target.current, "impactFlash"); fx.at(target.current, "burst", { color: "teal" });
            fx.at(target.current, "shockwave", { color: "teal" }); setScore((s) => s + 500);
          }}>combo: correct!</button>
          <button className={btn} onClick={() => { setVariant("dissolve"); setPhase((p) => p + 1); }}>transition: dissolve</button>
          <button className={btn} onClick={() => { setVariant("iris"); setPhase((p) => p + 1); }}>transition: iris</button>
          <button className={btn} onClick={() => setScore((s) => s + 100)}>score +100</button>
          <button className={btn} onClick={() => setScore((s) => Math.max(0, s - 250))}>score -250</button>
          <button className={btn} onClick={() => fx.clear()}>clear</button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm uppercase font-[family-name:var(--font-score)]">CSS sprite fx</h3>
        <div className="flex flex-wrap items-end gap-6 font-[family-name:var(--font-score)] text-xs">
          {["px-pop", "px-bounce", "px-float", "px-blink", "px-flash", "px-shake"].map((c, i) => (
            <CssDemo key={c} cls={c} i={i} />
          ))}
        </div>
      </div>
    </section>
  );
}

// Re-mounts on click so one-shot animations replay.
function CssDemo({ cls, i }: { cls: string; i: number }) {
  const [n, setN] = useState(0);
  return (
    <button onClick={() => setN(n + 1)} className="flex flex-col items-center gap-2">
      <span
        key={n}
        className={`${cls} block h-12 w-12 border-4 border-[#1a1626] bg-[#2fa8a0]`}
        style={{ "--i": i } as React.CSSProperties}
      />
      {cls}
    </button>
  );
}
