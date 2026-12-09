// Generates the layered pixel-art environments (docs/PIXEL_ART.md §9).
//   node scripts/pixel/gen-backdrops.mjs
// Outputs public/sprites/env/<scene>/*.png, the scene manifest
// src/components/pixel/backdrops/scenes.gen.ts and a contact sheet
// docs/pixel-art/backdrops-preview.png. All art is drawn here: palette-only
// colours, nearest-neighbour, light from the top-left (moon side).
/* eslint-disable @typescript-eslint/no-unused-expressions -- terse comma-joined pixel plots */
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "public/sprites/env");
const MANIFEST = path.join(ROOT, "src/components/pixel/backdrops/scenes.gen.ts");
const PREVIEW = path.join(ROOT, "docs/pixel-art/backdrops-preview.png");
// Safe core W x H: every framing/focal prop lives inside it and it is always
// shown whole (PixelBackdrop contains it at an integer scale). Each scene
// canvas adds a bleed of BX/BY art px per side (CW x CH) that continues the
// sky, ground and side scenery and may be cropped. Scene code draws in core
// coordinates: x runs X0..X1 (-80..400), y runs Y0..Y1 (-45..225).
const W = 320;
const H = 180;
const BX = 80;
const BY = 45;
const CW = W + 2 * BX;
const CH = H + 2 * BY;
const X0 = -BX, X1 = W + BX, Y0 = -BY, Y1 = H + BY;

// ---------------------------------------------------------------- palette
const RAMPS = {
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
};
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const COL = {};
for (const [k, r] of Object.entries(RAMPS)) r.forEach((h, i) => (COL[k + (i + 1)] = hexRgb(h)));
COL.night1 = hexRgb("#231e33");
COL.night2 = hexRgb("#191624");
COL.night3 = hexRgb("#120f1c");
// Neutral night tones ordered dark -> light, for relighting.
const LADDER = ["ink5", "night3", "ink4", "night1", "ink3", "ink2", "ink1"];
const WARM = { ink5: "night3", night3: "grape5", ink4: "grape5", night2: "grape5", night1: "grape4", ink3: "grape4", ink2: "coral4", ink1: "coral3" };

function shift(name, n, warm = false) {
  if (n === 0) return name;
  if (name === "night2") name = "ink4";
  const li = LADDER.indexOf(name);
  if (li >= 0) {
    if (warm && n > 0) return shift(WARM[name], n - 1, warm);
    return LADDER[Math.max(0, Math.min(LADDER.length - 1, li + n))];
  }
  const ramp = name.slice(0, -1);
  const i = +name.slice(-1);
  return ramp + Math.max(1, Math.min(5, i - n));
}

// ---------------------------------------------------------------- helpers
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 2x2 ordered dither threshold
const BAYER = [0.125, 0.625, 0.875, 0.375];
const bayer = (x, y) => BAYER[(mod(y, 2) << 1) | mod(x, 2)];
// 4x4 ordered threshold: 16 levels, for long smooth gradients (tank water)
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer4 = (x, y) => (B4[mod(y, 4) * 4 + mod(x, 4)] + 0.5) / 16;

// `new Img()` is a full scene canvas (origin offset by the bleed); `new Img(w, h)`
// is a sprite. x0..x1 / y0..y1 are the logical bounds callers loop over.
class Img {
  constructor(w = CW, h = CH, wrap = false, ox = w === CW ? BX : 0, oy = h === CH ? BY : 0) {
    this.w = w;
    this.h = h;
    this.wrap = wrap;
    this.ox = ox;
    this.oy = oy;
    [this.x0, this.x1, this.y0, this.y1] = [-ox, w - ox, -oy, h - oy];
    this.d = new Uint8ClampedArray(w * h * 4);
    this.n = new Array(w * h).fill(null);
  }
  idx(x, y) {
    x = Math.floor(x) + this.ox;
    y = Math.floor(y) + this.oy;
    if (this.wrap) x = mod(x, this.w);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    return y * this.w + x;
  }
  set(x, y, c, a = 255) {
    if (!c) return;
    const i = this.idx(x, y);
    if (i < 0) return;
    const rgb = COL[c];
    if (!rgb) throw new Error("not a palette colour: " + c);
    this.d.set([...rgb, a], i * 4);
    this.n[i] = c;
  }
  get(x, y) {
    const i = this.idx(x, y);
    return i < 0 ? null : this.n[i];
  }
  alpha(x, y) {
    const i = this.idx(x, y);
    return i < 0 ? 0 : this.d[i * 4 + 3];
  }
  rect(x, y, w, h, c, a) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, a);
  }
  // relight an opaque pixel by n ramp steps
  shift(x, y, n, warm) {
    const c = this.get(x, y);
    if (c && this.alpha(x, y) === 255) this.set(x, y, shift(c, n, warm));
  }
}

// Pixel-map sprite: rows of chars, legend char -> colour ('.' = clear).
function spr(rows, legend) {
  const img = new Img(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => ch !== "." && ch !== " " && img.set(x, y, legend[ch])));
  return img;
}
function blit(dst, src, ox, oy, { flip = false, alphaMul = 1 } = {}) {
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const a = src.d[(y * src.w + x) * 4 + 3];
      if (!a) continue;
      dst.set(ox + (flip ? src.w - 1 - x : x), oy + y, src.n[y * src.w + x], Math.round(a * alphaMul));
    }
}
function strip(frames) {
  const s = new Img(frames[0].w * frames.length, frames[0].h, false, 0, 0);
  frames.forEach((f, i) => blit(s, f, i * f.w, 0));
  return s;
}

// Boolean mask with 1-px edge lighting (top/left lit, bottom/right shadow).
class Mask {
  constructor(w = CW, h = CH, wrap = false, ox = w === CW ? BX : 0, oy = h === CH ? BY : 0) {
    this.w = w;
    this.h = h;
    this.wrap = wrap;
    this.ox = ox;
    this.oy = oy;
    [this.x0, this.x1, this.y0, this.y1] = [-ox, w - ox, -oy, h - oy];
    this.m = new Uint8Array(w * h);
  }
  set(x, y, v = 1) {
    x = Math.floor(x) + this.ox;
    y = Math.floor(y) + this.oy;
    if (this.wrap) x = mod(x, this.w);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.m[y * this.w + x] = v;
  }
  get(x, y) {
    x += this.ox;
    y += this.oy;
    if (this.wrap) x = mod(x, this.w);
    if (x < 0 || x >= this.w || y >= this.h) return 1; // outside sides/bottom counts as filled
    if (y < 0) return 0;
    return this.m[y * this.w + x];
  }
}
function paint(img, mask, { hi, base, lo, hi2, a = 255, fn }) {
  for (let y = mask.y0; y < mask.y1; y++)
    for (let x = mask.x0; x < mask.x1; x++) {
      if (!mask.m[(y + mask.oy) * mask.w + x + mask.ox]) continue;
      let c = base;
      const up = mask.get(x, y - 1), left = mask.get(x - 1, y);
      const down = mask.get(x, y + 1), right = mask.get(x + 1, y);
      if (!up || !left) c = hi;
      else if (hi2 && (!mask.get(x, y - 2) || !mask.get(x - 2, y))) c = hi2;
      else if (!down || !right) c = lo;
      if (fn) c = fn(x, y, c) ?? c;
      img.set(x, y, c, a);
    }
}
function disc(mask, cx, cy, r) {
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
    for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r * r + r * 0.6) mask.set(x, y);
    }
}

// Vertical gradient through colour stops, dithered (2x2 ordered) at each seam.
function skyGrad(img, stops, xFn, soft = false, th = bayer) {
  for (let y = img.y0; y < img.y1; y++)
    for (let x = img.x0; x < img.x1; x++) {
      const st = xFn ? xFn(x, y) : stops;
      let k = 0;
      while (k < st.length - 2 && y >= st[k + 1][0]) k++;
      const [y0, c0] = st[k];
      const [y1, c1] = st[k + 1] ?? st[k];
      const f = y1 === y0 ? 0 : clamp((y - y0) / (y1 - y0), 0, 1);
      const f2 = soft ? f : clamp((f - 0.3) / 0.4, 0, 1);
      img.set(x, y, f2 > th(x, y) ? c1 : c0);
    }
}

const STAR = {
  dim: (img, x, y) => img.set(x, y, "ink2"),
  mid: (img, x, y) => img.set(x, y, "ink1"),
  hi: (img, x, y) => img.set(x, y, "cream3"),
  plus: (img, x, y, a = 255) => {
    img.set(x, y, "cream1", a);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) img.set(x + dx, y + dy, "ink1", a);
  },
};
// Scatter stars on the sky (denser near the top). Bright ones go to `tw`.
function stars(img, R, { n = 100, yMax = 110, tw, twN = 8, keep = () => true }) {
  // same density as the core over the whole canvas width and the top bleed
  const ys = yMax - img.y0;
  n = Math.round((n * (img.x1 - img.x0) * ys) / (W * yMax));
  for (let i = 0; i < n; i++) {
    const x = img.x0 + Math.floor(R() * (img.x1 - img.x0));
    const y = img.y0 + Math.floor(Math.pow(R(), 1.6) * ys);
    if (!keep(x, y)) continue;
    const r = R();
    (r < 0.55 ? STAR.dim : r < 0.88 ? STAR.mid : STAR.hi)(img, x, y);
  }
  if (tw) {
    twN = Math.round((twN * (tw.x1 - tw.x0)) / W);
    for (let i = 0; i < twN; i++) {
      const x = tw.x0 + 3 + Math.floor(R() * (tw.x1 - tw.x0 - 6));
      const y = tw.y0 + 3 + Math.floor(Math.pow(R(), 1.4) * (yMax - 20 - tw.y0));
      if (keep(x, y)) STAR.plus(tw, x, y);
    }
  }
}
function moon(img, cx, cy, r, { halo = true } = {}) {
  if (halo)
    for (let y = cy - r - 7; y <= cy + r + 7; y++)
      for (let x = cx - r - 7; x <= cx + r + 7; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r + 1 && d < r + 4) img.shift(x, y, 1);
        else if (d >= r + 4 && d < r + 7 && bayer(x, y) < 0.5) img.shift(x, y, 1);
      }
  const m = new Mask();
  disc(m, cx, cy, r);
  paint(img, m, {
    hi: "cream1",
    base: "cream2",
    lo: "cream3",
    fn: (x, y, c) => {
      // terminator: lower-right crescent in shade
      if (Math.hypot(x - cx + r * 0.35, y - cy + r * 0.35) > r * 1.05) return "cream3";
      return c;
    },
  });
  for (const [dx, dy, s] of [[-3, 1, 2], [2, -3, 1], [1, 3, 1]]) {
    const x0 = Math.round(cx + (dx * r) / 9), y0 = Math.round(cy + (dy * r) / 9);
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) img.set(x0 + i, y0 + j, "cream3");
  }
}
// Puffy cloud: union of discs, flat-ish bottom, lit top-left.
function cloud(img, x, y, w, C, R, a = 255) {
  const m = new Mask(img.w, img.h, img.wrap, img.ox, img.oy);
  const n = Math.max(2, Math.round(w / 9));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const r = 3 + Math.sin(t * Math.PI) * (w / 7) + R() * 2;
    disc(m, x + t * w, y - r * 0.4, r);
  }
  // flatten bottom
  for (let j = y + 1; j < y + w; j++) for (let i = x - w; i < x + 2 * w; i++) m.set(i, j, 0);
  paint(img, m, { ...C, a });
}
// Mountains from peak list; lit left faces, shadowed right faces, snow caps.
function mountains(img, peaks, C, seed = 1) {
  const R = rng(seed);
  const J = (x) => Math.round(Math.sin(x * 0.37 + seed) * 1.1 + Math.sin(x * 0.11 + seed * 3) * 1.6);
  const top = {};
  for (let x = img.x0; x < img.x1; x++) {
    let best = 1e9, bp = null;
    for (const p of peaks) {
      const dx = Math.abs(x - p.x);
      const y = p.y + Math.floor(dx * (x < p.x ? p.sl ?? 0.75 : p.sr ?? 0.9)) + (dx > 2 ? J(x) : 0);
      if (y < best) (best = y), (bp = p);
    }
    top[x] = [best, bp];
  }
  for (let x = img.x0; x < img.x1; x++) {
    const [ty, p] = top[x];
    const lit = x < p.x;
    for (let y = Math.max(img.y0, ty); y < img.y1; y++) {
      let c = lit ? C.lit : C.shade;
      if (y === ty) c = lit ? C.ridge ?? c : c;
      const snowLine = p.y + (p.snow ?? 0) + J(mod(x * 3, W));
      if (C.snowLit && y < snowLine) c = lit ? C.snowLit : C.snowShade;
      // rock gullies on the lit faces
      if (lit && y > snowLine + 2 && mod(x + y * 2 + Math.floor(p.x), 23) === 0 && R() < 0.5) c = C.shade;
      // atmospheric fade toward the base
      const f = (y - ty) / Math.max(1, (C.base ?? H) - ty);
      if (C.fade && f > 0.35 && (f - 0.35) * 1.6 > bayer(x, y)) c = C.fade;
      img.set(x, y, c);
    }
  }
}
function pine(img, cx, base, h, C) {
  const trunkH = Math.max(1, Math.round(h * 0.08));
  const crownH = h - trunkH;
  const tiers = h >= 40 ? 4 : h >= 18 ? 3 : 2;
  const maxHalf = Math.max(2, Math.round(h * (C.fat ?? 0.3)));
  const top = base - h;
  for (let y = 0; y < crownH; y++) {
    const tt = (y / crownH) * tiers;
    const ti = Math.floor(tt), lf = tt - ti;
    const b = maxHalf * (0.45 + (0.55 * (ti + 1)) / tiers);
    const half = Math.round(ti === 0 ? b * lf : b * (0.6 + 0.4 * lf));
    for (let x = -half; x <= half; x++) {
      let c = x <= -Math.ceil(half * 0.25) ? C.base : C.lo;
      // moonlit branch tips: bottom-left of each tier
      if (lf > 0.82 && x < -half + 2 && half > 2) c = C.hi;
      img.set(cx + x, top + y, c);
    }
  }
  for (let y = base - trunkH; y < base; y++) img.set(cx, y, C.trunk ?? C.lo);
}
function building(img, x, y, w, C, R, { litP = 0.25, winW = 1, winH = 2, gx = 2, gy = 2, bottom = Y1, rim = true } = {}) {
  for (let j = y; j < bottom; j++)
    for (let i = x; i < x + w; i++) {
      let c = C.base;
      if (j === y || i === x) c = C.hi;
      else if (rim && i === x + w - 1) c = C.lo;
      img.set(i, j, c);
    }
  for (let wy = y + 3; wy + winH < bottom - 1; wy += winH + gy)
    for (let wx = x + 2; wx + winW < x + w - 1; wx += winW + gx) {
      const lit = R() < litP;
      const c = lit ? C.lit[Math.floor(R() * C.lit.length)] : C.win;
      for (let j = 0; j < winH; j++) for (let i = 0; i < winW; i++) img.set(wx + i, wy + j, c);
    }
}
const FONT = {
  A: ["010", "101", "111", "101", "101"], B: ["110", "101", "110", "101", "110"], C: ["011", "100", "100", "100", "011"],
  D: ["110", "101", "101", "101", "110"], E: ["111", "100", "110", "100", "111"], F: ["111", "100", "110", "100", "100"],
  G: ["011", "100", "101", "101", "011"], H: ["101", "101", "111", "101", "101"], I: ["111", "010", "010", "010", "111"],
  K: ["101", "101", "110", "101", "101"], L: ["100", "100", "100", "100", "111"], M: ["10001", "11011", "10101", "10001", "10001"],
  N: ["1001", "1101", "1011", "1001", "1001"], O: ["010", "101", "101", "101", "010"], P: ["110", "101", "110", "100", "100"],
  Q: ["010", "101", "101", "110", "011"], R: ["110", "101", "110", "101", "101"], S: ["011", "100", "010", "001", "110"],
  T: ["111", "010", "010", "010", "010"], U: ["101", "101", "101", "101", "111"], V: ["101", "101", "101", "101", "010"],
  W: ["10001", "10001", "10101", "11011", "10001"], Y: ["101", "101", "010", "010", "010"], "?": ["110", "001", "010", "000", "010"],
  "$": ["011", "110", "010", "011", "110"], " ": ["00", "00", "00", "00", "00"], "!": ["1", "1", "1", "0", "1"],
};
const textW = (s) => [...s].reduce((a, ch) => a + FONT[ch][0].length + 1, -1);
function text(img, s, x, y, c, shadow) {
  for (const ch of s) {
    const g = FONT[ch];
    g.forEach((row, j) =>
      [...row].forEach((b, i) => {
        if (b !== "1") return;
        if (shadow) img.set(x + i + 1, y + j + 1, shadow);
        img.set(x + i, y + j, c);
      }),
    );
    x += g[0].length + 1;
  }
}
// Soft glow sprite: stepped alpha rings of one colour (alpha allowed for light, like fog).
function glow(rx, ry, c, alphas = [70, 45, 25]) {
  const img = new Img(rx * 2 + 1, ry * 2 + 1);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const d = Math.hypot((x - rx) / rx, (y - ry) / ry);
      const k = Math.floor(d * alphas.length + (bayer(x, y) - 0.5) * 0.5);
      if (k >= 0 && k < alphas.length) img.set(x, y, c, alphas[k]);
    }
  return img;
}
// Light cone drawn straight onto the art grid at angle `th` (degrees; 0 =
// pointing down, + swings the tip right; `up` points it upward). Dithered in
// screen space, so a rotated beam is still clean pixel art (never CSS-rotated).
function cone(img, px, py, { len, w0, w1, c, a = 30, th = 0, up = false }) {
  const r = (th * Math.PI) / 180;
  const dx = Math.sin(r), dy = up ? -Math.cos(r) : Math.cos(r);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const ox = x + 0.5 - px, oy = y + 0.5 - py;
      const u = ox * dx + oy * dy;
      const t = u / (len - 1);
      if (t < 0 || t > 1) continue;
      const d = Math.abs(ox * dy - oy * dx) / ((w0 + (w1 - w0) * t) / 2);
      if (d > 1) continue;
      const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      if (fade < 1 && bayer(x, y) > fade) continue;
      img.set(x, y, c, Math.round(d < 0.5 ? a : a * 0.55));
    }
  return img;
}
// Bounding frame for cones at the given angles; returns size + pivot inside it.
function coneBox(o, angles) {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const th of angles) {
    const r = (th * Math.PI) / 180;
    const dx = Math.sin(r), dy = o.up ? -Math.cos(r) : Math.cos(r);
    for (const [u, h] of [[0, o.w0 / 2], [o.len, o.w1 / 2]])
      for (const sgn of [-1, 1]) {
        const x = u * dx + sgn * h * dy, y = u * dy - sgn * h * dx;
        (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
      }
  }
  const px = Math.ceil(-x0) + 1, py = Math.ceil(-y0) + 1;
  return { w: px + Math.ceil(x1) + 2, h: py + Math.ceil(y1) + 2, px, py };
}
// Sweeping spotlight as a ping-pong frame strip (base +/- amp degrees in n
// stops), played with steps(): replaces a continuous CSS rotate (QA #17).
// Returns the strip plus the pivot offset inside a frame.
function sweep(o, base, amp, n = 6) {
  const k = Array.from({ length: n }, (_, i) => base + amp * ((2 * i) / (n - 1) - 1));
  const seq = [...k, ...k.slice(1, -1).reverse()];
  const b = coneBox(o, k);
  return { img: strip(seq.map((th) => cone(new Img(b.w, b.h), b.px, b.py, { ...o, th }))), frames: seq.length, px: b.px, py: b.py };
}
// Drifting fog band: blobby stepped shapes with dithered alpha edges.
function fog(w, R, { y0, y1, c, a = 60, n = 14 }) {
  const img = new Img(w, CH, true, 0, BY);
  const m = new Mask(w, CH, true, 0, BY);
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = y0 + R() * (y1 - y0), r = 6 + R() * 12;
    for (let k = 0; k < 4; k++) disc(m, x + k * r * 0.9, y + Math.sin(k) * 2, r * (1 - k * 0.15));
  }
  for (let y = Y0; y < Y1; y++)
    for (let x = 0; x < w; x++) {
      if (!m.get(x, y)) continue;
      const edge = !m.get(x, y - 2) || !m.get(x - 3, y) || !m.get(x + 3, y);
      if (edge && bayer(x, y) < 0.5) continue;
      img.set(x, y, c, edge ? Math.round(a * 0.6) : a);
    }
  return img;
}

// ---------------------------------------------------------------- scene registry
const SCENES = {};
const pending = [];
function save(scene, name, img) {
  const dir = path.join(OUT, scene);
  fs.mkdirSync(dir, { recursive: true });
  pending.push(
    sharp(Buffer.from(img.d.buffer), { raw: { width: img.w, height: img.h, channels: 4 } })
      .png({ compressionLevel: 9 })
      .toFile(path.join(dir, name + ".png")),
  );
  return `/sprites/env/${scene}/${name}.png`;
}
// Scene builder: layers bottom->top; props attach to a layer (moves with its pan).
function scene(id) {
  const s = { layers: [], props: [], imgs: [] };
  SCENES[id] = s;
  return {
    layer(name, img, opts = {}) {
      s.layers.push({ src: save(id, name, img), ...opts });
      s.imgs.push({ img, frames: 1 });
      return s.layers.length - 1;
    },
    prop(name, img, { layer, x, y, frames = 1, ...opts }) {
      const w = img.w / frames;
      s.props.push({ src: save(id, name, img), layer, x, y, w, h: img.h, frames, ...opts });
      s.imgs.push({ img, frames, x, y, prop: true, layer });
    },
    // reuse an already-saved prop image
    propAgain(src, img, { layer, x, y, frames = 1, ...opts }) {
      const w = img.w / frames;
      s.props.push({ src, layer, x, y, w, h: img.h, frames, ...opts });
      s.imgs.push({ img, frames, x, y, prop: true, layer });
    },
    get last() {
      return s.props[s.props.length - 1].src;
    },
  };
}

// ---------------------------------------------------------------- shared sprites
const firefly = (() => {
  const f = new Img(5, 5);
  for (const [x, y] of [[2, 1], [1, 2], [3, 2], [2, 3]]) f.set(x, y, "mustard2", 110);
  for (const [x, y] of [[2, 0], [0, 2], [4, 2], [2, 4]]) f.set(x, y, "mustard3", 40);
  f.set(2, 2, "mustard1");
  return f;
})();
const bubble = spr([".aa.", "ab.a", "a..a", ".aa."], { a: "sky2", b: "sky1" });
const vignette = (() => {
  // stepped elliptical darkening toward the edges (keeps centred panels readable)
  // normalised to the core, so it keeps darkening out through the bleed
  const v = new Img();
  for (let y = Y0; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const d = Math.hypot((x - W / 2 + 0.5) / (W / 2), (y - H / 2 + 0.5) / (H / 2));
      const k = Math.floor((d - 0.76) * 6 + bayer(x, y) * 0.6);
      if (k > 0) v.set(x, y, "ink5", Math.min(170, k * 38));
    }
  return v;
})();
save("shared", "vignette", vignette);
const FIREFLY = save("shared", "firefly", firefly);
const BUBBLE = save("shared", "bubble", bubble);

// Bulb row/border overlay: 3 frames, every third bulb lit per frame (chase).
function bulbChase(points, w, h) {
  return strip(
    [0, 1, 2].map((k) => {
      const f = new Img(w, h);
      points.forEach(([x, y], i) => {
        if (i % 3 !== k) return;
        f.set(x, y, "mustard1");
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) f.set(x + dx, y + dy, "mustard2", 140);
      });
      return f;
    }),
  );
}
function fireflies(sc, layer, R, spots) {
  spots.forEach(([x, y], i) =>
    sc.propAgain(FIREFLY, firefly, { layer, x, y, anim: "float", dur: 7 + R() * 6, delay: -R() * 10, v: i % 3 }),
  );
}

// ================================================================ LOBBY / PODIUM
function city(id) {
  const R = rng(11);
  const sc = scene(id);
  const sky = new Img();
  skyGrad(sky, [[0, "night3"], [50, "ink4"], [95, "night1"], [125, "grape5"], [148, "grape4"]]);
  const tw = new Img();
  stars(sky, R, { n: 140, yMax: 115, tw, twN: 10 });
  moon(sky, 44, 30, 10);
  sc.layer("sky", sky);
  sc.layer("twinkle", tw, { anim: "twinkle", dur: 5 });
  const clouds = new Img(640, CH, true, 0, BY);
  for (let i = 0; i < 6; i++) cloud(clouds, i * 107 + R() * 40, 54 + R() * 26, 26 + R() * 30, { hi: "ink3", base: "night1", lo: "ink4" }, R);
  sc.layer("clouds", clouds, { drift: 260 });
  // far skyline
  const far = new Img();
  for (let x = X0 - 3; x < X1 + 3; ) {
    const w = 7 + Math.floor(R() * 13);
    const top = 104 + Math.floor(R() * 30) - (Math.abs(x - 160) < 70 ? 0 : 6);
    building(far, x, top, w, { base: "grape5", hi: "grape4", lo: "night1", win: "grape5", lit: ["coral4", "mustard4", "grape3"] }, R, { litP: 0.18, gy: 3, rim: false });
    if (R() < 0.25) for (let j = 1; j < 6; j++) far.set(x + 2, top - j, "grape4");
    x += w;
  }
  sc.layer("far", far);
  // mid: tall blocks framing the sides, low ones in the middle
  const mid = new Img();
  const C = { base: "ink4", hi: "ink3", lo: "ink5", win: "night3", lit: ["mustard3", "mustard4", "mustard4", "coral3"] };
  // [-78..-4] and [324..] are bleed: the skyline keeps stepping down/up past the frame
  const blocks = [[-82, 80, 24], [-58, 104, 20], [-38, 74, 34], [-4, 64, 30], [26, 88, 22], [48, 118, 18], [66, 132, 26], [92, 140, 30], [200, 138, 24], [224, 122, 22], [246, 96, 26], [272, 70, 30], [302, 84, 22], [324, 108, 20], [344, 78, 32], [376, 96, 26]];
  for (const [x, y, w] of blocks) building(mid, x, y, w, C, R, { litP: 0.28, gx: 2, gy: 3 });
  // water tower on the left block
  const tower = spr(
    [
      "....aaaaaaa....",
      "...abbbbbbba...",
      "..abbbbbbbbba..",
      "..accccccccca..",
      "..abcbcbcbcba..",
      "..abcbcbcbcba..",
      "..accccccccca..",
      "..abcbcbcbcba..",
      "..adddddddda...",
      "...e.e...e.e...",
      "...ee.e.e.ee...",
      "...e..eee..e...",
      "...e.e.e.e.e...",
      "...ee.....ee...",
    ],
    { a: "ink5", b: "ink3", c: "ink4", d: "night3", e: "ink3" },
  );
  blit(mid, tower, 4, 50);
  for (let j = 0; j < 22; j++) mid.set(287, 70 - j, j < 2 ? "ink3" : "ink4");
  for (let j = 0; j < 3; j++) mid.set(286 + j, 56, "ink4");
  const midL = sc.layer("mid", mid);
  const blink = glow(3, 3, "tomato2", [255, 110, 40]);
  sc.prop("antenna", blink, { layer: midL, x: 284, y: 45, anim: "blink", dur: 2.4 });
  // near: rooftop parapet + marquee sign
  const near = new Img();
  for (let y = 156; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      let c = y === 156 ? "ink2" : y < 159 ? "ink3" : y === 159 ? "ink5" : "night1";
      if (y > 159) {
        const row = Math.floor((y - 160) / 4);
        if ((y - 160) % 4 === 3 || mod(x + row * 5, 10) === 0) c = "ink4";
      }
      near.set(x, y, c);
    }
  // sign on legs, left
  const sx = 8, sy = 106, sw = 38, sh = 25;
  for (let j = sy + sh; j < 157; j++) {
    near.set(sx + 6, j, "ink3");
    near.set(sx + 7, j, "ink4");
    near.set(sx + sw - 8, j, "ink3");
    near.set(sx + sw - 7, j, "ink4");
    if ((j - sy) % 6 === 0) for (let i = sx + 7; i < sx + sw - 8; i++) near.set(i, j, "ink4");
  }
  for (let j = 0; j < sh; j++)
    for (let i = 0; i < sw; i++) {
      const edge = i === 0 || j === 0 || i === sw - 1 || j === sh - 1;
      const rim = i === 1 || j === 1 || i === sw - 2 || j === sh - 2;
      near.set(sx + i, sy + j, edge ? "ink5" : rim ? (i === 1 || j === 1 ? "mustard4" : "mustard5") : "tomato5");
    }
  const pts = [];
  for (let i = 3; i < sw - 2; i += 3) pts.push([sx + i, sy + 3], [sx + sw - 1 - i, sy + sh - 4]);
  for (const [x, y] of pts) near.set(x, y, "mustard5");
  text(near, "SCREEN", sx + Math.floor((sw - textW("SCREEN")) / 2), sy + 6, "mustard2", "ink5");
  text(near, "PARTY", sx + Math.floor((sw - textW("PARTY")) / 2), sy + 13, "coral2", "ink5");
  // AC unit + vent on the right
  const ac = spr(
    [
      "aaaaaaaaaaaaaaaa",
      "abbbbbbbbbbbbbbc",
      "abddddbbbbbbbbbc",
      "abdeedbbcbcbcbbc",
      "abdeedbbcbcbcbbc",
      "abddddbbcbcbcbbc",
      "abbbbbbbbbbbbbbc",
      "acccccccccccccca",
      ".f............f.",
    ],
    { a: "ink5", b: "ink3", c: "ink4", d: "ink4", e: "ink2", f: "ink5" },
  );
  blit(near, ac, 286, 147);
  for (let j = 140; j < 156; j++) {
    near.set(270, j, "ink2");
    near.set(271, j, "ink3");
    near.set(272, j, "ink4");
  }
  for (let i = 268; i < 275; i++) near.set(i, 139, "ink3"), near.set(i, 138, "ink4");
  // bleed: roof hatch on the left, a second vent pipe on the right
  for (let j = 0; j < 9; j++)
    for (let i = 0; i < 22; i++) near.set(-52 + i, 147 + j, j === 0 ? "ink2" : i === 0 ? "ink3" : i === 21 || j === 8 ? "ink5" : j === 1 ? "ink3" : "ink4");
  for (let j = 132; j < 156; j++) near.set(346, j, "ink2"), near.set(347, j, "ink3"), near.set(348, j, "ink4");
  for (let i = 344; i < 351; i++) near.set(i, 131, "ink3"), near.set(i, 130, "ink4");
  const nearL = sc.layer("near", near);
  const chase = bulbChase(pts.map(([x, y]) => [x - sx + 1, y - sy + 1]), sw + 2, sh + 2);
  sc.prop("sign-bulbs", chase, { layer: nearL, x: sx - 1, y: sy - 1, frames: 3, dur: 1.2 });
}
city("lobby");
// podium = the lobby rooftop + sweeping searchlights
{
  const sc = scene("podium");
  const L = SCENES.lobby, P = SCENES.podium;
  P.layers.push(...L.layers);
  P.props.push(...L.props);
  P.imgs.push(...L.imgs);
  // pivots sit on the side rooftops, beams lean outward so the centre stays dark
  const o = { len: 110, w0: 2, w1: 30, c: "sky1", a: 30, up: true };
  const Lt = sweep(o, -8, 10);
  sc.prop("searchlight-l", Lt.img, { layer: 3, x: 66 - Lt.px, y: 124 - Lt.py, frames: Lt.frames, dur: 11, delay: -3 });
  const Rt = sweep(o, 8, 10);
  sc.prop("searchlight-r", Rt.img, { layer: 3, x: 256 - Rt.px, y: 128 - Rt.py, frames: Rt.frames, dur: 13, delay: -9 });
}

// ================================================================ FACT FRENZY: neon studio
{
  const R = rng(21);
  const sc = scene("buzz_trivia");
  const bg = new Img();
  skyGrad(bg, [[0, "ink5"], [40, "night3"], [100, "night2"], [128, "grape5"]]);
  // back-wall panels: grid of dim squares, brighter toward the sides
  for (let y = Y0 + 4; y < 128; y += 8)
    for (let x = X0 + 2; x < X1; x += 8) {
      const side = Math.abs(x + 3 - 160) / 160;
      if (side < 0.45) continue;
      const c = side > 0.75 ? "grape5" : "night1";
      for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) bg.set(x + i, y + j, i === 0 || j === 0 ? (side > 0.75 ? "grape4" : "grape5") : c);
    }
  sc.layer("wall", bg);
  // far: neon rings arc (dim tubes)
  const far = new Img();
  // only the outer legs of the arcs: neon brackets framing the sides, so no
  // tube runs behind the centred question card (QA #13)
  const ring = (r, c, c2) => {
    for (let a = 0; a < 1800; a++) {
      const t = Math.PI * (a / 1800);
      const x = Math.round(160 + Math.cos(t) * r * 1.35);
      const y = Math.round(132 - Math.sin(t) * r);
      if (Math.abs(x - 160) < 88) continue;
      far.set(x, y, c);
      far.set(x, y + 1, c2);
    }
  };
  ring(98, "coral4", "coral5");
  ring(88, "teal5", "ink4");
  ring(78, "grape4", "ink4");
  // big neon question marks on the side walls
  const q = spr(
    ["..aaaa..", ".a....a.", "a......a", "......a.", ".....a..", "....a...", "...a....", "...a....", "........", "...a....", "...a...."],
    { a: "mustard3" },
  );
  const q2 = new Img(q.w * 2, q.h * 2);
  for (let y = 0; y < q.h * 2; y++) for (let x = 0; x < q.w * 2; x++) if (q.get(x >> 1, y >> 1)) q2.set(x, y, "mustard4");
  blit(far, q2, 34, 54);
  blit(far, q2, 270, 54);
  sc.layer("neon", far, { anim: "hum", dur: 6 });
  // mid: stage floor with perspective grid
  const mid = new Img();
  const hz = 134;
  for (let y = hz; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      let c = y === hz ? "teal3" : y === hz + 1 ? "teal5" : "night3";
      if (y > hz + 1) {
        const t = (y - hz) / (H - hz);
        const u = (x - 160) / (t * 6 + 0.25);
        if (Math.abs(mod(u + 10, 20) - 10) < 0.9) c = "ink4";
        const rows = [140, 147, 157, 171, 189, 213];
        if (rows.includes(y)) c = "ink4";
        // reflection of the rings near the horizon
        if (y < hz + 6 && Math.abs(x - 160) > 100 && bayer(x, y) < 0.5) c = "grape5";
      }
      mid.set(x, y, c);
    }
  // light towers
  for (const tx of [4, 296]) {
    for (let y = 40; y < hz + 6; y++)
      for (let i = 0; i < 20; i++) {
        let c = i === 0 || i === 19 ? "ink3" : (y - 40) % 12 === 0 ? "ink3" : "ink4";
        if ((i === 0 && (y - 40) % 12 < 12) || ((y - 40) % 12 === 0 && i < 10)) c = "ink2";
        if (i > 0 && i < 19 && (y - 40) % 12 !== 0 && Math.abs(i - (((y - 40) % 12) * 19) / 12) < 1) c = "ink3"; // truss
        mid.set(tx + i, y, c);
      }
  }
  const midL = sc.layer("stage", mid);
  // near: marquee header + pillars + audience
  const near = new Img();
  // lighting truss across the top bleed; the marquee header hangs off it
  for (let x = X0; x < X1; x++)
    for (let y = -9; y < -3; y++) {
      const k = mod(x - (y + 9) * 2, 12);
      near.set(x, y, y === -9 || y === -4 ? "ink3" : k < 2 ? "ink3" : "ink5");
    }
  for (let x = X0; x < X1; x++) {
    const sag = Math.round(10 + 4 * Math.sin((clamp(x, 0, W) / W) * Math.PI));
    for (let y = -3; y < sag; y++) near.set(x, y, y === sag - 1 ? "ink5" : y === sag - 2 ? "mustard5" : y === sag - 3 ? "mustard4" : "tomato5");
    if (mod(x, 8) < 4 && sag < 16) near.set(x, sag, "mustard5"), mod(x, 8) < 2 && near.set(x, sag + 1, "mustard5");
  }
  for (const px of [-62, 0, 306, 368])
    for (let y = -3; y < Y1; y++)
      for (let i = 0; i < 14; i++) near.set(px + i, y, i === 0 || i === 13 ? "ink5" : i === 1 ? "tomato4" : i === 12 ? "tomato5" : "tomato5");
  const bulbs = [];
  for (let x = 18; x < 304; x += 7) bulbs.push([x, Math.round(5 + 2 * Math.sin((x / W) * Math.PI))]);
  for (let y = 3; y < 176; y += 7) bulbs.push([6, y], [313, y], [-56, y], [375, y]);
  for (const [x, y] of bulbs) near.set(x, y, "mustard5");
  // audience heads along the bottom
  const crowd = new Mask();
  for (let x = X0 + 4; x < X1; x += 11 + Math.floor(R() * 4)) {
    const hy = 164 + Math.floor(R() * 5);
    disc(crowd, x, hy, 4 + R());
    for (let y = hy + 4; y < Y1; y++) for (let i = -7; i <= 7; i++) if (Math.abs(i) < 5 + (y - hy - 4)) crowd.set(x + i, y);
  }
  paint(near, crowd, { hi: "grape5", base: "ink5", lo: "ink5" });
  const nearL = sc.layer("near", near);
  sc.prop("bulbs", bulbChase(bulbs, CW, CH), { layer: nearL, x: X0, y: Y0, frames: 3, dur: 1.2 });
  // side spots hang off the light towers and sweep the wings, not the centre
  const o = { len: 150, w0: 3, w1: 48, c: "mustard1", a: 26 };
  const L = sweep(o, 12, 10);
  sc.prop("spot-l", L.img, { layer: midL, x: 16 - L.px, y: 38 - L.py, frames: L.frames, dur: 9 });
  const Rt = sweep(o, -12, 10);
  sc.prop("spot-r", Rt.img, { layer: midL, x: 304 - Rt.px, y: 38 - Rt.py, frames: Rt.frames, dur: 11, delay: -5 });
  // ON AIR sign
  const air = new Img(27, 11);
  for (let j = 0; j < 11; j++) for (let i = 0; i < 27; i++) air.set(i, j, i === 0 || j === 0 || i === 26 || j === 10 ? "ink5" : "tomato4");
  text(air, "ON AIR", 2, 3, "coral1", "tomato5");
  sc.prop("onair", air, { layer: nearL, x: 266, y: 30, anim: "pulse", dur: 4 });
}

// ================================================================ TTAL: foggy alley
{
  const R = rng(31);
  const sc = scene("ttal");
  const sky = new Img();
  skyGrad(sky, [[0, "night3"], [45, "ink4"], [95, "night1"], [130, "grape5"]]);
  const tw = new Img();
  stars(sky, R, { n: 50, yMax: 80, tw, twN: 4, keep: (x) => x > 80 && x < 240 });
  // moon peeks past the right wall, clear of the centre column and HUD strip
  moon(sky, 244, 36, 7);
  sc.layer("sky", sky);
  sc.layer("twinkle", tw, { anim: "twinkle", dur: 6 });
  // far: alley end silhouettes
  const far = new Img();
  for (let x = 70; x < 250; ) {
    const w = 10 + Math.floor(R() * 14);
    building(far, x, 84 + Math.floor(R() * 26), w, { base: "night1", hi: "ink3", lo: "night3", win: "night1", lit: ["mustard5", "grape4"] }, R, { litP: 0.12, gy: 4 });
    x += w;
  }
  sc.layer("far", far);
  const fogFar = fog(640, R, { y0: 110, y1: 150, c: "grape3", a: 38 });
  sc.layer("fog-far", fogFar, { drift: 200 });
  // mid: brick walls + cobbles
  const mid = new Img();
  const wall = (x0, x1, top, side) => {
    for (let y = top; y < 150; y++)
      for (let x = x0; x < x1; x++) {
        const row = Math.floor((y - top) / 3);
        const mortar = (y - top) % 3 === 2 || mod(x + (row % 2) * 4, 8) === 0;
        let c = mortar ? "ink5" : mod(x * 7 + row * 13, 11) < 3 ? "ink4" : "night1";
        if (side === "R" && x === x0) c = "ink3";
        if (y === top) c = "ink3";
        mid.set(x, y, c);
      }
    // fire escape on inner edge
  };
  wall(X0, 74, 22, "L");
  wall(250, X1, 10, "R");
  // windows
  const win = (x, y, lit) => {
    for (let j = -1; j < 15; j++) for (let i = -1; i < 11; i++) mid.set(x + i, y + j, j === 14 ? "ink3" : "ink5");
    for (let j = 0; j < 13; j++)
      for (let i = 0; i < 10; i++) mid.set(x + i, y + j, lit ? (i === 4 || j === 6 ? "tomato5" : j < 3 ? "mustard3" : "mustard4") : i === 4 || j === 6 ? "ink5" : "night3");
  };
  win(14, 40, true);
  win(46, 40, false);
  win(14, 82, false);
  win(270, 30, false);
  win(296, 30, true);
  win(270, 74, true);
  win(296, 74, false);
  // bleed windows keep the walls' rhythm
  win(-18, 40, false);
  win(-50, 40, false);
  win(-18, 82, true);
  win(-50, 82, false);
  win(322, 30, false);
  win(348, 30, false);
  win(322, 74, false);
  win(348, 74, true);
  win(374, 30, true);
  win(374, 74, false);
  // fire escape on right wall
  for (const fy of [64, 106]) {
    for (let x = 252; x < 340; x++) mid.set(x, fy, "ink2"), mid.set(x, fy + 1, "ink4");
    for (let x = 252; x < 340; x += 3) for (let j = fy - 6; j < fy; j++) mid.set(x, j, "ink3");
    for (let x = 252; x < 340; x++) mid.set(x, fy - 6, "ink3");
  }
  for (let y = 66; y < 106; y++) mid.set(258 + Math.floor((y - 66) / 4), y, "ink3");
  // drainpipe
  for (let y = 22; y < 150; y++) mid.set(68, y, "ink3"), mid.set(69, y, "ink4");
  // cobbles
  for (let y = 150; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const rh = 3 + Math.floor(Math.min(y - 150, 50) / 10);
      const row = Math.floor((y - 150) / rh);
      const cw = 5 + row;
      const gap = (y - 150) % rh === rh - 1 || mod(x + row * 3, cw) === 0;
      let c = gap ? "ink5" : mod(x * 3 + row * 7, 5) < 2 ? "ink4" : "night1";
      if (!gap && (y - 150) % rh === 0 && mod(x + row * 3, cw) === 1) c = "ink3";
      mid.set(x, y, c);
    }
  // puddle reflecting the lamp
  for (let y = 162; y < 172; y++)
    for (let x = 60; x < 120; x++) {
      const d = Math.hypot((x - 90) / 30, (y - 167) / 5);
      if (d < 1) mid.set(x, y, d < 0.5 && mod(y, 2) === 0 ? "grape4" : "ink4");
    }
  for (let y = 163; y < 172; y += 2) for (let x = 82 + (y % 4); x < 98 - (y % 4); x++) mid.set(x, y, y < 166 ? "mustard4" : "mustard5");
  // lamp light pool
  for (let y = 120; y < Y1; y++)
    for (let x = X0; x < 150; x++) {
      const d = Math.hypot((x - 58) / 70, (y - 162) / 22);
      const n = Math.floor((1 - d) * 2.2 + bayer(x, y) * 0.9);
      if (n > 0 && d < 1) mid.shift(x, y, n, true);
    }
  sc.layer("walls", mid);
  // near: street lamp, crates, cat
  const near = new Img();
  const lx = 46;
  for (let y = 66; y < 176; y++) {
    near.set(lx, y, "ink2");
    near.set(lx + 1, y, "ink3");
    near.set(lx + 2, y, "ink4");
    near.set(lx - 1, y, "ink5");
    near.set(lx + 3, y, "ink5");
  }
  for (let y = 168; y < 176; y++) for (let i = -3; i < 6; i++) near.set(lx + i, y, i === -3 ? "ink2" : i === 5 ? "ink5" : "ink3");
  for (let i = -4; i < 7; i++) near.set(lx + i, 176, "ink5");
  // arm + lamp head
  for (let i = 0; i < 12; i++) near.set(lx + 3 + i, 66 - Math.round(Math.sin((i / 12) * Math.PI) * 3), "ink3");
  const head = spr(
    ["...aaaaa...", "..abbbbba..", ".abbbbbbba.", "accccccccca", ".adeeeeeda.", ".aeffffffa.", ".aeffffffa.", "..aeeeeea..", "...aaaaa..."],
    { a: "ink5", b: "ink3", c: "ink2", d: "mustard3", e: "mustard2", f: "mustard1" },
  );
  blit(near, head, lx + 10, 62);
  // crates + bin on the right
  const crate = (x, y, s) => {
    for (let j = 0; j < s; j++)
      for (let i = 0; i < s; i++) {
        const e = i === 0 || j === 0 || i === s - 1 || j === s - 1;
        const plank = j % 4 === 3 || Math.abs(i - j) < 1 || i === 1 || i === s - 2;
        near.set(x + i, y + j, e ? "ink5" : j === 1 || i === 1 ? "cream5" : plank ? "tomato5" : "mustard5");
      }
  };
  crate(268, 150, 16);
  crate(284, 150, 16);
  crate(276, 134, 16);
  for (let y = 144; y < 166; y++)
    for (let i = 0; i < 14; i++) near.set(300 + i, y, i === 0 ? "ink2" : i === 13 ? "ink5" : y % 5 === 0 ? "ink4" : "ink3");
  for (let i = -1; i < 15; i++) near.set(300 + i, 143, "ink2"), near.set(300 + i, 142, "ink3");
  const nearL = sc.layer("near", near);
  const lampGlow = glow(22, 16, "mustard2", [60, 36, 18]);
  sc.prop("lamp-glow", lampGlow, { layer: nearL, x: lx + 15 - 22, y: 67 - 12, anim: "flicker", dur: 5 });
  const cat = strip(
    [0, 1].map((k) =>
      spr(
        k === 0
          ? ["a.a......", "aaa......", "aba.....a", ".aaaaaa.a", ".aaaaaaaa", ".a.a..a.a"]
          : ["a.a......", "aaa....a.", "aba....a.", ".aaaaaaa.", ".aaaaaa..", ".a.a..a.."],
        { a: "ink5", b: "mustard2" },
      ),
    ),
  );
  sc.prop("cat", cat, { layer: nearL, x: 278, y: 128, frames: 2, dur: 3 });
  const fogNear = fog(640, R, { y0: 140, y1: 200, c: "ink1", a: 46, n: 22 });
  sc.layer("fog-near", fogNear, { drift: 120 });
}

// ================================================================ WYR: crossroads at split dusk
{
  const R = rng(41);
  const sc = scene("wyr");
  // dusk one ramp step quieter than before (QA #14): coral-5/coral-4 glow, tomato only at the horizon
  const warm = [[0, "night3"], [34, "ink4"], [70, "grape5"], [98, "coral5"], [118, "coral4"], [130, "tomato4"]];
  const cool = [[0, "night3"], [36, "ink4"], [74, "night1"], [104, "grape5"], [130, "grape4"]];
  const sky = new Img();
  // left/right split on a 3-art-px dithered seam behind the VS column
  const seamX = (y) => 159 + Math.round((y - 90) * 0.12);
  const seam = (x, y) => clamp((x - seamX(y) + 1.5) / 3, 0, 1) > bayer(x, y);
  skyGrad(sky, null, (x, y) => (seam(x, y) ? cool : warm));
  // centre column stays low contrast: darken the dusk glow one step within ~44 art px of the seam
  for (let y = 56; y < 136; y++)
    for (let x = X0; x < X1; x++) {
      const d = Math.abs(x - seamX(y));
      if (d < 3 || (d < 44 && bayer(x, y) < (44 - d) / 30)) sky.shift(x, y, -1);
    }
  const tw = new Img();
  stars(sky, R, { n: 90, yMax: 110, tw, twN: 6, keep: (x) => x > 170 + R() * 60 });
  // setting sun on the left horizon
  const sun = new Mask();
  disc(sun, 50, 128, 13);
  paint(sky, sun, { hi: "mustard2", base: "mustard3", lo: "mustard4", fn: (x, y, c) => (y > 120 && mod(y, 3) === 0 ? "coral4" : c) });
  moon(sky, 278, 38, 6);
  sc.layer("sky", sky);
  sc.layer("twinkle", tw, { anim: "twinkle", dur: 5 });
  const clouds = new Img(640, CH, true, 0, BY);
  for (let i = 0; i < 5; i++) cloud(clouds, i * 128 + R() * 50, 56 + R() * 30, 34 + R() * 26, { hi: "grape4", base: "grape5", lo: "ink4" }, R, 230);
  sc.layer("clouds", clouds, { drift: 300 });
  // far hills, warm on the left, cool on the right
  const far = new Img();
  const side = (x, y) => clamp((x - 158.5) / 3, 0, 1) > bayer(x, y);
  for (let x = X0; x < X1; x++) {
    const top = Math.round(124 + Math.sin(x * 0.03 + 1) * 5 + Math.sin(x * 0.083) * 3);
    for (let y = top; y < Y1; y++) far.set(x, y, side(x, y) ? (y === top ? "grape4" : "grape5") : y === top ? "coral4" : "coral5");
  }
  sc.layer("hills", far);
  // mid: fields + forking road
  const mid = new Img();
  for (let y = 136; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const t = Math.min(1, (y - 136) / (H - 136));
      const cool = side(x, y);
      let c = cool ? (mod(x + y * 3, 9) === 0 ? "ink3" : "teal5") : mod(x + y * 3, 9) === 0 ? "mustard5" : "leaf5";
      if (y === 136) c = cool ? "teal4" : "leaf4";
      // trunk road from bottom centre forks at y~152 into two roads to the horizon
      const trunk = y > 152 ? Math.abs(x - 160) < 10 + (y - 152) * 0.9 : false;
      const fy = clamp((y - 136) / 16, 0, 1);
      const lx = 160 - (1 - fy) * 110 - 6, rx = 160 + (1 - fy) * 110 + 6;
      const half = 2 + fy * 6;
      const road = trunk || (y <= 158 && (Math.abs(x - lx) < half || Math.abs(x - rx) < half));
      if (road) {
        c = cool ? "grape4" : "cream4";
        if ((y > 158 && Math.abs(Math.abs(x - 160) - (10 + (y - 152) * 0.9)) < 1) || bayer(x, y) < 0.2 * t) c = cool ? "grape5" : "cream5";
      }
      mid.set(x, y, c);
    }
  sc.layer("fields", mid);
  // near: signpost (left), bare tree (right), grass
  const near = new Img();
  const post = (x, y0, y1) => {
    for (let y = y0; y < y1; y++) near.set(x, y, "mustard4"), near.set(x + 1, y, "mustard5"), near.set(x + 2, y, "tomato5"), near.set(x - 1, y, "ink5"), near.set(x + 3, y, "ink5");
  };
  post(30, 112, 178);
  const arrow = (x, y, w, dir, body, hi, lo, label) => {
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < w; i++) {
        const tip = dir < 0 ? i : w - 1 - i;
        if (tip < 4 && Math.abs(j - 4) > tip) continue;
        const edge = j === 0 || j === 8 || (tip < 4 && Math.abs(j - 4) === tip) || (dir < 0 ? i === w - 1 : i === 0);
        near.set(x + i, y + j, edge ? "ink5" : j === 1 ? hi : j === 7 ? lo : body);
      }
    text(near, label, x + (dir < 0 ? 6 : 3), y + 2, "cream1", lo);
  };
  arrow(12, 116, 22, -1, "tomato3", "tomato2", "tomato4", "THIS");
  arrow(30, 128, 22, 1, "sky4", "sky3", "sky5", "THAT");
  // bare tree on the right edge
  const tree = new Mask();
  const branch = (x, y, ang, len, w) => {
    for (let i = 0; i < len; i++) {
      const bx = x + Math.cos(ang) * i, by = y - Math.sin(ang) * i;
      for (let k = 0; k < w; k++) tree.set(bx + k, by);
    }
    if (len > 6) {
      const ex = x + Math.cos(ang) * len, ey = y - Math.sin(ang) * len;
      branch(ex, ey, ang + 0.5, len * 0.62, Math.max(1, w - 1));
      branch(ex, ey, ang - 0.45, len * 0.7, Math.max(1, w - 1));
    }
  };
  branch(300, 180, 1.75, 42, 5);
  for (let y = 180; y < Y1; y++) for (let k = 0; k < 6; k++) tree.set(300 + k + Math.round((y - 180) * 0.06), y);
  // bleed: smaller bare trees further out on both sides
  branch(-46, 176, 1.45, 30, 4);
  for (let y = 176; y < Y1; y++) for (let k = 0; k < 5; k++) tree.set(-46 + k, y);
  branch(362, 172, 1.65, 34, 4);
  for (let y = 172; y < Y1; y++) for (let k = 0; k < 5; k++) tree.set(362 + k, y);
  paint(near, tree, { hi: "grape4", base: "ink5", lo: "ink5" });
  // grass tufts along the bottom
  for (let x = X0; x < X1; x++) {
    const gh = Math.abs(x - 160) < 50 ? 0 : 3 + Math.floor(Math.abs(Math.sin(x * 1.7)) * 6);
    for (let j = 0; j < gh; j++) if (mod(x, 2) === 0 || j < gh - 2) near.set(x, H - 1 - j, x < 160 ? (j === gh - 1 ? "leaf4" : "leaf5") : j === gh - 1 ? "teal4" : "teal5");
  }
  const nearL = sc.layer("near", near);
  fireflies(sc, nearL, R, [[230, 140], [262, 120], [280, 150], [250, 160], [205, 152]]);
  const bird = strip([spr(["a...a", ".a.a.", "..a.."], { a: "ink5" }), spr([".....", "aa.aa", "..a.."], { a: "ink5" })]);
  sc.prop("bird", bird, { layer: 1, x: X1 + 4, y: 60, frames: 2, dur: 0.8, anim: "swim", dx: -520, swimDur: 96 });
  sc.propAgain(sc.last, bird, { layer: 1, x: X1 + 18, y: 66, frames: 2, dur: 0.8, anim: "swim", dx: -520, swimDur: 96, delay: -0.4 });
}

// ================================================================ MLT: forest campfire
{
  const R = rng(51);
  const sc = scene("mlt");
  const sky = new Img();
  skyGrad(sky, [[0, "night3"], [50, "ink4"], [95, "night1"], [124, "teal5"]]);
  const tw = new Img();
  stars(sky, R, { n: 130, yMax: 110, tw, twN: 10 });
  moon(sky, 272, 36, 8);
  sc.layer("sky", sky);
  sc.layer("twinkle", tw, { anim: "twinkle", dur: 5 });
  const far = new Img();
  for (let x = X0 - 4; x < X1 + 4; x += 5 + Math.floor(R() * 8))
    pine(far, x, 134 - Math.floor(R() * 4), 14 + Math.floor(R() * 24), { hi: "teal5", base: "night1", lo: "ink4", trunk: "ink4", fat: 0.22 + R() * 0.14 });
  far.rect(X0, 133, CW, Y1 - 133, "night1");
  sc.layer("far", far);
  const mid = new Img();
  const trees = [];
  for (let x = X0 - 6; x < X1 + 6; x += 12 + Math.floor(R() * 20)) {
    const edge = Math.min(1, Math.abs(x - 160) / 160);
    trees.push([x, Math.round(26 + edge * edge * 76 + R() * 22), edge, R()]);
  }
  trees.sort((a, b) => a[1] - b[1]);
  // centre trees stay in the dark palette (low contrast behind content); lit teal only in the wings
  trees.forEach(([x, h, edge, r]) =>
    pine(mid, x, 150 + Math.floor(R() * 5), h, {
      ...(edge < 0.45 || r < 0.35 ? { hi: "teal5", base: "ink4", lo: "ink5" } : r < 0.7 ? { hi: "teal4", base: "teal5", lo: "ink4" } : { hi: "teal5", base: "night1", lo: "ink5" }),
      trunk: "ink5",
      fat: 0.24 + R() * 0.12,
    }),
  );
  // ground + fire glow
  for (let y = 150; y < Y1; y++)
    for (let x = X0; x < X1; x++) mid.set(x, y, y === 150 ? "leaf5" : mod(x * 5 + y * 3, 17) === 0 ? "leaf5" : mod(x + y, 23) === 0 ? "night1" : "ink4");
  // campfire sits in the lower-left third, clear of the caption bar (QA #13)
  const fx = 50;
  for (let y = 100; y < Y1; y++)
    for (let x = X0; x < 140; x++) {
      const d = Math.hypot((x - fx) / 72, (y - 166) / 30);
      const n = Math.floor((1 - d) * 2.4 + bayer(x, y) * 0.9);
      if (n > 0 && d < 1) mid.shift(x, y, n, true);
    }
  const midL = sc.layer("trees", mid);
  const near = new Img();
  // big trunks framing the sides
  const trunk = (x0, w) => {
    for (let y = Y0; y < Y1; y++)
      for (let i = 0; i < w; i++) {
        const x = x0 + i;
        let c = i === 0 || i === w - 1 ? "ink5" : i < 3 ? "grape5" : i < w / 2 ? "night1" : "ink4";
        if (i > 2 && i < w - 2 && mod(i * 5 + Math.floor((y + i * 11) / 19), 7) === 0) c = "ink5"; // bark grooves
        near.set(x, y, c);
      }
  };
  trunk(-62, 16);
  trunk(-3, 20);
  trunk(300, 24);
  trunk(366, 18);
  // ferns/bushes bottom corners
  const bush = new Mask();
  for (const [x, y, r] of [[2, 162, 9], [300, 170, 13], [282, 177, 9], [318, 158, 9], [262, 178, 7], [-30, 170, 12], [-70, 176, 10], [-14, 190, 11], [344, 166, 11], [384, 172, 12], [330, 192, 10], [40, 196, 9], [120, 200, 8], [210, 198, 9]]) disc(bush, x, y, r);
  paint(near, bush, { hi: "leaf4", base: "leaf5", lo: "ink4", fn: (x, y, c) => (c === "leaf5" && mod(x * 3 + y, 7) === 0 ? "teal5" : c) });
  // logs + fire ring
  const log = (x, y, w) => {
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < w; i++) near.set(x + i, y + j, i === 0 || j === 0 || i === w - 1 || j === 4 ? "ink5" : j === 1 ? "mustard4" : j === 3 ? "tomato5" : "mustard5");
    for (let j = 1; j < 4; j++) near.set(x + 1, y + j, j === 2 ? "cream4" : "cream5");
  };
  log(fx - 32, 168, 20);
  log(fx + 16, 169, 14);
  for (let i = 0; i < 7; i++) {
    const sx = fx - 14 + i * 4;
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) near.set(sx + k, 172 + j, j === 0 && k < 2 ? "cream4" : "ink2");
  }
  // crossed logs in the fire
  for (let i = 0; i < 16; i++) {
    near.set(fx - 8 + i, 171 - Math.floor(i / 4), "tomato5");
    near.set(fx + 8 - i, 171 - Math.floor(i / 4), "mustard5");
  }
  const nearL = sc.layer("near", near);
  const fireGlow = glow(30, 18, "mustard2", [46, 28, 14]);
  sc.prop("fire-glow", fireGlow, { layer: nearL, x: fx - 30, y: 148, anim: "flicker", dur: 3 });
  const flame = strip(
    [
      ["....a.....", "....a.....", "...aba....", "...abba...", "..abbba.a.", "..abcbba..", ".abccbba..", ".abcdcba..", "abccdccba.", "abcdddcba.", ".abcdcba..", "..aaaaa..."],
      [".....a....", "....aa....", "....aba...", "...abba...", ".a.abbba..", "..abcbbba.", "..abccbba.", ".abccdcba.", ".abcddcbba", ".abcdddcba", "..abcdcba.", "...aaaaa.."],
      ["..........", "...a......", "...aa..a..", "..abba....", "..abbba...", ".abbcbba..", ".abccbba..", "abcccdcba.", "abccddcba.", "abcdddcba.", ".abcdcba..", "..aaaaa..."],
      ["......a...", ".....a....", "....aba...", "....abba..", "...abbba..", "..abbcba..", "..abcccba.", ".abccdcba.", ".abcddccba", ".abcdddcba", "..abcdcba.", "...aaaaa.."],
    ].map((rows) => spr(rows, { a: "tomato3", b: "mustard3", c: "mustard2", d: "mustard1" })),
  );
  sc.prop("flame", flame, { layer: nearL, x: fx - 5, y: 158, frames: 4, dur: 0.6 });
  fireflies(sc, midL, R, [[40, 120], [70, 100], [96, 136], [240, 110], [266, 132], [286, 98], [222, 142], [58, 146]]);
}

// ================================================================ HOL: mountain peaks
{
  const R = rng(61);
  const sc = scene("hol");
  const sky = new Img();
  skyGrad(sky, [[0, "night3"], [40, "ink4"], [80, "grape5"], [120, "grape4"]]);
  const tw = new Img();
  stars(sky, R, { n: 120, yMax: 90, tw, twN: 8 });
  moon(sky, 18, 34, 6);
  sc.layer("sky", sky);
  sc.layer("twinkle", tw, { anim: "twinkle", dur: 5 });
  const hiClouds = new Img(640, CH, true, 0, BY);
  for (let i = 0; i < 6; i++) cloud(hiClouds, i * 106 + R() * 40, 48 + R() * 20, 22 + R() * 26, { hi: "grape3", base: "grape4", lo: "grape5" }, R);
  sc.layer("clouds-high", hiClouds, { drift: 320 });
  const far = new Img();
  mountains(
    far,
    // snowy summits frame the sides; the centre ridge stays low and bare behind the title (QA #13)
    [{ x: -46, y: 64, snow: 14 }, { x: 40, y: 50, snow: 16 }, { x: 124, y: 98, snow: -6 }, { x: 196, y: 94, snow: -6, sl: 0.6 }, { x: 286, y: 46, snow: 16 }, { x: 372, y: 60, snow: 14 }],
    { lit: "grape4", shade: "grape5", ridge: "grape3", snowLit: "cream3", snowShade: "grape3", fade: "grape5" },
    6,
  );
  sc.layer("far", far);
  const loClouds = new Img(640, CH, true, 0, BY);
  for (let i = 0; i < 7; i++) cloud(loClouds, i * 92 + R() * 30, 112 + R() * 18, 30 + R() * 30, { hi: "grape3", base: "grape4", lo: "grape5" }, R, 210);
  sc.layer("clouds-low", loClouds, { drift: 180 });
  const mid = new Img();
  mountains(mid, [{ x: -62, y: 100 }, { x: 20, y: 92 }, { x: 96, y: 122 }, { x: 226, y: 118 }, { x: 302, y: 86 }, { x: 380, y: 98 }], { lit: "ink3", shade: "ink4", ridge: "ink2", fade: "night1" }, 9);
  for (let x = X0; x < X1; x += 4 + Math.floor(R() * 4)) {
    let ty = Y0;
    while (ty < H && !mid.get(x, ty)) ty++;
    if (ty < 150 && (x < 90 || x > 230)) pine(mid, x, ty + 6, 8 + Math.floor(R() * 6), { hi: "teal5", base: "ink4", lo: "ink5" });
  }
  sc.layer("mid", mid);
  // near: cliffs at both bottom corners
  const near = new Img();
  const cliff = new Mask();
  for (let x = X0; x < X1; x++) {
    // past the core edges the cliffs level off into a ledge instead of climbing on
    const l = 118 + Math.floor(Math.max(x, -20) * 0.55 + Math.sin(x * 0.4) * 1.5);
    const r = 128 + Math.floor((W - Math.min(x, W + 20)) * 0.5 + Math.sin(x * 0.5) * 1.5);
    const top = Math.min(l, r);
    for (let y = top; y < Y1; y++) cliff.set(x, y);
  }
  paint(near, cliff, {
    hi: "ink2",
    hi2: "ink3",
    base: "ink4",
    lo: "ink5",
    fn: (x, y, c) => (c === "ink4" && mod(x * 2 + y * 5, 19) === 0 ? "night1" : c === "ink4" && mod(x - y * 2, 23) === 0 ? "ink3" : c),
  });
  for (const [x, h] of [[-66, 26], [-40, 34], [-24, 20], [8, 30], [20, 22], [300, 32], [312, 24], [288, 18], [336, 28], [358, 36], [384, 24]]) {
    let ty = Y0;
    while (!near.get(x, ty)) ty++;
    pine(near, x, ty + 3, h, { hi: "teal5", base: "night3", lo: "ink5" });
  }
  const nearL = sc.layer("near", near);
  // flag on the left ledge (3-frame flutter)
  const flag = strip(
    [
      ["abbbbb.", "abccbbb", "abbbbb.", "a......", "a......", "a......", "a......", "a......"],
      ["abbbbbb", "abccbb.", "abbbbbb", "a......", "a......", "a......", "a......", "a......"],
      ["abbbb..", "abccbbb", "abbbbb.", "a......", "a......", "a......", "a......", "a......"],
    ].map((r) => spr(r, { a: "cream4", b: "tomato3", c: "tomato2" })),
  );
  let fy = 0;
  while (!near.get(44, fy)) fy++;
  sc.prop("flag", flag, { layer: nearL, x: 44, y: fy - 8, frames: 3, dur: 1.2 });
}

// ================================================================ NUM: retro computer lab / starfield
{
  const sc = scene("num");
  const sky = new Img();
  skyGrad(sky, [[0, "ink5"], [80, "night3"], [180, "night2"]]);
  // nebula wisps
  for (let y = Y0; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const n = Math.sin(x * 0.03 + y * 0.02) + Math.sin(x * 0.011 - y * 0.05 + 2) + Math.sin((x + y) * 0.07) * 0.4;
      if (n > 1.2 && bayer(x, y) < (n - 1.2) * 1.2) sky.set(x, y, x > 160 ? "grape5" : "teal5");
    }
  sc.layer("space", sky);
  const starL = (seed, n, big) => {
    const r = rng(seed);
    const img = new Img(640, CH, true, 0, BY);
    n = Math.round((n * CH) / H);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(r() * 640), y = Y0 + Math.floor(r() * CH), k = r();
      if (big && k < 0.2) STAR.plus(img, x, y);
      else img.set(x, y, k < 0.5 ? "ink2" : k < 0.85 ? "ink1" : "sky2");
    }
    return img;
  };
  sc.layer("stars-far", starL(7, 220, false), { drift: 240 });
  // ringed planet
  const pl = new Img();
  const pm = new Mask();
  // planet lowered and shrunk into the right third, below the HUD strip (QA #9)
  const [cx, cy] = [272, 66];
  disc(pm, cx, cy, 18);
  paint(pl, pm, {
    hi: "teal2",
    hi2: "teal3",
    base: "teal3",
    lo: "teal5",
    fn: (x, y, c) => {
      const d = Math.hypot(x - cx + 7, y - cy + 7);
      if (d > 22) return "teal5";
      if (d > 17) return c === "teal2" ? "teal3" : "teal4";
      return mod(y, 6) === 0 ? "teal4" : c;
    },
  });
  for (let a = 0; a < 720; a++) {
    const t = (a / 720) * Math.PI * 2;
    for (const rr of [27, 29, 31]) {
      const x = Math.round(cx + Math.cos(t) * rr), y = Math.round(cy + Math.sin(t) * rr * 0.28 - Math.cos(t) * 4);
      const behind = Math.sin(t) < 0 && pm.get(x, y) && x >= 0;
      if (!behind) pl.set(x, y, rr === 29 ? "rust3" : "rust5");
    }
  }
  sc.layer("planet", pl);
  sc.layer("stars-near", starL(8, 50, true), { drift: 90 });
  // near: window bezel + console desk + CRTs
  const near = new Img();
  const metal = (x, y, w, h) => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        let c = "steel5";
        if (j === 0 || i === 0) c = "steel4";
        else if (j === h - 1 || i === w - 1) c = "ink5";
        else if (j === h - 2 || i === w - 2) c = "ink3";
        near.set(x + i, y + j, c);
      }
  };
  // bleed: the lab wall the window is set into (riveted panels)
  for (let y = Y0; y < 142; y++)
    for (let x = X0; x < X1; x++) {
      if (x >= 0 && x < W && y >= 0) continue;
      const px = mod(x, 40), py = mod(y + 45, 30);
      let c = "steel5";
      if (px === 0 || py === 0) c = "ink4";
      else if (px === 1 || py === 1) c = "ink3";
      else if ((px === 4 || px === 36) && (py === 4 || py === 26)) c = "steel4";
      near.set(x, y, c);
    }
  metal(0, 0, W, 10);
  metal(0, 0, 12, 150);
  metal(308, 0, 12, 150);
  for (let y = 18; y < 150; y += 24) for (const x of [5, 313]) near.set(x, y, "steel3"), near.set(x + 1, y + 1, "ink5");
  for (let x = 24; x < 300; x += 24) near.set(x, 4, "steel3"), near.set(x + 1, 5, "ink5");
  // desk
  for (let y = 142; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      let c = y === 142 ? "steel4" : y < 146 ? "steel5" : y === 146 ? "ink5" : "ink3";
      if (y > 150 && mod(x, 40) === 0) c = "ink4";
      if (y > 150 && mod(x, 40) === 1) c = "ink2";
      near.set(x, y, c);
    }
  // a keyboard in front of each CRT (side thirds), none under the caption bar (QA #13)
  for (const x0 of [16, 258])
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 2; j++) {
      const kx = x0 + i * 6, ky = 152 + j * 5;
      near.rect(kx, ky, 5, 4, "cream4");
      near.rect(kx, ky, 5, 1, "cream3");
      near.rect(kx, ky + 3, 5, 1, "cream5");
    }
  // CRT monitors (beige)
  const crt = (x, y) => {
    for (let j = 0; j < 36; j++)
      for (let i = 0; i < 50; i++) {
        let c = "cream4";
        if (i === 0 || j === 0 || i === 49 || j === 35) c = "ink5";
        else if (i === 1 || j === 1) c = "cream3";
        else if (i === 48 || j === 34) c = "cream5";
        near.set(x + i, y + j, c);
      }
    for (let j = 4; j < 30; j++) for (let i = 5; i < 45; i++) near.set(x + i, y + j, j === 4 || i === 5 ? "ink5" : "night3");
    near.rect(x + 18, y + 36, 14, 4, "cream5");
    near.rect(x + 12, y + 40, 26, 2, "ink5");
    near.set(x + 42, y + 32, "leaf2");
  };
  crt(14, 104);
  crt(256, 104);
  // bleed: an extra (switched-off) terminal past each side
  crt(-66, 104);
  crt(336, 104);
  const nearL = sc.layer("console", near);
  const screenF = [0, 1, 2, 3].map((k) => {
    const f = new Img(38, 24);
    const r = rng(100 + k);
    for (let row = 0; row < 5; row++) {
      const len = 6 + Math.floor(r() * 26);
      for (let i = 0; i < len; i++) if (r() > 0.18) f.set(1 + i, 2 + row * 4, row === 4 ? "leaf2" : "leaf3"), f.set(1 + i, 3 + row * 4, row === 4 ? "leaf3" : "leaf4");
    }
    if (k % 2 === 0) f.rect(1, 21, 3, 2, "leaf1");
    for (let y = 0; y < 24; y += 2) for (let x = 0; x < 38; x++) if (!f.get(x, y)) f.set(x, y, "leaf5", 90);
    return f;
  });
  sc.prop("crt", strip(screenF), { layer: nearL, x: 20, y: 109, frames: 4, dur: 3.2 });
  sc.propAgain(sc.last, strip(screenF), { layer: nearL, x: 262, y: 109, frames: 4, dur: 3.2, delay: -1.6 });
  const leds = strip(
    [0, 1].map((k) => {
      const f = new Img(60, 2);
      ["tomato2", "leaf2", "mustard2", "sky2"].forEach((c, i) => {
        for (let n = 0; n < 3; n++) {
          const on = (i + n + k) % 2 === 0;
          f.rect(i * 16 + n * 4, 0, 2, 2, on ? c : shift(c, -3));
        }
      });
      return f;
    }),
  );
  sc.prop("leds", leds, { layer: nearL, x: 10, y: 166, frames: 2, dur: 1.4 });
  sc.propAgain(sc.last, leds, { layer: nearL, x: 252, y: 166, frames: 2, dur: 1.4, delay: -0.7 });
}

// ================================================================ GTP: night market
{
  const R = rng(81);
  const sc = scene("gtp");
  const sky = new Img();
  skyGrad(sky, [[0, "night3"], [45, "ink4"], [86, "grape5"], [112, "coral5"]]);
  const tw = new Img();
  stars(sky, R, { n: 100, yMax: 90, tw, twN: 6 });
  moon(sky, 40, 68, 7);
  sc.layer("sky", sky);
  sc.layer("twinkle", tw, { anim: "twinkle", dur: 5 });
  // far rooftops with upturned eaves
  const far = new Img();
  for (let x = X0 - 4; x < X1; ) {
    const w = 18 + Math.floor(R() * 16), top = 92 + Math.floor(R() * 22);
    building(far, x + 2, top + 4, w - 4, { base: "night1", hi: "ink3", lo: "night3", win: "night1", lit: ["mustard4", "coral4"] }, R, { litP: 0.2, gy: 4, gx: 3 });
    for (let i = 0; i < w; i++) {
      const lift = i < 2 || i > w - 3 ? 1 : 0;
      far.set(x + i, top + 3 - lift, "ink3");
      far.set(x + i, top + 2 - lift - (i > 2 && i < w - 3 ? 1 : 0), "night1");
    }
    x += w + 2;
  }
  sc.layer("far", far);
  // mid: stalls
  const mid = new Img();
  const stripes = [["tomato3", "cream3"], ["teal3", "cream3"], ["mustard3", "tomato4"], ["grape3", "cream3"], ["coral3", "cream2"]];
  const goods = ["tomato2", "leaf3", "mustard2", "coral2", "sky3", "cream2"];
  let si = 28; // two bleed stalls first; 30 % 5 and 31 % 6 keep the core stalls' colours
  for (let x = -10 - 56 * 2; x < X1; x += 56) {
    const centre = Math.abs(x + 26 - 160) < 90;
    const dim = centre ? 2 : 0;
    // centre stalls (behind the player row) get tone-on-tone stripes: low contrast (QA #12)
    const [a, b0] = stripes[si++ % stripes.length];
    const b = centre ? shift(a, -1) : b0;
    const top = 112;
    // posts
    for (let y = top; y < 166; y++) for (const px of [x + 3, x + 48]) mid.set(px, y, "mustard5"), mid.set(px + 1, y, "ink5");
    // counter
    for (let y = 146; y < 166; y++)
      for (let i = 2; i < 52; i++) mid.set(x + i, y, y === 146 ? shift("cream4", dim ? -1 : 0) : y === 147 ? "cream5" : mod(i, 10) === 0 ? "ink5" : shift("tomato5", 0));
    // goods piles
    for (let g = 0; g < 4; g++) {
      const c = goods[(si + g) % goods.length];
      for (let k = 0; k < 6; k++) {
        const gx = x + 6 + g * 11 + (k % 3) * 3, gy = 142 - Math.floor(k / 3) * 2;
        mid.set(gx, gy, shift(c, -dim));
        mid.set(gx + 1, gy, shift(c, -dim - 1));
        mid.set(gx, gy + 1, shift(c, -dim - 1));
        mid.set(gx + 1, gy + 1, shift(c, -dim - 2));
      }
    }
    // awning (stripes + scalloped hem)
    for (let y = top - 12; y < top + 3; y++)
      for (let i = 0; i < 54; i++) {
        const slope = Math.floor((y - (top - 12)) / 2);
        if (i < 6 - slope && y < top - 6) continue;
        let c = mod(Math.floor(i / 5), 2) ? b : a;
        if (y >= top) {
          if (mod(i, 5) === 0 || mod(i, 5) === 4 ? y > top : y > top + 1) continue;
        }
        if (y === top - 12) c = shift(c, -1);
        mid.set(x + i, y, shift(c, -dim));
      }
    for (let i = 0; i < 54; i++) if (mid.get(x + i, top + 2) || mid.get(x + i, top + 1)) mid.set(x + i, top + 3, "ink5");
    // price tag
    const tx = x + 20;
    mid.rect(tx, 128, 11, 9, shift("cream3", -dim));
    mid.rect(tx, 136, 11, 1, "ink5");
    text(mid, "$", tx + 4, 130, "tomato4");
  }
  for (let y = 166; y < Y1; y++) for (let x = X0; x < X1; x++) mid.set(x, y, y === 166 ? "ink3" : mod(x + (y % 4 < 2 ? 0 : 3), 6) === 0 || y % 4 === 3 ? "ink5" : "ink4");
  // warm light spill from stalls
  for (let y = 100; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const d = Math.abs(y - 150) / 40;
      if (d < 1 && (x < 80 || x > 240) && bayer(x, y) < (1 - d) * 0.6) mid.shift(x, y, 1, true);
    }
  sc.layer("stalls", mid);
  // near: lantern strings + poles
  const near = new Img();
  const lanternXs = [];
  const string = (x0, y0, x1, y1, sag) => {
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / (x1 - x0);
      const y = Math.round(y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag);
      near.set(x, y, "ink3");
    }
  };
  // two swags from the side poles: lanterns frame the wings, none in the HUD strip or over the centre
  const swag = (x0, x1, y0, sag) => {
    string(x0, y0, x1, y0, sag);
    for (let x = x0 + 10; x < x1 - 4; x += 18) lanternXs.push([x, Math.round(y0 + Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * sag)]);
  };
  swag(4, 104, 26, 16);
  swag(216, 316, 26, 16);
  // bleed: the strings carry on to the next poles out
  swag(-72, 0, 22, 12);
  swag(320, 392, 22, 12);
  for (const px of [-78, 0, 314, 392])
    for (let y = Y0; y < Y1; y++) for (let i = 0; i < 6; i++) near.set(px + i, y, i === 0 ? "ink5" : i === 1 ? "mustard4" : i < 4 ? "mustard5" : i === 4 ? "tomato5" : "ink5");
  // barrels + crate bottom corners
  const barrel = (x, y) => {
    for (let j = 0; j < 18; j++)
      for (let i = 0; i < 14; i++) {
        const bulge = j < 2 || j > 15 ? 1 : 0;
        if (i < bulge || i > 13 - bulge) continue;
        let c = i <= bulge ? "ink5" : i >= 13 - bulge ? "ink5" : i < 4 ? "mustard4" : i < 9 ? "mustard5" : "tomato5";
        if (j === 4 || j === 13) c = "ink3";
        if (j === 0 || j === 17) c = "ink5";
        near.set(x + i, y + j, c);
      }
  };
  barrel(8, 162);
  barrel(22, 164);
  barrel(296, 162);
  barrel(-40, 164);
  barrel(-26, 180);
  barrel(340, 166);
  barrel(360, 182);
  const nearL = sc.layer("near", near);
  const lantern = (c1, c2, c3) =>
    strip(
      [0, 1, 0, -1].map((o) => {
        const f = new Img(11, 14);
        f.set(5, 0, "ink3");
        f.set(5, 1, "ink3");
        const L = spr([".aaa.", "bcccb", "cdeec", "cdeec", "cddec", "bcccb", ".aaa.", "..a.."], { a: "mustard4", b: c3, c: c2, d: c1, e: "mustard1" });
        blit(f, L, 3 + o, 2);
        return f;
      }),
    );
  const lanterns = [lantern("tomato2", "tomato3", "tomato4"), lantern("mustard2", "mustard3", "mustard4"), lantern("rust2", "rust3", "rust4")];
  const lsrc = lanterns.map((l, i) => save("gtp", "lantern" + i, l));
  const lglow = glow(8, 8, "mustard2", [50, 30, 14]);
  const gsrc = save("gtp", "lantern-glow", lglow);
  lanternXs.forEach(([x, y], i) => {
    sc.propAgain(gsrc, lglow, { layer: nearL, x: x - 8, y: y + 1, anim: "flicker", dur: 4 + (i % 3), delay: -i });
    sc.propAgain(lsrc[i % 3], lanterns[i % 3], { layer: nearL, x: x - 5, y, frames: 4, dur: 2.8 + (i % 3) * 0.3, delay: -i * 0.7 });
  });
}

// ================================================================ TANK: underwater reef
{
  const R = rng(91);
  const sc = scene("tank");
  const water = new Img();
  // 4x4 ordered dither over more stops: 16 levels per seam instead of 4 hard bands
  skyGrad(water, [[Y0, "sky3"], [-14, "sky4"], [26, "sky5"], [58, "teal5"], [96, "grape5"], [132, "ink4"], [176, "night3"]], null, true, bayer4);
  // caustic speckles near the surface
  for (let i = 0; i < 300; i++) {
    const x = X0 + Math.floor(R() * CW), y = Y0 + Math.floor(Math.pow(R(), 2) * 95);
    water.set(x, y, y < -25 ? "sky2" : y < 20 ? "sky3" : "sky4");
  }
  sc.layer("water", water);
  // god rays pre-slanted on the grid (no CSS rotate), kept to the side thirds
  const ro = { len: 196, w0: 8, w1: 34, c: "sky1", a: 22, th: 14 };
  const rb = coneBox(ro, [14]);
  const rays = cone(new Img(rb.w, rb.h), rb.px, rb.py, ro);
  // rays start at the canvas surface (top of the bleed), so they still cross the core where they did
  const raySrc = save("tank", "ray", rays);
  for (const [x, dur, delay] of [[-42, 10, -2], [6, 9, 0], [46, 11, -4], [224, 13, -8], [330, 12, -6]])
    sc.propAgain(raySrc, rays, { layer: 0, x: x - rb.px, y: Y0 - rb.py, anim: "ray", dur, delay });
  // far reef ridge
  const far = new Img();
  for (let x = X0; x < X1; x++) {
    const top = Math.round(128 + Math.sin(x * 0.05) * 6 + Math.sin(x * 0.17 + 1) * 3 - (Math.abs(x - 160) > 100 ? 14 : 0));
    for (let y = top; y < Y1; y++) far.set(x, y, y === top ? "teal5" : y < top + 3 && bayer(x, y) < 0.5 ? "teal5" : "ink4");
  }
  sc.layer("far", far);
  // mid: coral clusters + sand
  const mid = new Img();
  for (let y = 150; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const top = 150 + Math.round(Math.sin(x * 0.04) * 3);
      if (y < top) continue;
      mid.set(x, y, y === top ? "cream5" : mod(x * 7 + y * 13, 29) === 0 ? "cream5" : y < top + 3 ? "night1" : "ink4");
    }
  const brain = (cx, cy, r, C) => {
    const m = new Mask();
    disc(m, cx, cy, r);
    for (let y = cy + 1; y < cy + r + 2; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) m.set(x, y, 0);
    paint(mid, m, { ...C, fn: (x, y, c) => (c === C.base && mod(x + Math.round(Math.sin(y) * 2), 4) === 0 ? C.lo : c) });
  };
  const branchy = (x, y, h, c, c2) => {
    const go = (bx, by, len, dir) => {
      for (let i = 0; i < len; i++) {
        mid.set(bx + Math.round(dir * i * 0.4), by - i, i === len - 1 ? c2 : c);
        mid.set(bx + Math.round(dir * i * 0.4) + 1, by - i, shift(c, 1));
      }
      if (len > 5) {
        go(bx + Math.round(dir * len * 0.4), by - len, Math.floor(len * 0.6), -dir);
        go(bx + Math.round(dir * len * 0.2), by - Math.floor(len / 2), Math.floor(len * 0.5), dir);
      }
    };
    go(x, y, h, 0.5);
    go(x, y, Math.floor(h * 0.8), -1);
  };
  const fan = (cx, cy, r, c) => {
    for (let y = cy - r; y <= cy; y++)
      for (let x = cx - r; x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r && (mod(x - cx, 3) === 0 || mod(Math.round(d), 3) === 0)) mid.set(x, y, d > r - 1 ? shift(c, -1) : c);
      }
    for (let y = cy; y < cy + 6; y++) mid.set(cx, y, shift(c, 1));
  };
  brain(30, 152, 13, { hi: "coral2", base: "coral3", lo: "coral4" });
  brain(282, 154, 15, { hi: "grape2", base: "grape3", lo: "grape4" });
  brain(68, 158, 8, { hi: "mustard2", base: "mustard3", lo: "mustard4" });
  branchy(92, 160, 22, "tomato3", "tomato1");
  branchy(248, 158, 26, "coral3", "coral1");
  fan(12, 140, 16, "grape3");
  fan(306, 136, 14, "tomato4");
  fan(226, 150, 9, "teal3");
  // bleed reef
  brain(-34, 156, 12, { hi: "teal2", base: "teal3", lo: "teal4" });
  brain(352, 156, 12, { hi: "coral2", base: "coral3", lo: "coral4" });
  branchy(-62, 158, 24, "grape3", "grape1");
  branchy(384, 160, 22, "mustard3", "mustard1");
  fan(-14, 146, 12, "coral3");
  fan(-74, 140, 13, "tomato4");
  fan(334, 140, 13, "grape3");
  // rocks
  const rocks = new Mask();
  for (const [x, y, r] of [[48, 170, 10], [6, 168, 12], [300, 172, 12], [270, 176, 9], [130, 178, 6], [196, 178, 7], [-50, 172, 11], [-20, 184, 9], [366, 174, 12], [388, 186, 9], [24, 200, 10], [96, 210, 8], [232, 206, 9], [300, 214, 11], [-60, 214, 10]]) disc(rocks, x, y, r);
  paint(mid, rocks, { hi: "teal5", base: "ink3", lo: "ink4" });
  sc.layer("reef", mid);
  // near: kelp
  const near = new Img();
  const kelp = (x, top, seed) => {
    for (let y = top; y < Y1; y++) {
      const sx = x + Math.round(Math.sin(y * 0.09 + seed) * 2);
      near.set(sx, y, "leaf5");
      near.set(sx + 1, y, "leaf4");
      if (mod(y + seed * 5, 9) === 0) for (let i = 1; i < 6; i++) near.set(sx + (seed % 2 ? i + 1 : -i), y - Math.floor(i / 2), i === 5 ? "leaf3" : "leaf4");
      if (mod(y + seed * 5, 9) === 4) for (let i = 1; i < 5; i++) near.set(sx + (seed % 2 ? -i : i + 1), y - Math.floor(i / 2), "leaf5");
    }
  };
  kelp(4, 40, 1);
  kelp(14, 70, 2);
  kelp(24, 110, 3);
  kelp(312, 30, 4);
  kelp(300, 80, 5);
  kelp(290, 120, 6);
  kelp(-24, 60, 7);
  kelp(-48, 20, 8);
  kelp(-70, 90, 9);
  kelp(334, 50, 10);
  kelp(358, 10, 11);
  kelp(384, 84, 12);
  const nearL = sc.layer("kelp", near, { anim: "kelp", dur: 6 });
  const shimmer = strip(
    [0, 1, 2, 3].map((k) => {
      const f = new Img(CW, 6, false, BX, 0);
      for (let x = X0; x < X1; x++) {
        const y = Math.round(2 + Math.sin(x * 0.12 + (k * Math.PI) / 2) * 1.5 + Math.sin(x * 0.05 - k) * 1);
        if (mod(x + k * 3, 7) < 4) f.set(x, y, "sky2", 150);
        if (mod(x + k * 5, 13) === 0) f.set(x, y + 1, "sky1", 200);
      }
      return f;
    }),
  );
  sc.prop("surface", shimmer, { layer: 0, x: X0, y: Y0, frames: 4, dur: 2.4 });
  const fish = (body, hi, lo) =>
    strip(
      [0, 1].map((k) =>
        spr(
          k ? ["....aa....", "..abbba.a.", ".abcbbbaa.", "abbbbbba..", ".adddda.a.", "..aaaa...."] : ["....aa....", "..abbba..a", ".abcbbbaa.", "abbbbbbaa.", ".adddda..a", "..aaaa...."],
          { a: "ink5", b: body, c: hi, d: lo },
        ),
      ),
    );
  const f1 = fish("mustard3", "cream1", "mustard4");
  const f2 = fish("coral3", "cream1", "coral4");
  sc.prop("fish0", f1, { layer: 1, x: X1 + 4, y: 46, frames: 2, dur: 0.8, anim: "swim", dx: -510, swimDur: 78 });
  sc.prop("fish1", f2, { layer: 1, x: X1 + 10, y: 92, frames: 2, dur: 0.7, anim: "swim", dx: -520, swimDur: 98, delay: -30 });
  sc.propAgain(sc.last, f2, { layer: 1, x: X1 + 20, y: 98, frames: 2, dur: 0.7, anim: "swim", dx: -520, swimDur: 98, delay: -28 });
  const spots = [[20, 150], [36, 140], [60, 160], [282, 140], [296, 150], [250, 156], [100, 170], [230, 170], [12, 120], [304, 124], [-40, 160], [-64, 136], [350, 150], [376, 130], [160, 204]];
  spots.forEach(([x, y], i) => sc.propAgain(BUBBLE, bubble, { layer: nearL, x, y, anim: "rise", dur: 6 + (i % 4) * 1.5, delay: -i * 1.3 }));
}

// ================================================================ CHARADES: theatre stage
{
  const sc = scene("charades");
  const bg = new Img();
  skyGrad(bg, [[0, "ink5"], [70, "night3"], [130, "night2"]]);
  // painted backdrop flat: cardboard hills + moon + stars, very dim
  for (let x = X0; x < X1; x++) {
    const top = Math.round(118 + Math.sin(x * 0.035) * 7 + Math.sin(x * 0.09 + 2) * 3);
    for (let y = top; y < 142; y++) bg.set(x, y, y === top ? "grape4" : "grape5");
  }
  // painted stars only in the wings, none behind the HUD or centre text
  for (const [x, y] of [[64, 46], [74, 72], [252, 44], [258, 74], [86, 98], [240, 100]]) {
    bg.set(x, y, "mustard4");
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bg.set(x + dx, y + dy, "mustard5");
  }
  sc.layer("backdrop", bg);
  // mid: stage floor with spotlight pool
  const mid = new Img();
  for (let y = 140; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const row = Math.floor((y - 140) / 4);
      let c = (y - 140) % 4 === 3 ? "ink5" : mod(x + row * 17, 37) === 0 ? "ink5" : "tomato5";
      if (y === 140) c = "mustard5";
      if ((y - 140) % 4 === 0 && y > 140 && mod(x * 3 + row, 11) === 0) c = "mustard5";
      mid.set(x, y, c);
    }
  for (let y = 140; y < Y1; y++)
    for (let x = X0; x < X1; x++) {
      const d = Math.hypot((x - 160) / 80, (y - 158) / 16);
      const n = Math.floor((1 - d) * 1.2 + bayer(x, y) * 0.9);
      if (n > 0 && d < 1) mid.shift(x, y, n);
    }
  // stage lip
  // stage lip, then the stage front (panelled) dropping into the dark pit below the core
  for (let x = X0; x < X1; x++)
    for (let y = 170; y < Y1; y++) {
      let c = y === 170 ? "ink2" : y === 171 ? "ink3" : y < 196 ? (mod(x, 32) === 0 ? "ink5" : mod(x, 32) === 1 ? "ink3" : "ink4") : y === 196 ? "ink5" : "night3";
      if (y > 197 && mod(x * 3 + y * 7, 41) === 0) c = "night1";
      mid.set(x, y, c);
    }
  const midL = sc.layer("stage", mid);
  // near: curtains, valance, footlights
  const near = new Img();
  const curtain = (x0, w, side) => {
    for (let y = Y0; y < Y1; y++) {
      // tie-back pulls the inner edge in around y=110
      const pull = Math.round(Math.max(0, 1 - Math.abs(y - 112) / 70) * 22);
      const ww = w - pull + (y > 112 ? Math.round(((y - 112) / 68) * 12) : 0);
      for (let i = 0; i < ww; i++) {
        const x = side < 0 ? x0 + i : x0 - i;
        const phase = Math.sin(((side < 0 ? i : i) + Math.floor(y / 30)) * 0.55);
        let c = phase > 0.6 ? "tomato2" : phase > 0 ? "tomato3" : phase > -0.6 ? "tomato4" : "tomato5";
        if (i === ww - 1) c = "ink5";
        else if (i === ww - 2) c = "tomato5";
        near.set(x, y, c);
      }
    }
    // tieback rope
    const tx = side < 0 ? x0 + w - 24 : x0 - w + 22; // same core spot whatever the bleed width
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) near.set(tx + i, 111 + j, j === 0 ? "mustard2" : j === 1 ? "mustard3" : "mustard5");
  };
  // the curtains reach out through the side bleed (same core edge as before)
  curtain(X0, 56 + BX, -1);
  curtain(X1 - 1, 56 + BX, 1);
  // proscenium header above the core: dark wood with a gold trim line
  for (let x = X0; x < X1; x++)
    for (let y = Y0; y < 0; y++)
      near.set(x, y, y === -1 ? "mustard4" : y === -2 ? "mustard3" : y === -3 ? "ink5" : mod(x + (y < -24 ? 16 : 0), 32) === 0 ? "ink5" : y === -25 ? "ink3" : "grape5");
  // valance with scallops + fringe
  for (let x = X0; x < X1; x++) {
    const sc2 = Math.round(Math.abs(Math.sin((x / 32) * Math.PI)) * 5);
    const bottom = 18 + sc2;
    for (let y = 0; y < bottom; y++) {
      const ph = Math.sin(x * 0.4);
      let c = y < 3 ? "tomato4" : ph > 0.5 ? "tomato2" : ph > -0.3 ? "tomato3" : "tomato4";
      if (y >= bottom - 3) c = y === bottom - 1 ? "mustard4" : "mustard3";
      if (y === bottom - 3) c = "mustard2";
      near.set(x, y, c);
    }
    if (mod(x, 2) === 0) near.set(x, bottom, "mustard4"), near.set(x, bottom + 1, mod(x, 4) === 0 ? "mustard5" : null);
  }
  // side lighting booms (no centre batten: it sat under the HUD, QA #9)
  for (const bx of [58, 256]) {
    for (let y = 22; y < 112; y++) near.set(bx + 2, y, "ink3"), near.set(bx + 3, y, "ink4");
    for (const ly of [34, 52]) {
      near.rect(bx, ly, 6, 5, "ink3");
      near.rect(bx, ly, 6, 1, "ink2");
      near.rect(bx + 1, ly + 5, 4, 1, "mustard3");
    }
  }
  // footlights (hoods)
  const foot = [];
  for (let x = 66; x < 260; x += 16) {
    near.rect(x, 168, 8, 3, "ink3");
    near.rect(x, 168, 8, 1, "ink2");
    foot.push([x + 3, 167]);
    near.set(x + 3, 167, "mustard4");
    near.set(x + 4, 167, "mustard4");
  }
  const nearL = sc.layer("curtains", near);
  const fg = glow(6, 4, "mustard2", [80, 46, 20]);
  const fsrc = save("charades", "foot-glow", fg);
  foot.forEach(([x, y], i) => sc.propAgain(fsrc, fg, { layer: nearL, x: x - 5, y: y - 5, anim: "flicker", dur: 4 + (i % 3), delay: -i * 0.9 }));
  const o = { len: 140, w0: 4, w1: 50, c: "cream1", a: 26 };
  const L = sweep(o, 22, 9);
  sc.prop("spot-l", L.img, { layer: midL, x: 61 - L.px, y: 40 - L.py, frames: L.frames, dur: 12 });
  const Rt = sweep(o, -22, 9);
  sc.prop("spot-r", Rt.img, { layer: midL, x: 259 - Rt.px, y: 40 - Rt.py, frames: Rt.frames, dur: 14, delay: -6 });
}

// ---------------------------------------------------------------- manifest + preview
await Promise.all(pending);
const manifest = {};
for (const [id, s] of Object.entries(SCENES)) manifest[id] = { layers: s.layers, props: s.props };
fs.writeFileSync(
  MANIFEST,
  `// Generated by scripts/pixel/gen-backdrops.mjs. Do not edit by hand.
// Coordinates are art pixels on the 320x180 safe core; layers are ${CW}x${CH}
// canvases with a bleed of ENV_GRID.bx / .by art px around the core.
export const ENV_GRID = { w: ${W}, h: ${H}, bx: ${BX}, by: ${BY}, cw: ${CW}, ch: ${CH} } as const;
export type EnvLayer = { src: string; drift?: number; anim?: string; dur?: number };
export type EnvProp = {
  src: string; layer: number; x: number; y: number; w: number; h: number; frames: number;
  dur?: number; anim?: string; delay?: number;
  dx?: number; swimDur?: number; v?: number;
};
export type EnvScene = { layers: EnvLayer[]; props: EnvProp[] };
export const ENV_SCENES = {
${Object.entries(manifest).map(([id, m]) => `  ${id}: {\n    layers: [\n${m.layers.map((l) => "      " + JSON.stringify(l) + ",\n").join("")}    ],\n    props: [\n${m.props.map((p) => "      " + JSON.stringify(p) + ",\n").join("")}    ],\n  },\n`).join("")}} as const satisfies Record<string, EnvScene>;
`,
);

// contact sheet: every scene's full canvas (layers + frame 0 of props), 2x,
// 2 columns. Preview only: dotted corner ticks mark the 320x180 safe core.
function compose(s) {
  const out = new Float32Array(CW * CH * 3);
  const vig = { img: vignette, frames: 1 };
  for (const { img, frames, x, y, prop } of [...s.imgs, vig]) {
    const fw = img.w / frames;
    // layers sit on the canvas; prop coordinates are core-relative
    const px = prop ? Math.round(x) + BX : 0, py = prop ? Math.round(y) + BY : 0;
    for (let j = 0; j < img.h; j++)
      for (let i = 0; i < Math.min(fw, img.wrap ? CW : fw); i++) {
        const k = (j * img.w + i) * 4;
        const a = img.d[k + 3] / 255;
        const X = px + i, Y = py + j;
        if (!a || X < 0 || Y < 0 || X >= CW || Y >= CH) continue;
        const o = (Y * CW + X) * 3;
        for (let c = 0; c < 3; c++) out[o + c] = out[o + c] * (1 - a) + img.d[k + c] * a;
      }
  }
  for (const [cx, cy, sx, sy] of [[BX - 1, BY - 1, 1, 1], [BX + W, BY - 1, -1, 1], [BX - 1, BY + H, 1, -1], [BX + W, BY + H, -1, -1]])
    for (let t = 0; t < 8; t++)
      for (const [X, Y] of [[cx + t * sx, cy], [cx, cy + t * sy]]) out.set([255, 255, 255], (Y * CW + X) * 3);
  return Buffer.from(Uint8ClampedArray.from(out));
}
const ids = Object.keys(SCENES);
const tiles = await Promise.all(
  ids.map((id) => sharp(compose(SCENES[id]), { raw: { width: CW, height: CH, channels: 3 } }).resize(CW * 2, CH * 2, { kernel: "nearest" }).png().toBuffer()),
);
fs.mkdirSync(path.dirname(PREVIEW), { recursive: true });
const cols = 2, gap = 8;
await sharp({ create: { width: cols * (CW * 2 + gap) + gap, height: Math.ceil(ids.length / cols) * (CH * 2 + gap) + gap, channels: 3, background: "#0e0b16" } })
  .composite(tiles.map((input, i) => ({ input, left: gap + (i % cols) * (CW * 2 + gap), top: gap + Math.floor(i / cols) * (CH * 2 + gap) })))
  .png()
  .toFile(PREVIEW);
if (process.argv.includes("--scenes")) {
  const dir = process.argv[process.argv.indexOf("--scenes") + 1];
  fs.mkdirSync(dir, { recursive: true });
  await Promise.all(ids.map((id, i) => sharp(tiles[i]).resize(CW * 3, CH * 3, { kernel: "nearest" }).toFile(path.join(dir, id + ".png"))));
}
console.log(`backdrops: ${ids.length} scenes -> ${path.relative(ROOT, OUT)}, preview ${path.relative(ROOT, PREVIEW)}`);
