// Imperative FX API, callable from anywhere (event handlers, effects).
// Every call is a no-op on the server; under prefers-reduced-motion only flash() does
// anything (one subtle static frame).
import { FxEngine } from "./engine.ts";
import { ambients, presets, type AmbientName, type FxOpts, type PresetName } from "./presets.ts";

export const engine = new FxEngine();

const browser = () => typeof window !== "undefined";
export const reducedMotion = () => browser() && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const live = () => browser() && !reducedMotion();
const pixelRoot = () => document.querySelector<HTMLElement>(".pixel");

export const fx = {
  /** Fire a preset at viewport CSS coords (e.g. event.clientX/Y). */
  emit(preset: PresetName, x: number, y: number, opts: FxOpts = {}) {
    if (!live()) return;
    engine.emit((s, ax, ay) => presets[preset](s, ax, ay, opts), x, y);
  },
  /** Fire a preset at the centre of an element or rect; w/h default to its art-px size. */
  at(target: Element | DOMRect | null | undefined, preset: PresetName, opts: FxOpts = {}) {
    if (!target || !live()) return;
    const r = target instanceof Element ? target.getBoundingClientRect() : target;
    engine.ensure();
    const sc = engine.scale;
    fx.emit(preset, r.left + r.width / 2, r.top + r.height / 2, { w: r.width / sc, h: r.height / sc, ...opts });
  },
  /** Start an ambient emitter; returns stop(). Live particles finish their lives. */
  ambient(name: AmbientName, opts: FxOpts = {}): () => void {
    if (!live()) return () => {};
    return engine.ambient(ambients[name](opts));
  },
  /** Kill every particle and emitter now. */
  clear() {
    if (browser()) engine.reset();
  },
};

// Stepped jitter offsets (art px), ~33ms per step, settling to 0.
const SHAKE = [[2, -1], [-2, 1], [1, 2], [-1, -2], [1, 0], [0, 0]];
const shaking = new WeakMap<HTMLElement, { timer: number; base: { left: string; top: string; position: string } }>();

// What a screen shake moves: the screen's content wrapper ([data-shake-root]),
// else the .pixel root. Never the backdrop, FX canvas or caption (all fixed).
const shakeRoot = () => document.querySelector<HTMLElement>(".pixel [data-shake-root]") ?? pixelRoot();

/** Screen shake: stepped, max 2 art px, ~200ms. Big screen only (skipped < 1024px wide).
 *  Moves the target with relative left/top, not transform: a transform would make it
 *  the containing block of its position:fixed children, so they would jump. */
export function shake(intensity = 2, ms = 200, target: HTMLElement | null = browser() ? shakeRoot() : null) {
  if (!target || !live() || window.innerWidth < 1024) return;
  const amp = Math.min(2, Math.max(0, intensity)) * engine.scale;
  const prev = shaking.get(target);
  if (prev) clearTimeout(prev.timer);
  const st = target.style;
  const base = prev?.base ?? { left: st.left, top: st.top, position: st.position };
  if (getComputedStyle(target).position === "static") st.position = "relative";
  const stepMs = ms / SHAKE.length;
  let i = 0;
  const step = () => {
    const [dx, dy] = SHAKE[i++];
    st.left = `${Math.round((dx * amp) / 2)}px`;
    st.top = `${Math.round((dy * amp) / 2)}px`;
    if (i < SHAKE.length) shaking.set(target, { timer: window.setTimeout(step, stepMs), base });
    else {
      Object.assign(st, base);
      shaking.delete(target);
    }
  };
  step();
}

/** Freeze CSS animations under target and the particle engine for ms (clamped 0-90). */
export function hitStop(ms = 75, target: HTMLElement | null = browser() ? pixelRoot() : null) {
  if (!live()) return;
  const t = Math.min(90, Math.max(0, ms));
  engine.pause(t);
  if (!target) return;
  target.classList.add("px-hitstop");
  window.setTimeout(() => target.classList.remove("px-hitstop"), t);
}

let lastFlash = 0;
/** Full-screen impact flash, 2-3 frames. Throttled so it never repeats faster than 3 Hz. */
export function flash() {
  if (!browser()) return;
  const now = performance.now();
  if (now - lastFlash < 340) return;
  lastFlash = now;
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, { position: "fixed", inset: "0", zIndex: "80", pointerEvents: "none", background: "#fffaf0" });
  // light enough that sprites under it never read as the white "hurt" frame
  const frames = reducedMotion() ? [0.12] : [0.22, 0.1]; // one static, subtle frame when reduced
  const frameMs = reducedMotion() ? 100 : 40;
  let i = 0;
  const step = () => {
    if (i < frames.length) {
      el.style.opacity = String(frames[i++]);
      window.setTimeout(step, frameMs);
    } else el.remove();
  };
  step();
  document.body.appendChild(el);
}

/** Ghost trail: while target moves for `ms`, drop stepped-fading clones behind it. */
export function afterimage(target: HTMLElement | null, ms = 250) {
  if (!target || !live()) return;
  const every = 50;
  for (let t = 0; t < ms; t += every) {
    window.setTimeout(() => {
      if (!target.isConnected) return;
      const r = target.getBoundingClientRect();
      const ghost = target.cloneNode(true) as HTMLElement;
      ghost.setAttribute("aria-hidden", "true");
      ghost.removeAttribute("id");
      Object.assign(ghost.style, {
        position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
        margin: "0", pointerEvents: "none", zIndex: "44", opacity: "0.45", transform: "none", animation: "none",
      });
      document.body.appendChild(ghost);
      window.setTimeout(() => (ghost.style.opacity = "0.2"), every);
      window.setTimeout(() => ghost.remove(), every * 2);
    }, t);
  }
}

/** Rect just above an element's sprite head (or the element), so effects never paint over faces. */
export function aboveHead(el: Element | null | undefined): DOMRect | null {
  const r = (el?.querySelector(".px-sprite") ?? el)?.getBoundingClientRect();
  return r ? new DOMRect(r.x, r.y - r.height / 2, r.width, r.height / 2) : null;
}

/** Rect along an element's bottom edge, for dust/smoke at the feet. */
export function atFeet(el: Element | null | undefined): DOMRect | null {
  const r = (el?.querySelector(".px-sprite") ?? el)?.getBoundingClientRect();
  return r ? new DOMRect(r.x, r.bottom - r.height / 4, r.width, r.height / 4) : null;
}
