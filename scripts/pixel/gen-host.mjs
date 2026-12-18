// Generates the Virtual Host sprite sheet: Parm, a 64x64 pixel-art bust in a
// navy suit with glasses, wavy middle-parted hair and a full beard.
//   node scripts/pixel/gen-host.mjs
// Writes public/sprites/host/parm.png (rows = moods, cols = mouth shapes)
// and docs/pixel-art/host-preview.png. Rows/cols must match
// src/lib/pixel/hostSprite.ts (checked below).
//
// Same rules as the avatars (docs/PIXEL_ART.md): master palette only (plus
// the sprite-only skin ramp), light from the top-left, 1px ink-4 outline.

import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const N = 64;

// ---- palette: master ramps used here + the skin ramp (PIXEL_ART.md §2) ------
const PAL = {
  ink: ["#5c5478", "#3f3858", "#2b2540", "#1a1626", "#0e0b16"],
  cream: ["#fffaf0", "#f5ecd4", "#d9c9a3", "#a8946c", "#6b5a3e"],
  mustard: ["#fff2a8", "#f7c843", "#f0b429", "#c98a17", "#8a5a12"],
  tomato: ["#ffa08a", "#f26b55", "#e2493b", "#a8302a", "#6e1f22"],
  coral: ["#ffd0d6", "#ffa3b0", "#ee7c8e", "#b8506a", "#7a2e48"],
  grape: ["#c9b6f0", "#a98fd6", "#6f5aa0", "#4a3b75", "#2e2450"],
  sky: ["#d4efff", "#a8dcff", "#5aa9e6", "#3570b0", "#24467a"],
  steel: ["#e6e8f2", "#b9bdd0", "#8a8fa8", "#5d6180", "#3a3c56"],
  skin: ["#e9b98f", "#c98d64", "#a86a4b", "#7c4838", "#53302e"],
};
const OUTLINE = PAL.ink[3];

// one char per colour in the pixel maps below
const KEY = {
  // skin: highlight, base, shadow, deep
  h: PAL.skin[0], s: PAL.skin[1], S: PAL.skin[2], D: PAL.skin[3],
  // hair / beard / glasses frame (ink)
  k: PAL.ink[0], j: PAL.ink[1], b: PAL.ink[2], K: PAL.ink[3], Z: PAL.ink[4],
  // suit: highlight, base, shadow
  n: PAL.sky[3], N: PAL.sky[4], v: PAL.grape[4],
  // shirt
  W: PAL.cream[0], w: PAL.cream[1], c: PAL.cream[2],
  // tie
  r: PAL.tomato[1], R: PAL.tomato[2], t: PAL.tomato[3],
  // pocket square
  y: PAL.mustard[1], m: PAL.mustard[3],
  // lips, mouth inside
  o: PAL.coral[2], P: PAL.coral[3], x: PAL.tomato[4],
  // glint / stud
  G: PAL.steel[0], g: PAL.steel[2],
};

// ---- grid helpers -----------------------------------------------------------
const blank = () => new Array(N * N).fill(null);
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const get = (g, x, y) => (inside(x, y) ? g[y * N + x] : null);
const set = (g, x, y, c) => inside(x, y) && (g[y * N + x] = c);
const C = 31.5; // vertical centre line: x 31 | 32
const d = (x) => (x <= 31 ? 31 - x : x - 32); // distance from the centre line
const left = (x) => x <= 31; // viewer's left (his right)

function stamp(g, rows, x0, y0) {
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === ".") return;
      if (!KEY[ch]) throw new Error(`unknown map char ${ch}`);
      set(g, x0 + i, y0 + j, KEY[ch]);
    })
  );
}
const mirror = (rows) => rows.map((r) => [...r].reverse().join(""));
// stamp a left-side map and its mirror on the right, symmetric about C
const stampPair = (g, rows, x0, y0) => {
  stamp(g, rows, x0, y0);
  stamp(g, mirror(rows), Math.round(2 * C - x0 - rows[0].length + 1), y0);
};

function outline(g) {
  const src = g.slice();
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (src[y * N + x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => get(src, x + dx, y + dy))) set(g, x, y, OUTLINE);
    }
}

// half-width tables: row y spans x in [32-w, 31+w]
const span = (w, y, f) => {
  for (let x = 32 - w; x <= 31 + w; x++) f(x, y);
};

// ---- geometry ---------------------------------------------------------------
// face (skin) from y 9; chin at y 40
const FACE_TOP = 9;
const FACE = [7, 10, 11, 12, 13, 13, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 13, 13, 13, 12, 12, 11, 10, 9, 8, 7];
const faceW = (y) => FACE[y - FACE_TOP] ?? 0;
const inFace = (x, y) => d(x) < faceW(y);

// hair: a union of curl lumps [cx, cy, r], back to front, so the silhouette
// waves and every lump gets its own lit top-left and shaded lower-right
const HAIR_LUMPS = [
  // crown: short on top, a middle part with two curtain waves
  [31.5, 12.5, 10], [24.5, 7, 4.5], [38.5, 7, 4.5], [19.5, 11, 4], [43.5, 11, 4],
  // curtain bangs falling from the part
  [26, 11, 3.5], [37, 11, 3.5],
];
// lowest hair row over the face per distance from the part: a middle part
// with curtain bangs sweeping out and down, side hair to the jaw
const HAIRLINE = [10, 11, 12, 13, 14, 14, 15, 15, 16, 16, 17, 17, 17, 17];
const HAIR_BOTTOM = 16; // the long hair stops here; below it the sides are faded
const EAR = { x: [14, 15], y: [23, 29] }; // as distances d, rows

// beard: top edge per d (cheek line), down past the chin
// a crisp lined-up cheek line, low on the face
const BEARD_TOP = [33, 33, 33, 33, 33, 33, 33, 33, 32, 32, 31, 31, 30, 29];
const BEARD_BELOW = { 41: 5 }; // short under the chin

// suit: shoulders from y 44
const SUIT_TOP = 44;
const SUIT = [11, 15, 19, 22, 24, 25, 26, 27, 27, 28, 28, 28, 29, 29, 29, 29, 29, 29, 29, 29];
// shirt V opening half-width per row from y 44 (closes at y 58)
const VEE = [7, 7, 6, 6, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1];

// ---- base layers (shared by every frame) -------------------------------------
function drawSuit(g) {
  SUIT.forEach((w, i) => {
    const y = SUIT_TOP + i;
    span(w, y, (x) => {
      const dd = d(x);
      const edge = w - 1 - dd; // distance from the silhouette edge
      let c = "N";
      if (!left(x) && edge <= 2) c = "v"; // shadow side
      if (left(x) && edge === 1 && i >= 2) c = "n"; // lit rim, viewer-left
      if (i <= 2 && edge <= 3 && left(x)) c = "n"; // lit top of the left shoulder
      set(g, x, y, KEY[c]);
    });
  });
  // shirt V, tie, lapels
  VEE.forEach((w, i) => {
    const y = SUIT_TOP + i;
    span(w, y, (x) => {
      const dd = d(x);
      let c = left(x) ? "W" : "w";
      if (dd === w - 1 && !left(x)) c = "c";
      // tie: knot y 44-46, then a blade 2-3 px wide
      const tieW = i <= 2 ? 2 : i <= 5 ? 1 : 2;
      if (dd < tieW) c = i <= 2 ? (left(x) ? "r" : "R") : left(x) ? "R" : "t";
      set(g, x, y, KEY[c]);
    });
    // lapel edge just outside the V, notch at y 49-50
    set(g, 31 - w, y, KEY.K);
    set(g, 32 + w, y, KEY.K);
    if (i >= 1) {
      set(g, 30 - w, y, KEY.n); // lit lapel face
      set(g, 33 + w, y, KEY.N);
    }
    if (i === 5) for (const x of [29 - w, 30 - w, 33 + w, 34 + w]) set(g, x, y, KEY.K); // notch
  });
  set(g, 31, 58, KEY.K);
  set(g, 32, 58, KEY.K);
  // collar points beside the knot
  stampPair(g, ["Ww.", "wW.", ".w."], 23, 43);
  // pocket square on his left chest (viewer-right)
  stamp(g, ["..y.", ".yym", "KKKK"], 43, 51);
  // buttons
  set(g, 31, 60, KEY.K);
  set(g, 32, 60, KEY.K);
}

function drawNeck(g) {
  for (let y = 38; y <= 45; y++) span(6, y, (x) => set(g, x, y, KEY[d(x) >= 4 && !left(x) ? "D" : "S"]));
}

function drawFace(g) {
  for (let y = FACE_TOP; y < FACE_TOP + FACE.length; y++)
    span(faceW(y), y, (x) => {
      const edge = faceW(y) - 1 - d(x);
      let c = "s";
      if (!left(x) && edge <= 2) c = "S";
      if (!left(x) && edge === 0 && y > 20) c = "D";
      if (y >= 37) c = left(x) ? "S" : "D"; // under the jaw
      set(g, x, y, KEY[c]);
    });
  // ears, both showing below the faded sides; stud on the viewer-left lobe
  for (let y = EAR.y[0]; y <= EAR.y[1]; y++)
    for (const dd of EAR.x) {
      if ((y === EAR.y[0] || y === EAR.y[1]) && dd === 15) continue;
      set(g, 31 - dd, y, KEY[dd === 15 ? "s" : "S"]);
      set(g, 32 + dd, y, KEY[dd === 15 ? "S" : "D"]);
    }
  set(g, 31 - 14, 26, KEY.D); // ear hollows
  set(g, 32 + 14, 26, KEY.D);
  set(g, 31 - 15, 29, KEY.G); // stud
  // nose: shade on the right side and underneath, lit bridge
  stamp(g, ["..S.", "..S.", ".hS.", "hssS", "SSSD"], 30, 26);
  // forehead / cheek highlights
  stamp(g, ["hh", "h."], 24, 17);
  stamp(g, ["h", "h"], 21, 30);
}

function drawHair(g) {
  const hairOk = (x, y) => {
    const dd = d(x);
    if (y > HAIR_BOTTOM + 1) return false;
    if (dd < 14 && inFace(x, y) && y >= HAIRLINE[Math.min(dd, HAIRLINE.length - 1)]) return false;
    return true;
  };
  for (const [cx, cy, r] of HAIR_LUMPS)
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - (cx + 0.5);
        const dy = y + 0.5 - (cy + 0.5);
        const dist = Math.hypot(dx, dy);
        if (dist > r || !hairOk(x, y)) continue;
        const lit = (-dx - dy) / (Math.SQRT2 * r); // 1 at the top-left rim
        let c = "j";
        if (lit > 0.5 && dist > r - 2.5 && dist <= r - 1.2 && r < 6) c = "k"; // one lit strand per wave
        else if (lit < -0.45 && dist > r - 1.2) c = "b"; // crease under each wave
        set(g, x, y, KEY[c]);
      }
  // faded sides: short dark hair at the top of the temple, thinning to skin
  // just above the ears (two px wide beside the face edge)
  const FADE = ["b", "b", "K", "D", "D", "S"]; // rows from HAIR_BOTTOM - 1 down
  FADE.forEach((c, i) => {
    const y = HAIR_BOTTOM - 1 + i;
    for (const dd of [12, 13, 14]) {
      if (dd === 14 && i >= 4) continue; // the head narrows into the ear
      if (c === "S" && dd === 12) continue;
      set(g, 31 - dd, y, KEY[c]);
      set(g, 32 + dd, y, KEY[c === "S" ? "D" : c]);
    }
  });
  // the shadow side of the mass
  for (let y = 0; y < 24; y++)
    for (let x = 46; x < N; x++) if (get(g, x, y) === KEY.j) set(g, x, y, KEY.b);
  // middle part: a dark seam
  for (let y = 2; y <= 7; y++) set(g, y < 5 ? 31 : 31 + (y % 2), y, KEY.b);
}

function drawBeard(g) {
  for (let y = 22; y <= 44; y++)
    for (let x = 0; x < N; x++) {
      const dd = d(x);
      let on = false;
      if (y <= 40) {
        const top = BEARD_TOP[Math.min(dd, BEARD_TOP.length - 1)];
        const w = faceW(y);
        on = y >= top && dd < w;
      } else on = dd < (BEARD_BELOW[y] ?? 0);
      if (!on) continue;
      // shading: lit left cheek, darker right and bottom
      const edgeR = !left(x) && dd >= (faceW(Math.min(y, 40)) || BEARD_BELOW[y] || 0) - 2;
      let c = "b";
      if (edgeR || y >= 43) c = "K";
      const above = get(g, x, y - 1);
      if (left(x) && above && [KEY.s, KEY.S, KEY.h].includes(above)) c = "j"; // lit cheek line
      set(g, x, y, KEY[c]);
    }
  // faded sideburns: stubble tones from the temple fade down into the beard
  for (let y = 21; y <= 29; y++)
    for (const dd of [12, 13]) {
      if (y >= BEARD_TOP[dd]) continue;
      const c = y >= 26 ? "D" : dd === 13 ? "D" : null;
      if (!c) continue;
      set(g, 31 - dd, y, KEY[c]);
      set(g, 32 + dd, y, KEY[y >= 26 ? "K" : "D"]);
    }
  // moustache: lit edge on top
  stamp(g, ["...jjjjjj...", ".jjjbbbbbbj.", "jbb......bbK"], 26, 32);
}

// glasses: frames x 21-29 / 34-42, y 22-28, bridge + temples
function drawGlasses(g) {
  const lens = [
    "jjjjjjjjj",
    "j.......j",
    "j.......j",
    "j.......j",
    "j.......j",
    "j.......K",
    ".jjjjjjK.",
  ];
  stamp(g, lens, 21, 22);
  stamp(g, mirror(lens).map((r) => r.replace(/K/g, "j")), 34, 22);
  for (let x = 30; x <= 33; x++) set(g, x, 23, KEY.j); // bridge
  for (let x = 17; x <= 20; x++) set(g, x, 23, KEY.j); // temples
  for (let x = 43; x <= 46; x++) set(g, x, 23, KEY.K);
  // glints
  set(g, 22, 23, KEY.G);
  set(g, 23, 23, KEY.G);
  set(g, 22, 24, KEY.G);
  set(g, 35, 23, KEY.G);
}

// ---- expression parts -------------------------------------------------------
// eyes sit inside the lenses: 6x5 maps at x 23 (left) / 35 (right), y 23
const EYES = {
  open: ["......", ".KKKK.", ".WbbW.", ".wbKw.", "......"],
  wide: [".KKKK.", ".WWWW.", ".WbbW.", ".WbKW.", "..ww.."],
  happy: ["......", "..KK..", ".K..K.", "......", "......"],
  closed: ["......", "......", "......", ".KKKK.", "......"],
  half: ["......", "......", ".KKKK.", ".WbbW.", "......"],
  side: ["......", ".KKKK.", ".WWbb.", ".wwbK.", "......"], // looks to the viewer's right (not mirrored)
};
// brows: 7x3 maps at x 22 (left) / 35 (right), y 19; mirrored on the right
const BROWS = {
  normal: [".......", ".bbbbbb", "bKKKKKK"],
  raised: [".bbbbbb", "bKKKKKK", "......."],
  sad: [".....bb", "..bbbKK", ".KKK..."],
  flat: [".......", ".......", ".bbbbbb"],
};
// mouths: 12x5 maps at x 26, y 35 (inside the beard; '.' keeps the beard)
const MOUTHS = {
  smile: ["..K......K..", "...KKKKKK...", "....oPPo....", "............", "............"],
  grin: ["..KKKKKKKK..", ".KWWWWWWWWK.", "..KWWWWWWK..", "...KxxxxK...", "....PPPP...."],
  frown: ["............", "....KKKK....", "...K.oo.K...", "............", "............"],
  smirk: ["..........K.", "...KKKKKKK..", "....oPPo....", "............", "............"],
  small: ["............", "...KKKKKK...", "...KxxxxK...", "....PPPP....", "............"],
  wide: ["...KKKKKK...", "..KWWWWWWK..", "..KxxxxxxK..", "..KxRRRRxK..", "...KPPPPK..."],
  o: ["....KKKK....", "...KxxxxK...", "...KxxxxK...", "...KxxxxK...", "....KPPK...."],
  ee: ["..KKKKKKKK..", "..KWWWWWWK..", "..KxxxxxxK..", "...KPPPPK...", "............"],
};

// moods (sheet rows): eyes, brows, the closed mouth they rest in
export const MOODS = {
  neutral: { eyes: "open", brows: "normal", rest: "smile" },
  happy: { eyes: "happy", brows: "normal", rest: "grin" },
  excited: { eyes: "wide", brows: "raised", rest: "grin" },
  surprised: { eyes: "wide", brows: "raised", rest: "o" },
  sad: { eyes: "half", brows: "sad", rest: "frown" },
  smirk: { eyes: "side", brows: "flat", rest: "smirk", browUp: true },
};
// columns: the mood's resting mouth, four talking shapes, then a blink
const VISEMES = ["rest", "small", "wide", "o", "ee", "blink"];

function drawExpression(g, mood, col) {
  const m = MOODS[mood];
  const eyes = col === "blink" ? "closed" : m.eyes;
  const em = EYES[eyes];
  stamp(g, em, 23, 23);
  stamp(g, eyes === "side" ? em : mirror(em), 35, 23);
  const bm = BROWS[m.brows];
  if (m.browUp) {
    // one brow cocked: the viewer-left brow lifts, the other stays flat
    stamp(g, BROWS.raised, 22, 18);
    stamp(g, mirror(bm), 35, 19);
  } else stampPair(g, bm, 22, 19);
  const mouth = col === "rest" || col === "blink" ? m.rest : col;
  stamp(g, MOUTHS[mouth], 26, 35);
}

function renderFrame(mood, col) {
  const g = blank();
  drawSuit(g);
  drawNeck(g);
  drawFace(g);
  drawHair(g);
  drawBeard(g);
  drawGlasses(g);
  drawExpression(g, mood, col);
  outline(g);
  return g;
}

// ---- PNG output -------------------------------------------------------------
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
function sheetBuffer(rows, scale = 1, bg = null) {
  const cols = Math.max(...rows.map((r) => r.length));
  const W = cols * N * scale;
  const H = rows.length * N * scale;
  const buf = Buffer.alloc(W * H * 4);
  if (bg) for (let i = 0; i < W * H; i++) buf.set([...hex(bg), 255], i * 4);
  rows.forEach((row, r) =>
    row.forEach((g, c) => {
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const col = g[y * N + x];
          if (!col) continue;
          for (let sy = 0; sy < scale; sy++)
            for (let sx = 0; sx < scale; sx++)
              buf.set([...hex(col), 255], (((r * N + y) * scale + sy) * W + (c * N + x) * scale + sx) * 4);
        }
    })
  );
  return sharp(buf, { raw: { width: W, height: H, channels: 4 } }).png();
}

// ---- self-checks --------------------------------------------------------------
const PALETTE = new Set(Object.values(PAL).flat());
function check(rows) {
  rows.flat().forEach((g, i) =>
    g.forEach((c, j) => {
      if (c && !PALETTE.has(c)) throw new Error(`frame ${i} px ${j}: ${c} not in palette`);
    })
  );
  if (rows.flat().some((g) => g.slice(0, N).some((c) => c && c !== OUTLINE))) throw new Error("art clips the top edge");
}
function checkMeta() {
  const ts = fs.readFileSync(path.join(ROOT, "src/lib/pixel/hostSprite.ts"), "utf8");
  const list = (name) => JSON.parse(ts.match(new RegExp(`${name} = (\\[[^\\]]*\\])`))[1]);
  if (JSON.stringify(list("HOST_MOODS")) !== JSON.stringify(Object.keys(MOODS))) throw new Error("hostSprite.ts HOST_MOODS out of sync");
  if (JSON.stringify(list("HOST_VISEMES")) !== JSON.stringify(VISEMES)) throw new Error("hostSprite.ts HOST_VISEMES out of sync");
}

// ---- main -------------------------------------------------------------------
checkMeta();
const rows = Object.keys(MOODS).map((mood) => VISEMES.map((v) => renderFrame(mood, v)));
check(rows);
const outDir = path.join(ROOT, "public/sprites/host");
fs.mkdirSync(outDir, { recursive: true });
await sheetBuffer(rows).toFile(path.join(outDir, "parm.png"));
await sheetBuffer(rows, 4, "#231e33").toFile(process.env.PREVIEW || path.join(ROOT, "docs/pixel-art/host-preview.png"));
console.log(`wrote host sheet (${VISEMES.length}x${rows.length} cells of ${N}px) + preview`);
