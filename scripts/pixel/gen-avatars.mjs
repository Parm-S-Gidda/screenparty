// Generates the 32x32 pixel-art avatar sprite sheets (docs/PIXEL_ART.md §4).
//   node scripts/pixel/gen-avatars.mjs
// Writes public/sprites/avatars/<id>.png (rows = animations, cols = frames)
// and docs/pixel-art/sprites-preview.png. Animation rows/frame counts must
// match src/lib/pixel/avatarSprites.ts (checked below).
//
// Art is authored as pixel maps: a shared blob body (row half-widths per
// squash/stretch variant + a scalloped hem), shared eye/mouth parts, and a
// per-character layer (body ramp + accessory maps). Frames are composed from
// those (offsets, variant swaps, never scaling), then outlined in ink-4.

import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const N = 32;

// ---- palette (docs/PIXEL_ART.md §2), ramps highlight -> deep ---------------
const PAL = {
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
const OUTLINE = PAL.ink[3];

// one char per palette colour for pixel maps; 1-4 = the character's body ramp
const KEY = {};
const keyRamp = (chars, ramp) => [...chars].forEach((ch, i) => (KEY[ch] = ramp[i]));
keyRamp("ijkKZ", PAL.ink); // K = outline ink
keyRamp("WwcCq", PAL.cream);
keyRamp("YymMn", PAL.mustard);
keyRamp("RrtTU", PAL.tomato);
keyRamp("AaeEF", PAL.teal);
keyRamp("PpoOQ", PAL.coral);
keyRamp("GgvVX", PAL.grape);
keyRamp("LlfhH", PAL.leaf);
keyRamp("SsbBD", PAL.sky);
keyRamp("Nudxz", PAL.rust);
keyRamp("56789", PAL.steel);

// ---- grid helpers -----------------------------------------------------------
const blank = () => new Array(N * N).fill(null);
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const get = (g, x, y) => (inside(x, y) ? g[y * N + x] : null);
const set = (g, x, y, c) => {
  if (inside(x, y)) g[y * N + x] = c;
};

// stamp a pixel map; '.' skips, '1'-'4' use ramp, '0' erases
function stamp(g, rows, x0, y0, ramp, flip = false) {
  rows.forEach((row, j) => {
    const chars = flip ? [...row].reverse() : [...row];
    chars.forEach((ch, i) => {
      if (ch === ".") return;
      const x = x0 + i;
      const y = y0 + j;
      if (ch === "0") return set(g, x, y, null);
      const c = "1234".includes(ch) ? ramp[+ch - 1] : KEY[ch];
      if (!c) throw new Error(`unknown map char ${ch}`);
      set(g, x, y, c);
    });
  });
}
const mirror = (rows) => rows.map((r) => [...r].reverse().join(""));

// ---- body -------------------------------------------------------------------
// half-widths per row from the top row down to row 26 (span 16-w .. 15+w);
// rows 27-29 are the scalloped hem. Normal body is 22 wide x 22 tall (rows 8-29).
const BODY = {
  n: { top: 8, w: [4, 6, 7, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11] },
  s1: { top: 9, w: [5, 7, 8, 8, 9, 9, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11] },
  s2: { top: 11, w: [6, 8, 9, 10, 10, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12] },
  st: { top: 6, w: [3, 5, 6, 7, 7, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10] },
};
for (const [k, b] of Object.entries(BODY)) {
  if (b.top + b.w.length !== 27) throw new Error(`body ${k} must end at row 26`);
}

// hem bottom row per column: three lobes split by two 2-px valleys. sway
// shifts the valleys (the hem ripples); lift raises a lobe by 1 px.
function hemBottoms(width, sway, lift) {
  const v1 = Math.round(width / 3) - 1 + sway;
  const v2 = Math.round((2 * width) / 3) - 1 + sway;
  const lobes = [
    [0, v1 - 1],
    [v1 + 2, v2 - 1],
    [v2 + 2, width - 1],
  ];
  const out = new Array(width).fill(27);
  lobes.forEach(([a, b], li) => {
    for (let c = a; c <= b; c++) out[c] = (c === a || c === b ? 28 : 29) - (lift[li] || 0);
  });
  return out;
}

// returns { mask: Set of "x,y", top, rowSpan(y) }
function bodyMask(variant, dy, sway, lift, arms) {
  const b = BODY[variant];
  const px = new Map(); // key -> true
  const add = (x, y) => px.set(`${x},${y}`, [x, y]);
  b.w.forEach((w, i) => {
    let ext = 0;
    if (arms) ext = arms[i - ARM_ROW] ?? 0;
    for (let x = 16 - w - ext; x <= 15 + w + ext; x++) add(x, b.top + i + dy);
  });
  const wB = b.w[b.w.length - 1];
  hemBottoms(2 * wB, sway, lift).forEach((bot, i) => {
    for (let y = 27; y <= bot; y++) add(16 - wB + i, y + dy);
  });
  return { px, top: b.top + dy };
}
// ghost/zombie stubby arms: extra width per row starting at T+ARM_ROW
const ARM_ROW = 9;
const ARMS = [1, 2, 3, 3, 2];

// form shading: highlight band top-left, shadow on the right and bottom,
// deep tone where shadow meets the outline at the lower right
function shadeBody(g, tone, mask, ramp) {
  const has = (x, y) => mask.px.has(`${x},${y}`);
  const run = (x, y, dx, dy) => {
    let n = 0;
    while (has(x + dx * (n + 1), y + dy * (n + 1))) n++;
    return n;
  };
  for (const [x, y] of mask.px.values()) {
    const dR = run(x, y, 1, 0);
    const dL = run(x, y, -1, 0);
    const dB = run(x, y, 0, 1);
    const dT = run(x, y, 0, -1);
    let t = 1;
    if (dR <= 1 || dB <= 1) t = 2;
    if ((dR === 0 && dB <= 3 && y > mask.top + 8) || (dB === 0 && dR <= 3)) t = 3;
    // highlight: 1px band inset from the top-left edge, upper-left quadrant
    const ul = y <= mask.top + 7 && x <= 15;
    if (ul && t === 1 && ((dT === 1 && dL >= 1) || (dL === 1 && dT >= 1)) && x + (y - mask.top) <= 15)
      t = 0;
    set(g, x, y, ramp[t]);
    set(tone, x, y, t);
  }
  // specular dot
  const sx = 16 - BODY_W_AT(mask, mask.top + 3) + 3;
  if (has(sx, mask.top + 3)) {
    set(g, sx, mask.top + 3, ramp[0]);
  }
}
function BODY_W_AT(mask, y) {
  let w = 0;
  while (mask.px.has(`${15 - w},${y}`)) w++;
  return w;
}

// 1px ink-4 outline around the silhouette (4-neighbour)
function outline(g, color = OUTLINE) {
  const src = g.slice();
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (src[y * N + x]) continue;
      const n4 = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => get(src, x + dx, y + dy));
      if (n4) set(g, x, y, color);
    }
}

// ---- face parts (anchored to body top T; left eye cols 10-13, right 18-21) --
const EYE = {
  open: [".kk.", "kWWk", "kWKk", "kWKk", ".kk."],
  wide: [".kk.", "kWWk", "kWWk", "kWKk", "kWWk", ".kk."],
  half: ["....", "....", "kkkk", "kWKk", ".kk."],
  closed: ["....", "....", "k..k", ".kk.", "...."],
  happy: ["....", ".kk.", "k..k", "....", "...."],
  sad: ["....", ".kk.", "kWWk", "kWWk", "kKKk", ".kk."],
  x: ["....", "K..K", ".KK.", ".KK.", "K..K"],
  shut: ["....", "....", "kkkk", "....", "...."], // sleepy-flat
};
const EYE_Y = { wide: 4, sad: 4 }; // others start at T+5
const MOUTH = {
  smile: ["k..k", ".kk."],
  grin: ["kkkk", "kttk", ".kk."],
  open: ["kkkk", "kTTk", "krrk", ".kk."],
  o: [".kk.", "kUUk", ".kk."],
  frown: [".kk.", "k..k"],
  flat: [".kk."],
  wobble: ["k.k.", ".k.k"],
};
const BROW = {
  stern: { l: ["kk..", "..kk"], y: 3 }, // inner end low
  sad: { l: ["..kk", "kk.."], y: 3 },
  up: { l: [".kk.", "k..k"], y: 2 },
};

function drawFace(g, T, eyes, mouth, brow, ch) {
  const ey = T + (EYE_Y[eyes] ?? 5);
  const em = EYE[eyes];
  if (!ch.noEyes) {
    stamp(g, em, 10, ey, ch.ramp);
    stamp(g, mirror(em), 18, ey, ch.ramp);
  }
  if (brow) {
    const b = BROW[brow];
    stamp(g, b.l, 10, T + b.y, ch.ramp);
    stamp(g, mirror(b.l), 18, T + b.y, ch.ramp);
  }
  if (mouth) stamp(g, MOUTH[mouth], 14, T + 11 + (ch.mouthDy ?? 0), ch.ramp);
}

// ---- characters -------------------------------------------------------------
// ramp: [highlight, base, shadow, deep]
const rampOf = (name, hl, base) => [PAL[name][hl], PAL[name][base], PAL[name][base + 1], PAL[name][base + 2]];

const CHARS = {
  default: { ramp: rampOf("sky", 1, 2) },
  alien: {
    ramp: rampOf("leaf", 1, 2),
    hat: {
      x: 9,
      y: -6,
      map: [
        "YY..........YY",
        "ym..........my",
        ".h..........h.",
        "..h........h..",
        "..h........h..",
        "...h......h...",
      ],
    },
  },
  artist: {
    ramp: rampOf("coral", 1, 2),
    mouth: "grin",
    hat: {
      x: 8,
      y: -4,
      map: [
        "........tt......",
        ".....rrrrrrr....",
        "...rRRrrrrrrrt..",
        "..rRrrrrrrrrrtt.",
        ".rrrrrrrrrrrrtTT",
        ".TTtttttttttTTT.",
      ],
    },
    item: {
      x: 1,
      y: 1,
      map: [
        "..t....",
        ".rtt...",
        ".rtt...",
        "..M....",
        "..n....",
        "...n...",
        "...n...",
        "...n...",
        "....n..",
        "...112.",
        "...222.",
        "....n..",
      ],
    },
  },
  chef: {
    ramp: rampOf("tomato", 0, 1),
    noCrown: true, // tall hat: a crown stacked on top reads as floating
    mouth: "grin",
    hat: {
      x: 9,
      y: -6,
      map: [
        "...WWw..Www...",
        ".WWWwwWWwwwwc.",
        "WWwwwwwwwwwwcc",
        "Wwwwwwwwwwwwcc",
        ".wwwwwwwwwwcc.",
        "..wwcwwwcwwc..",
        "..wwcwwwcwwc..",
        "..WWWWWWWWWc..",
        "..cccccccccC..",
      ],
    },
    item: {
      x: 1,
      y: 0,
      map: [".iii.", ".iji.", ".iji.", ".iii.", "..j..", "..k..", "..k..", "..k..", "..k12", "..122"],
    },
  },
  cool: {
    ramp: rampOf("rust", 0, 1),
    noEyes: true,
    face: [
      {
        x: 7,
        y: 5,
        map: [
          "kkkkkkkkkkkkkkkkkk",
          ".kjikkkkkkkkjikkk.",
          ".kijkkk..kkkijkkk.",
          "..kkkk....kkkkkk..",
        ],
      },
    ],
  },
  cowboy: {
    ramp: rampOf("teal", 1, 2),
    brow: "stern",
    mouth: "flat",
    hat: {
      x: 3,
      y: -5,
      map: [
        "..........nnnnnn..........",
        ".........nMMnnnnq.........",
        "........nMMnnnnnqq........",
        "........kkkkkkkkkk........",
        "MM......nMMnnnnnqq......qq",
        ".MMMMMMMMMMnnnnnnnnnnnnqq.",
        "..qqqqqqqqqqqqqqqqqqqqqq..",
      ],
    },
    face: [
      {
        x: 7,
        y: 13,
        map: [
          "rrrrrrrrrrrrrrrrrr",
          ".trrrrrrrrrrrrrrt.",
          "...ttrrrrrrrrtt...",
          ".....TTttttTT.....",
          ".......TTTT.......",
        ],
      },
    ],
  },
  detective: {
    ramp: rampOf("teal", 1, 2),
    brow: "stern",
    mouth: "flat",
    coat: { from: 13, ramp: rampOf("cream", 1, 2) },
    hat: {
      x: 7,
      y: -4,
      map: [
        "......nnnnnn......",
        ".....nMMnnnnq.....",
        "....nMnnnnnnnq....",
        "....kkkkkkkkkk....",
        "MMMMnnnnnnnnnnqqqq",
        ".qqqqqqqqqqqqqqqq.",
      ],
    },
    face: [
      {
        x: 11,
        y: 13,
        map: ["Cc......cC", ".Cc....cC.", "..Cc..cC..", "...CccC...", "....CC....", "....C.....", "....C.....", "....q....."],
      },
    ],
    item: {
      x: 22,
      y: 6,
      map: [
        "..jjjj..",
        ".jSSSSj.",
        "jSWSSssj",
        "jSSSssbj",
        "jSSsssbj",
        ".jssbbj.",
        "..jjjjn.",
        "......nn",
        ".......n",
      ],
    },
  },
  ghost: { ramp: rampOf("cream", 0, 1), arms: true, mouth: "o" },
  knight: {
    ramp: rampOf("tomato", 1, 2),
    mouth: "o",
    hat: {
      x: 8,
      y: -6,
      map: [
        "......Yy........",
        "......ym........",
        "......mM........",
        "....55666677....",
        "..556666666677..",
        ".56666656666677.",
        "5666666566666678",
        "5666666566666678",
        "8888888588888889",
        "56.....68.....79",
        "56.....68.....79",
        ".9.....68.....9.",
        ".......98.......",
      ],
    },
    item: {
      x: 1,
      y: -1,
      map: ["..5..", ".567.", ".567.", ".567.", ".567.", ".567.", ".568.", "MmmmM", "..n..", "..n..", ".122."],
    },
  },
  mustache: {
    ramp: rampOf("rust", 1, 2),
    mouth: null,
    face: [
      {
        x: 9,
        y: 10,
        map: [".....kkkk.....", "kk.kkkkkkkk.kk", "kkkkkk..kkkkkk", ".kkkk....kkkk."],
      },
    ],
  },
  nerd: {
    ramp: rampOf("teal", 1, 2),
    face: [
      {
        x: 8,
        y: 4,
        map: [
          "..kkkk....kkkk..",
          ".k....k..k....k.",
          "k......kk......k",
          "k......kk......k",
          "k......kk......k",
          ".k....k..k....k.",
          "..kkkk....kkkk..",
        ],
      },
    ],
  },
  party: {
    ramp: rampOf("grape", 1, 2),
    noCrown: true,
    mouth: "grin",
    hat: {
      x: 11,
      y: -6,
      map: [
        "....YY....",
        "....mm....",
        "....ay....",
        "...yyaa...",
        "...aayyy..",
        "..yyyaaaa.",
        "..aaaayyy.",
        ".yyyyyaaaE",
        ".aaaaaayyM",
      ],
    },
  },
  pirate: {
    ramp: rampOf("tomato", 1, 2),
    hat: {
      x: 4,
      y: -6,
      map: [
        "..........kkkk..........",
        "........kkjjjjkk........",
        "......kkjjjWWjjjkk......",
        "....kkjjjjWkWjjjjjkk....",
        "jkkkjjjjjjjWWjjjjjjjkkkj",
        ".jjjjjjjjWjjjWjjjjjjjjj.",
        "..kkkkkkkkkkkkkkkkkkkk..",
      ],
    },
    face: [
      {
        x: 6,
        y: 1,
        map: [
          "...........kk",
          ".........kk..",
          ".......kk....",
          "...kkkkk.....",
          "..kkkkkk.....",
          "..kjkkkk.....",
          "..kkkkkk.....",
          "...kkkk......",
        ],
      },
    ],
  },
  pool: {
    ramp: rampOf("teal", 0, 1),
    noEyes: true,
    ring: true,
    face: [
      {
        x: 8,
        y: 5,
        map: ["kkkkkkkkkkkkkkkk", "kjikkkkkkkkkjikk", ".kikkk....kkikk.", "..kk........kk.."],
      },
    ],
  },
  queen: {
    ramp: rampOf("coral", 0, 1),
    noCrown: true,
    hat: {
      x: 10,
      y: -5,
      map: ["Y....Y....Y.", "y...yy...yy.", "my..ymy..ym.", "mmyymmmyymmM", "mtmmmPmmmtmM", "MMMMMMMMMMMM"],
    },
  },
  robot: {
    ramp: rampOf("steel", 0, 1),
    mouth: "grin",
    hat: { x: 14, y: -5, map: [".yy.", "ymmy", ".jj.", "..j.", ".jj."] },
    face: [{ x: 5, y: 5, map: ["68..................68", "79..................79", "79..................79", "89..................89"] }],
    seams: true,
  },
  sleepy: {
    ramp: rampOf("coral", 2, 3),
    eyes: "half",
    mouth: "flat",
    coat: { from: 16, ramp: rampOf("teal", 1, 2) },
    hat: {
      x: 8,
      y: -5,
      map: [
        "......eeeeAAe.......",
        "....eeAAAeeeeee.....",
        "...eAAAeeeeeeAAAee..",
        "..AAeeeeeAAAeeeeeEE.",
        "..eeeeAAAeeeeeeeEEmm",
        ".AAAAAAAAAAAAAAAAAmyY",
        ".EEEEEEEEEEEEEEEEE.mM",
      ],
    },
  },
  viking: {
    ramp: [PAL.rust[1], PAL.rust[2], PAL.rust[3], PAL.rust[4]],
    mouth: null,
    hat: {
      x: 4,
      y: -6,
      map: [
        "W......................C",
        "Ww....................wC",
        "ww.......aaeeee.......wC",
        "wc.....aAAeeeeeeE.....cC",
        ".wc...aAeeeeeeeeeE...cC.",
        ".wcc.aAeeeeeeeeeeeE.cCC.",
        "..cCCaeeeeeeeeeeeeECCC..",
        "....aAaaaaAaaaaaAaaE....",
        "....EEEEEEEEEEEEEEEF....",
      ],
    },
    face: [
      {
        x: 8,
        y: 9,
        map: [
          "M..............n",
          "MM............nn",
          "Mnn..UUUUUU..nnq",
          "MnUUUnnnnnnUUUnq",
          ".MnnnnnUUnnnnnq.",
          ".Mnnnnnnnnnnnnq.",
          "..Mnnnnnnnnnnq..",
          "...nnnnnnnnnqq..",
          "....qnnnnnnq....",
          "......qqqq......",
        ],
      },
    ],
  },
  wizard: {
    ramp: rampOf("grape", 0, 1),
    noCrown: true,
    hat: {
      x: 7,
      y: -6,
      map: [
        "..............BD..",
        "............BBD...",
        "..........bBBD....",
        "........bbBBBD....",
        "......bbBBYBBBD...",
        ".....bBBBBBBBBBD..",
        "....bBBBBBBBBBBDD.",
        "DbbBBBBBBBBBBBBBDD",
        ".DDDDDDDDDDDDDDDD.",
      ],
    },
    item: {
      x: 0,
      y: 1,
      map: ["..Y..", ".YyY.", "YyymY", ".ymm.", ".m.m.", "..n..", "..n..", "..n..", "..n..", "..n..", ".122.", "..n.."],
    },
  },
  zombie: {
    ramp: rampOf("leaf", 0, 1),
    arms: true,
    mouth: "o",
    hat: { x: 9, y: -1, map: ["...ooo...", ".oPopoO..", "oPoooOO..", "oooOO....", ".O......."] },
    face: [{ x: 21, y: 5, map: ["h.h", ".h.", "h.h", "...", "h.h", ".h.", "h.h"] }],
  },
};

// ---- extras -----------------------------------------------------------------
const CROWN = ["y..YY..y", "my.yy.ym", "mmyyyymm", "mPmmmmtm", "MMMMMMMM"];
const SPARKLE = [".Y.", "YWY", ".Y."];
const SPARKLE_BIG = ["..Y..", "..Y..", "YYWYY", "..Y..", "..Y.."];
const DROP = [".s.", "sSs", "sss", ".s."];

function disc(g, cx, cy, r, ramp) {
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r + r * 0.8) continue;
      const lit = x + y < -r * 0.6;
      const dark = x + y > r * 0.7;
      set(g, cx + x, cy + y, lit ? ramp[0] : dark ? ramp[2] : ramp[1]);
    }
}
const SMOKE = [PAL.cream[0], PAL.cream[1], PAL.cream[2]];
const POOF = {
  small: [[16, 24, 3], [12, 26, 2], [20, 26, 2]],
  big: [[16, 18, 6], [10, 22, 4], [22, 22, 4], [12, 26, 3], [20, 26, 3], [16, 25, 4]],
  ring: [[6, 22, 2], [26, 22, 2], [9, 27, 2], [23, 27, 2]],
  bits: [[5, 16, 1], [27, 14, 1], [8, 27, 1], [24, 28, 1]],
  break: [[11, 15, 3], [21, 15, 3], [9, 23, 3], [23, 23, 3], [16, 26, 2]],
  wisps: [[8, 10, 1], [24, 9, 1], [6, 20, 1], [26, 21, 1], [16, 6, 1]],
};

// pool float: an elliptical torus with orange/white segments around the
// waist; the back half is drawn behind the body, the front half over it
const RING_ORANGE = [PAL.rust[1], PAL.rust[2], PAL.rust[3]];
const RING_WHITE = [PAL.cream[0], PAL.cream[1], PAL.cream[2]];
function swimRing(g, cy, part) {
  const cx = 16;
  for (let y = cy - 7; y <= cy + 7; y++)
    for (let x = 0; x < N; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if ((dx / 14.5) ** 2 + (dy / 6) ** 2 > 1) continue;
      if ((dx / 9) ** 2 + (dy / 1.8) ** 2 <= 1) continue;
      if ((part === "back") !== dy < 0) continue;
      const seg = Math.floor((Math.atan2(dy / 6, dx / 14.5) + Math.PI) / (Math.PI / 3) + 0.5) % 2;
      const ramp = seg ? RING_WHITE : RING_ORANGE;
      const t = dy < -2 ? 0 : dy > 2.5 ? 2 : 1;
      set(g, x, y, ramp[t]);
    }
}

// ---- frame composition ------------------------------------------------------
function renderFrame(ch, f, accLag) {
  const g = blank();
  const flash = !!f.flash;
  if (!f.hideBody) {
    // tall hats: sink the frame so the hat's top outline (row hatTop-1) stays on the sheet
    const hatTop = BODY[f.body].top + f.dy + accLag + (ch.hat?.y ?? 0);
    if (hatTop < 1) f = { ...f, dy: f.dy + 1 - hatTop };
    const mask = bodyMask(f.body, f.dy, f.sway, f.lift ?? [0, 0, 0], ch.arms ? ARMS : null);
    const T = mask.top;
    const A = T + accLag; // accessories trail the body by up to 1px
    // things behind the body
    if (ch.ring) swimRing(g, 23 + f.dy + Math.max(0, accLag), "back");
    const tone = blank();
    shadeBody(g, tone, mask, ch.ramp);
    if (ch.coat) {
      for (const [x, y] of mask.px.values())
        if (y >= T + ch.coat.from) set(g, x, y, ch.coat.ramp[get(tone, x, y)]);
    }
    if (ch.seams) {
      for (const [x, y] of mask.px.values()) {
        if (y === T + 15 && get(tone, x, y) < 3) set(g, x, y, PAL.steel[3]);
        if (y === T + 16 && get(tone, x, y) < 2) set(g, x, y, PAL.steel[0]);
      }
      [[9, T + 18], [22, T + 18]].forEach(([x, y]) => set(g, x, y, PAL.steel[3]));
    }
    drawFace(g, T, f.eyes === "default" ? ch.eyes ?? "open" : f.eyes, f.mouth === "default" ? (ch.mouth === undefined ? "smile" : ch.mouth) : f.mouth, f.brow === "default" ? ch.brow : f.brow, ch);
    for (const fc of ch.face ?? []) stamp(g, fc.map, fc.x, T + fc.y, ch.ramp);
    if (ch.ring) swimRing(g, 23 + f.dy + Math.max(0, accLag), "front");
    if (ch.hat) stamp(g, ch.hat.map, ch.hat.x, A + ch.hat.y, ch.ramp);
    if (ch.item) stamp(g, ch.item.map, ch.item.x, A + ch.item.y + 6, ch.ramp);
    if (f.crown && !ch.noCrown) {
      const y = Math.max(1, A + (ch.hat ? Math.max(ch.hat.y, -4) : 0) - 5);
      stamp(g, CROWN, 12, y, ch.ramp);
    }
    if (f.drop !== undefined) stamp(g, DROP, 24, T + 2 + f.drop, ch.ramp);
  }
  for (const key of f.poof ?? []) for (const [x, y, r] of POOF[key]) disc(g, x, y, r, SMOKE);
  if (flash) for (let i = 0; i < g.length; i++) if (g[i]) g[i] = PAL.cream[0];
  outline(g);
  for (const [x, y, big] of f.sparkles ?? []) stamp(g, big ? SPARKLE_BIG : SPARKLE, x, y, ch.ramp);
  return g;
}

// frame defaults: normal body, no offset, neutral hem, character's own face
const F = (o) => ({ body: "n", dy: 0, sway: 0, eyes: "default", mouth: "default", brow: "default", ...o });

// ANIMS order = sheet rows; keep in sync with src/lib/pixel/avatarSprites.ts
const ANIMS = {
  idle: [F({}), F({ body: "s1" }), F({ body: "s1", sway: 1 }), F({ sway: -1 })],
  blink: [F({ eyes: "half" }), F({ eyes: "closed" })],
  cheer: [
    F({ body: "s2", eyes: "happy", mouth: "open", brow: null }),
    F({ body: "st", eyes: "happy", mouth: "open", lift: [1, 0, 1], brow: null }),
    F({ dy: -2, eyes: "happy", mouth: "open", sway: 1, lift: [0, 1, 0], brow: null }),
    F({ dy: -1, eyes: "happy", mouth: "open", sway: -1, brow: null }),
    F({ body: "s2", eyes: "happy", mouth: "grin", brow: null }),
    F({ body: "s1", eyes: "happy", mouth: "grin", brow: null }),
  ],
  buzzed: [
    F({ body: "s1", eyes: "wide", mouth: "o", brow: "up" }),
    F({ body: "st", eyes: "wide", mouth: "o", brow: "up", lift: [1, 1, 1] }),
    F({ dy: -1, eyes: "wide", mouth: "o", brow: "up", sway: 1 }),
    F({ body: "s1", eyes: "wide", mouth: "o", brow: "up" }),
  ],
  sad: [
    F({ body: "s1", eyes: "sad", mouth: "frown", brow: "sad", drop: 0 }),
    F({ body: "s1", eyes: "sad", mouth: "frown", brow: "sad", drop: 1, sway: 1 }),
    F({ body: "s1", eyes: "sad", mouth: "wobble", brow: "sad", drop: 2 }),
    F({ body: "s1", eyes: "sad", mouth: "frown", brow: "sad", sway: -1, drop: 3 }),
  ],
  hurt: [
    F({ flash: true, eyes: "x", mouth: "o", brow: null }),
    F({ body: "s2", eyes: "x", mouth: "o", brow: null }),
    F({ body: "s1", eyes: "closed", mouth: "frown", brow: "sad" }),
  ],
  winner: [
    F({ crown: true, eyes: "happy", mouth: "grin", brow: null, sparkles: [[3, 6, true]] }),
    F({ body: "s1", crown: true, eyes: "happy", mouth: "grin", brow: null, sparkles: [[4, 7]] }),
    F({ body: "st", crown: true, eyes: "happy", mouth: "open", brow: null, lift: [1, 0, 1], sparkles: [[25, 9, true]] }),
    F({ dy: -2, crown: true, eyes: "happy", mouth: "open", brow: null, sway: 1, sparkles: [[26, 10]] }),
    F({ dy: -1, crown: true, eyes: "happy", mouth: "open", brow: null, sway: -1, sparkles: [[2, 16, true]] }),
    F({ body: "s1", crown: true, eyes: "happy", mouth: "grin", brow: null, sparkles: [[3, 17]] }),
  ],
  spawn: [
    F({ hideBody: true, poof: ["small"] }),
    F({ hideBody: true, poof: ["big"] }),
    F({ body: "s2", eyes: "closed", poof: ["ring"] }),
    F({ body: "st", eyes: "wide", mouth: "o", poof: ["bits"] }),
    F({}),
  ],
  despawn: [
    F({ body: "s2", eyes: "closed" }),
    F({ body: "st", eyes: "closed", mouth: "o" }),
    F({ hideBody: true, poof: ["big"] }),
    F({ hideBody: true, poof: ["break"] }),
    F({ hideBody: true, poof: ["wisps"] }),
  ],
};
export const ANIM_NAMES = Object.keys(ANIMS);
const LOOPS = new Set(["idle", "sad", "winner"]);
const COLS = Math.max(...Object.values(ANIMS).map((a) => a.length));

function tops(frames) {
  return frames.map((f) => (f.hideBody ? null : BODY[f.body].top + f.dy));
}

function renderSheet(id) {
  const ch = CHARS[id];
  const rows = ANIM_NAMES.map((name) => {
    const frames = ANIMS[name];
    const t = tops(frames);
    return frames.map((f, i) => {
      const prevI = i === 0 ? (LOOPS.has(name) ? frames.length - 1 : 0) : i - 1;
      const lag = t[i] === null || t[prevI] === null ? 0 : Math.max(-1, Math.min(1, t[prevI] - t[i]));
      return renderFrame(ch, f, lag);
    });
  });
  return rows;
}

// ---- PNG output -------------------------------------------------------------
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
function sheetBuffer(rows, cols, scale = 1, bg = null) {
  const W = cols * N * scale;
  const H = rows.length * N * scale;
  const buf = Buffer.alloc(W * H * 4);
  if (bg) for (let i = 0; i < W * H; i++) buf.set([...hex(bg), 255], i * 4);
  rows.forEach((row, r) =>
    row.forEach((g, c) => {
      if (!g) return;
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const col = g[y * N + x];
          if (!col) continue;
          for (let sy = 0; sy < scale; sy++)
            for (let sx = 0; sx < scale; sx++) {
              const X = (c * N + x) * scale + sx;
              const Y = (r * N + y) * scale + sy;
              buf.set([...hex(col), 255], (Y * W + X) * 4);
            }
        }
    })
  );
  return sharp(buf, { raw: { width: W, height: H, channels: 4 } }).png();
}

// ---- self-checks --------------------------------------------------------------
const PALETTE = new Set(Object.values(PAL).flat());
function check(id, rows) {
  rows.flat().forEach((g, i) =>
    g.forEach((c, j) => {
      if (c && !PALETTE.has(c)) throw new Error(`${id} frame ${i} px ${j}: ${c} not in palette`);
    })
  );
  // only outline may touch row 0; art there means its top outline was clipped
  rows.flat().forEach((g, i) => {
    if (g.slice(0, N).some((c) => c && c !== OUTLINE)) throw new Error(`${id} frame ${i} clips the top edge`);
  });
}
function checkMeta() {
  const ts = fs.readFileSync(path.join(ROOT, "src/lib/pixel/avatarSprites.ts"), "utf8");
  ANIM_NAMES.forEach((name, row) => {
    const m = ts.match(new RegExp(`${name}:\\s*{\\s*row:\\s*(\\d+),\\s*frames:\\s*(\\d+)`));
    if (!m || +m[1] !== row || +m[2] !== ANIMS[name].length)
      throw new Error(`avatarSprites.ts out of sync for ${name}`);
  });
}

// ---- main -------------------------------------------------------------------
const outDir = path.join(ROOT, "public/sprites/avatars");
fs.mkdirSync(outDir, { recursive: true });
checkMeta();
const ids = Object.keys(CHARS).sort();
const sheets = {};
for (const id of ids) {
  const rows = renderSheet(id);
  check(id, rows);
  sheets[id] = rows;
  await sheetBuffer(rows, COLS).toFile(path.join(outDir, `${id}.png`));
}

// contact sheet: every idle frame 0 at 4x, then one full sheet at 4x
const featured = process.env.FEATURE || "viking";
const PREVIEW_BG = "#231e33";
const S = 4;
const idleRow = ids.map((id) => sheets[id][0][0]);
const perRow = 10;
const grid = [];
for (let i = 0; i < idleRow.length; i += perRow) grid.push(idleRow.slice(i, i + perRow));
const top = await sheetBuffer(grid, perRow, S, PREVIEW_BG).toBuffer();
const sheet = await sheetBuffer(sheets[featured], COLS, S, "#191624").toBuffer();
const W = perRow * N * S;
const topH = grid.length * N * S;
const sheetH = ANIM_NAMES.length * N * S;
fs.mkdirSync(path.join(ROOT, "docs/pixel-art"), { recursive: true });
await sharp({ create: { width: W, height: topH + 16 + sheetH, channels: 4, background: "#120f1c" } })
  .composite([
    { input: top, left: 0, top: 0 },
    { input: sheet, left: 0, top: topH + 16 },
  ])
  .png()
  .toFile(path.join(ROOT, "docs/pixel-art/sprites-preview.png"));
console.log(`wrote ${ids.length} sheets (${COLS}x${ANIM_NAMES.length} cells) + preview`);

// dev aid: DETAIL=/abs/out.png writes every idle frame 0 at 8x, 5 per row
if (process.env.DETAIL) {
  const rowsD = [];
  for (let i = 0; i < ids.length; i += 5) rowsD.push(ids.slice(i, i + 5).map((id) => sheets[id][+(process.env.ROW || 0)][+(process.env.COL || 0)]));
  await sheetBuffer(rowsD, 5, 8, PREVIEW_BG).toFile(process.env.DETAIL);
}
if (process.env.SHEETS) {
  const list = process.env.SHEETS.split(",");
  const rowsS = ANIM_NAMES.map((_, r) => list.flatMap((id) => [...sheets[id][r], ...Array(COLS - sheets[id][r].length).fill(null)]));
  await sheetBuffer(rowsS, COLS * list.length, 3, PREVIEW_BG).toFile(process.env.SHEETS_OUT);
}
