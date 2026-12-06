// Effect presets. Coordinates are art px on the low-res canvas; colours come
// only from PALETTE. Each preset clamps its own particle count.
import { PALETTE, type Ambient, type RampName, type Spawn } from "./engine.ts";

export interface FxOpts {
  count?: number;
  color?: RampName; // tint ramp (burst/sparkle/shockwave/speedLines...)
  dir?: "left" | "right" | "up" | "down"; // speedLines
  w?: number; // target size in art px (teleport, fx.at fills these in)
  h?: number;
  rate?: number; // ambient spawns per second
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const n = (o: FxOpts, def: number, cap: number) => Math.max(0, Math.min(cap, Math.round(o.count ?? def)));
const r = (name: RampName, ...idx: number[]) => idx.map((i) => PALETTE[name][i]);
const CONFETTI: RampName[] = ["mustard", "tomato", "teal", "coral", "grape", "leaf", "sky"];

const radial = (s: Spawn, x: number, y: number, count: number, speed: [number, number], extra: Parameters<Spawn>[0]) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd(-0.3, 0.3);
    const v = rnd(...speed);
    s({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ...extra });
  }
};

export const presets = {
  // Impact explosion: a tight ring of coloured chunks flung out with gravity, a
  // few sparkles. Kept small (and not cream-led) so it never smothers the
  // sprite or nameplate it fires on.
  burst(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const c = o.color ?? "mustard";
    const ramp = r(c, 0, 1, 2, 3);
    for (let i = 0, k = n(o, 14, 40); i < k; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(30, 70);
      s({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, gravity: 160, drag: 2.6, size: pick([1, 2, 2]),
        grow: -2, life: rnd(0.3, 0.55), ramp });
    }
    radial(s, x, y, 4, [40, 60], { shape: "sparkle", drag: 4, life: 0.35, ramp });
  },

  // Collectible twinkle: a few stars that pop and fade in place.
  sparkle(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const ramp = [PALETTE.cream[0], ...r(o.color ?? "mustard", 0, 1, 3)];
    for (let i = 0, k = n(o, 6, 16); i < k; i++)
      s({ x: x + rnd(-10, 10), y: y + rnd(-8, 8), vy: rnd(-12, -4), drag: 1, life: rnd(0.45, 0.9),
        shape: i % 3 ? "sparkle" : "star", ramp });
  },

  smoke(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const ramp = [PALETTE.cream[1], PALETTE.cream[2], PALETTE.ink[0], PALETTE.ink[1]];
    for (let i = 0, k = n(o, 10, 30); i < k; i++)
      s({ x: x + rnd(-4, 4), y: y + rnd(-2, 2), vx: rnd(-14, 14), vy: rnd(-26, -10), drag: 1.6, size: pick([2, 3]),
        grow: 2, life: rnd(0.6, 1), ramp });
  },

  dust(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const ramp = r("cream", 2, 3, 4);
    for (let i = 0, k = n(o, 8, 24); i < k; i++)
      s({ x: x + rnd(-3, 3), y, vx: rnd(-45, 45), vy: rnd(-28, -8), gravity: 70, drag: 2.5, size: pick([1, 2]),
        life: rnd(0.3, 0.55), ramp });
  },

  // Pixel scraps shot upward that flutter down, flipping edge-on.
  confetti(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    for (let i = 0, k = n(o, 40, 120); i < k; i++) {
      const c = CONFETTI[i % CONFETTI.length];
      s({ x, y, vx: rnd(-70, 70), vy: rnd(-150, -70), gravity: 110, drag: 1.4, size: 2, flutter: rnd(10, 22),
        flip: rnd(1.5, 3), phase: rnd(0, 6), life: rnd(1.4, 2.4), ramp: r(c, 1, 2, 3) });
    }
  },

  // Expanding stepped pixel ring.
  shockwave(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const c = o.color ?? "mustard";
    s({ x, y, shape: "circle", size: 2, grow: 80, life: 0.28, ramp: r(c, 0, 2, 3) });
  },

  speedLines(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const d = o.dir ?? "right";
    const horiz = d === "left" || d === "right";
    const sign = d === "left" || d === "up" ? -1 : 1;
    const ramp = o.color ? r(o.color, 0, 1, 2) : r("cream", 0, 1, 2);
    for (let i = 0, k = n(o, 10, 30); i < k; i++) {
      const off = rnd(-18, 18), v = sign * rnd(220, 340), lead = sign * rnd(-10, 6);
      s({ x: x + (horiz ? lead : off), y: y + (horiz ? off : lead), vx: horiz ? v : 0, vy: horiz ? 0 : v,
        shape: "line", len: rnd(6, 16), life: rnd(0.12, 0.22), ramp });
    }
  },

  // 2-3 frame bright star at the point of contact.
  impactFlash(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    s({ x, y, shape: "star", size: 3, grow: 30, life: 0.06, ramp: [PALETTE.cream[0], PALETTE.mustard[0]] });
    if (o.count !== 0) radial(s, x, y, 8, [60, 90], { size: 1, drag: 5, life: 0.18, ramp: [PALETTE.cream[0], PALETTE.mustard[1]] });
  },

  // Vertical pixel-column dissolve rising out of a w x h box centred on (x, y).
  teleport(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const w = o.w ?? 16, h = o.h ?? 24;
    const ramp = [PALETTE.sky[0], PALETTE.teal[0], PALETTE.teal[1], PALETTE.teal[2], PALETTE.grape[2]];
    const k = n(o, Math.min(120, w * 3), 120);
    for (let i = 0; i < k; i++) {
      const col = Math.floor(rnd(-w / 2, w / 2));
      s({ x: x + col, y: y + rnd(-h / 2, h / 2), vy: rnd(-140, -50), drag: 0.5, life: rnd(0.25, 0.6),
        size: 1, ramp });
    }
  },

  spawnPoof(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const ramp = [PALETTE.cream[0], PALETTE.cream[1], PALETTE.cream[2], PALETTE.ink[0]];
    radial(s, x, y, n(o, 12, 24), [30, 55], { size: 3, grow: -3, drag: 4, life: rnd(0.4, 0.55), ramp });
    presets.sparkle(s, x, y, { count: 4, color: o.color });
  },

  despawnPoof(s: Spawn, x: number, y: number, o: FxOpts = {}) {
    const ramp = [PALETTE.cream[1], PALETTE.cream[2], PALETTE.ink[0], PALETTE.ink[1]];
    radial(s, x, y, n(o, 10, 24), [20, 40], { size: 2, grow: 2, drag: 3, vy: -10, life: 0.5, ramp });
    presets.dust(s, x, y + 6, { count: 6 });
  },
};
export type PresetName = keyof typeof presets;

// Ambient emitters, started with fx.ambient(). Rates are per second; blinks stay <= 3 Hz.
export const ambients = {
  stars: (o: FxOpts = {}): Ambient => ({
    rate: o.rate ?? 6,
    spawn: (s, w, h) => s({ x: rnd(0, w), y: rnd(0, h * 0.6), shape: Math.random() < 0.25 ? "star" : "sparkle",
      life: rnd(1.6, 3), ramp: [PALETTE.ink[0], PALETTE.cream[2], PALETTE.cream[0], PALETTE.cream[2], PALETTE.ink[0]] }),
  }),
  embers: (o: FxOpts = {}): Ambient => ({
    rate: o.rate ?? 10,
    spawn: (s, w, h) => s({ x: rnd(0, w), y: h + 1, vy: rnd(-40, -18), flutter: rnd(4, 10), phase: rnd(0, 6),
      life: rnd(2, 4), ramp: [PALETTE.mustard[0], PALETTE.mustard[1], PALETTE.tomato[1], PALETTE.tomato[2], PALETTE.tomato[3]] }),
  }),
  fireflies: (o: FxOpts = {}): Ambient => ({
    rate: o.rate ?? 2,
    spawn: (s, w, h) => s({ x: rnd(0, w), y: rnd(h * 0.35, h), vx: rnd(-6, 6), vy: rnd(-5, 3), flutter: 6,
      phase: rnd(0, 6), life: rnd(3, 5), ramp: [PALETTE.leaf[3], PALETTE.leaf[1], PALETTE.leaf[0], PALETTE.mustard[0], PALETTE.leaf[0], PALETTE.leaf[1], PALETTE.leaf[3]] }),
  }),
  // Steady confetti rain from the top edge (used by <Confetti/>): ~count pieces on screen.
  confettiRain: (o: FxOpts = {}): Ambient => {
    const fall = 6; // seconds to cross the screen
    return {
      rate: (o.count ?? 80) / fall,
      spawn: (s, w, h) => {
        const c = pick(CONFETTI);
        s({ x: rnd(0, w), y: -2, vy: (h + 4) / fall, flutter: rnd(8, 20), flip: rnd(1.5, 3), phase: rnd(0, 6),
          size: 2, life: fall, ramp: [PALETTE[c][1], PALETTE[c][1], PALETTE[c][3]] });
      },
    };
  },
};
export type AmbientName = keyof typeof ambients;
