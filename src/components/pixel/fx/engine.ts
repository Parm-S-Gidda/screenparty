// Pooled pixel-art particle engine (docs/PIXEL_ART.md §8).
// Pure parts (palette, Pool, render) run under node for engine.test.ts;
// FxEngine only touches the DOM once attached/emitting in a browser.

export const PALETTE = {
  ink: ["#5c5478", "#3f3858", "#2b2540", "#1a1626", "#0e0b16"],
  cream: ["#fffaf0", "#f5ecd4", "#d9c9a3", "#a8946c", "#6b5a3e"],
  mustard: ["#fff2a8", "#f7c843", "#f0b429", "#c98a17", "#8a5a12"],
  tomato: ["#ffa08a", "#f26b55", "#e2493b", "#a8302a", "#6e1f22"],
  teal: ["#9ff0e0", "#5fd0c2", "#2fa8a0", "#1d7470", "#134a4c"],
  coral: ["#ffd0d6", "#ffa3b0", "#ee7c8e", "#b8506a", "#7a2e48"],
  grape: ["#c9b6f0", "#a98fd6", "#6f5aa0", "#4a3b75", "#2e2450"],
  leaf: ["#d8f59a", "#b6e36a", "#76b041", "#4a7a2a", "#2c4d1c"],
  sky: ["#d4efff", "#a8dcff", "#5aa9e6", "#3570b0", "#24467a"],
  rust: ["#ffcf8a", "#ffa04d", "#f27a2e", "#c4512a", "#7e2f2e"],
  steel: ["#e6e8f2", "#b9bdd0", "#8a8fa8", "#5d6180", "#3a3c56"],
} as const;
export type RampName = keyof typeof PALETTE;
export const NIGHT = ["#120f1c", "#191624", "#231e33"] as const;
export const ALL_COLORS: ReadonlySet<string> = new Set([...Object.values(PALETTE).flat(), ...NIGHT]);

export const MAX_PARTICLES = 400;

// Art-pixel size in CSS px, matching `--px` breakpoints in the art bible.
export const artScale = (viewportWidth: number) => (viewportWidth >= 1024 ? 4 : viewportWidth >= 640 ? 3 : 2);
export const toArt = (cssPx: number, scale: number) => Math.round(cssPx / scale);

// Hand-authored 1-bit shapes, drawn at `size` art px per bit.
const bitmap = (rows: string[]) =>
  rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === "#" ? [[x - (r.length >> 1), y - (rows.length >> 1)]] : [])));
export const SHAPES = {
  star: bitmap(["..#..", "..#..", "#####", "..#..", "..#.."]),
  sparkle: bitmap([".#.", "###", ".#."]),
  ring: bitmap([".###.", "#...#", "#...#", "#...#", ".###."]),
} as const;

export type Shape = "px" | "line" | "circle" | keyof typeof SHAPES;

export interface Particle {
  x: number; y: number; vx: number; vy: number; // art px, art px/s
  gravity: number; drag: number; // art px/s², exponential damping per s
  life: number; maxLife: number; age: number; // s
  size: number; grow: number; // chunk side / bitmap scale / circle radius (art px), change per s
  len: number; // line length (art px)
  shape: Shape;
  ramp: readonly string[]; // palette colours over the particle's life
  flutter: number; // sideways sway amplitude (art px/s)
  flip: number; // confetti edge-on flip rate (Hz, <= 3)
  blink: number; // on/off rate (Hz, <= 3)
  phase: number;
}

const DEFAULTS: Omit<Particle, "maxLife" | "age"> = {
  x: 0, y: 0, vx: 0, vy: 0, gravity: 0, drag: 0, life: 0.5, size: 1, grow: 0, len: 6,
  shape: "px", ramp: PALETTE.cream, flutter: 0, flip: 0, blink: 0, phase: 0,
};
export type ParticleInit = Partial<Omit<Particle, "maxLife" | "age">>;

// Fixed-size object pool: no allocation after construction, swap-remove on death.
export class Pool {
  readonly items: Particle[];
  readonly cap: number;
  alive = 0;
  constructor(cap = MAX_PARTICLES) {
    this.cap = cap;
    this.items = Array.from({ length: cap }, () => ({ ...DEFAULTS, maxLife: 0, age: 0 }));
  }
  spawn(init: ParticleInit): Particle | null {
    if (this.alive >= this.cap) return null;
    const p = this.items[this.alive++];
    Object.assign(p, DEFAULTS, init);
    p.maxLife = p.life;
    p.age = 0;
    return p;
  }
  update(dt: number) {
    const items = this.items;
    for (let i = 0; i < this.alive; i++) {
      const p = items[i];
      p.life -= dt;
      if (p.life <= 0) {
        items[i] = items[this.alive - 1];
        items[--this.alive] = p;
        i--;
        continue;
      }
      p.age += dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k + p.gravity * dt;
      p.x += (p.vx + (p.flutter ? Math.sin(p.phase + p.age * 5) * p.flutter : 0)) * dt;
      p.y += p.vy * dt;
      p.size = Math.max(0, p.size + p.grow * dt);
    }
  }
  clear() {
    this.alive = 0;
  }
}

export const colorAt = (p: Particle) =>
  p.ramp[Math.min(p.ramp.length - 1, Math.floor((p.age / p.maxLife) * p.ramp.length))];

// Pixel-stepped circle outline (midpoint algorithm), integer coords only.
export function circlePoints(r: number): [number, number][] {
  const out: [number, number][] = [];
  let x = r, y = 0, err = 1 - r;
  while (x >= y) {
    for (const [a, b] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) out.push([a, b]);
    y++;
    if (err < 0) err += 2 * y + 1;
    else { x--; err += 2 * (y - x) + 1; }
  }
  return out;
}

type Ctx = Pick<CanvasRenderingContext2D, "fillRect"> & { fillStyle: CanvasRenderingContext2D["fillStyle"] };
const on = (age: number, hz: number) => !hz || Math.floor(age * hz * 2) % 2 === 0;

export function render(ctx: Ctx, pool: Pool) {
  for (let i = 0; i < pool.alive; i++) {
    const p = pool.items[i];
    if (!on(p.age, p.blink)) continue;
    const x = Math.round(p.x), y = Math.round(p.y);
    const s = Math.max(1, Math.round(p.size));
    ctx.fillStyle = colorAt(p);
    switch (p.shape) {
      case "px": {
        const edgeOn = !on(p.age + p.phase, p.flip);
        if (edgeOn) ctx.fillStyle = p.ramp[p.ramp.length - 1];
        ctx.fillRect(x - (s >> 1), y - (s >> 1), s, edgeOn ? 1 : s);
        break;
      }
      case "line": {
        const l = Math.max(1, Math.round(p.len));
        if (Math.abs(p.vx) >= Math.abs(p.vy)) ctx.fillRect(p.vx < 0 ? x : x - l, y, l, 1);
        else ctx.fillRect(x, p.vy < 0 ? y : y - l, 1, l);
        break;
      }
      case "circle":
        for (const [a, b] of circlePoints(Math.round(p.size))) ctx.fillRect(x + a, y + b, 1, 1);
        break;
      default:
        for (const [a, b] of SHAPES[p.shape]) ctx.fillRect(x + a * s, y + b * s, s, s);
    }
  }
}

export type Spawn = (init: ParticleInit) => unknown;
export interface Ambient {
  rate: number; // spawns per second
  spawn: (s: Spawn, w: number, h: number) => void;
}

// Browser runtime: one low-res fixed canvas, upscaled with image-rendering: pixelated.
export class FxEngine {
  readonly pool = new Pool();
  scale = 4;
  w = 0;
  h = 0;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private owned = false; // canvas created by ensure() (no <FxLayer/>), removed when idle
  private raf = 0;
  private last = 0;
  private pausedUntil = 0;
  private ambients = new Map<Ambient, number>(); // emitter -> spawn accumulator
  private readonly spawnFn: Spawn = (init) => this.pool.spawn(init);

  attach(canvas: HTMLCanvasElement) {
    if (this.canvas && this.canvas !== canvas) this.dropCanvas();
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    window.addEventListener("resize", this.resize);
    this.resize();
  }

  detach(canvas: HTMLCanvasElement) {
    if (this.canvas !== canvas) return;
    this.reset();
    this.dropCanvas();
  }

  // Lazily create a body-level canvas so emitters work on pages without <FxLayer/>.
  ensure(): boolean {
    if (this.canvas) return true;
    if (typeof document === "undefined") return false;
    const c = document.createElement("canvas");
    styleCanvas(c);
    document.body.appendChild(c);
    this.attach(c);
    this.owned = true;
    return true;
  }

  emit(preset: (s: Spawn, x: number, y: number) => void, cssX: number, cssY: number) {
    if (!this.ensure()) return;
    preset(this.spawnFn, cssX / this.scale, cssY / this.scale);
    this.start();
  }

  ambient(a: Ambient): () => void {
    if (!this.ensure()) return () => {};
    this.ambients.set(a, 0);
    this.start();
    return () => void this.ambients.delete(a);
  }

  pause(ms: number) {
    this.pausedUntil = Math.max(this.pausedUntil, performance.now() + ms);
  }

  reset() {
    this.pool.clear();
    this.ambients.clear();
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ctx?.clearRect(0, 0, this.w, this.h);
  }

  private resize = () => {
    const c = this.canvas;
    if (!c) return;
    this.scale = artScale(window.innerWidth);
    this.w = Math.ceil(window.innerWidth / this.scale);
    this.h = Math.ceil(window.innerHeight / this.scale);
    c.width = this.w;
    c.height = this.h;
    c.style.width = `${this.w * this.scale}px`;
    c.style.height = `${this.h * this.scale}px`;
    if (this.ctx) this.ctx.imageSmoothingEnabled = false;
  };

  private dropCanvas() {
    window.removeEventListener("resize", this.resize);
    if (this.owned) this.canvas?.remove();
    this.canvas = this.ctx = null;
    this.owned = false;
  }

  private start() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000); // clamp after tab switches
    this.last = now;
    if (now >= this.pausedUntil) {
      for (const [a, acc] of this.ambients) {
        let n = acc + a.rate * dt;
        for (; n >= 1; n--) a.spawn(this.spawnFn, this.w, this.h);
        this.ambients.set(a, n);
      }
      this.pool.update(dt);
    }
    const ctx = this.ctx;
    if (ctx) {
      ctx.clearRect(0, 0, this.w, this.h);
      render(ctx, this.pool);
    }
    if (this.pool.alive || this.ambients.size) {
      this.raf = requestAnimationFrame(this.tick);
    } else {
      this.raf = 0; // idle: loop stops until the next emit
      if (this.owned) this.dropCanvas();
    }
  };
}

export function styleCanvas(c: HTMLCanvasElement) {
  c.setAttribute("aria-hidden", "true");
  Object.assign(c.style, {
    position: "fixed", left: "0", top: "0", zIndex: "45", pointerEvents: "none", imageRendering: "pixelated",
  });
}
