# ScreenParty Pixel Art Design System

The in-game screens (host big screen `/screen`, phone `/play`, tutorials
`/dev/tutorial`) wear a 16-bit pixel-art skin, scoped under the `.pixel`
class (which sits inside `.stage`). Dashboard, marketing, setup and store pages
keep the cartoon theme. Everything here is authored as pixel art at a native
resolution and scaled by **whole numbers only** with nearest-neighbour
sampling. No pixel filters over high-res art, no blur, no anti-aliasing.

## 1. Pixel grid

| Thing | Native art size | Display scale |
|---|---|---|
| Avatar sprites | 32 x 32 frame | 1x (sm 32), 2x (md 64), 3x (lg 96), 4x (xl 128) |
| Icons / UI glyphs | 16 x 16 (8 x 8 for tiny) | 2x-4x |
| Backdrop layers | 480 x 270 canvas = 320 x 180 **safe core** + 80 / 45 art px **bleed** per side | largest WHOLE-number scale at which the core fits inside the viewport (contain: 4x at 1280x800-1536x864, 5x at 1680x1050, 6x at 1920x1080, 3x at 1024x768), raised only if the canvas would not cover (portrait phones/tablets, 32:9: core cropped around its centre). Core centred on whole px, bleed fills the rest; `image-rendering: pixelated`; see env.css |
| Particles | 1-4 art px squares | snapped to the art-pixel grid |

- One **art pixel** in UI chrome = `--px` CSS pixels: `4px` on the big screen
  (>= 1024px wide), `3px` on tablets, `2px` on phones. Borders, offsets,
  shadows, notches are multiples of `--px`.
- `image-rendering: pixelated` on every sprite/backdrop. Canvas contexts set
  `imageSmoothingEnabled = false` and draw at integer coordinates.
- No `border-radius` anywhere inside `.pixel`. Corners are stepped (notched)
  by one art pixel.

## 2. Palette (`--p-*` tokens)

A 50-colour master palette built from the existing brand colours, each hue a
ramp from highlight to deep shadow. Sprites, backdrops, UI and FX use ONLY
these colours (backdrops may also use the night ramp with alpha for fog).

| Ramp | 1 highlight | 2 light | 3 base | 4 shadow | 5 deep |
|---|---|---|---|---|---|
| ink (outline/night) | `#5c5478` | `#3f3858` | `#2b2540` | `#1a1626` | `#0e0b16` |
| cream | `#fffaf0` | `#f5ecd4` | `#d9c9a3` | `#a8946c` | `#6b5a3e` |
| mustard | `#fff2a8` | `#f7c843` | `#f0b429` | `#c98a17` | `#8a5a12` |
| tomato | `#ffa08a` | `#f26b55` | `#e2493b` | `#a8302a` | `#6e1f22` |
| teal | `#9ff0e0` | `#5fd0c2` | `#2fa8a0` | `#1d7470` | `#134a4c` |
| coral | `#ffd0d6` | `#ffa3b0` | `#ee7c8e` | `#b8506a` | `#7a2e48` |
| grape | `#c9b6f0` | `#a98fd6` | `#6f5aa0` | `#4a3b75` | `#2e2450` |
| leaf | `#d8f59a` | `#b6e36a` | `#76b041` | `#4a7a2a` | `#2c4d1c` |
| sky | `#d4efff` | `#a8dcff` | `#5aa9e6` | `#3570b0` | `#24467a` |
| rust (orange; shadows lean tomato/grape) | `#ffcf8a` | `#ffa04d` | `#f27a2e` | `#c4512a` | `#7e2f2e` |
| steel (cool grey, blue-violet lean) | `#e6e8f2` | `#b9bdd0` | `#8a8fa8` | `#5d6180` | `#3a3c56` |

Night backgrounds: `#120f1c` (deepest), `#191624` (stage), `#231e33`.

Rules: max 4 tones per material (highlight, base, shadow, deep). Colour shifts
hue as it darkens (shadows lean purple via the grape/ink ramps, highlights lean
warm). Pure black and pure white are never used.

## 3. Lighting, shading, outlines

- Single light source **top-left**. Highlights on top-left edges, shadow on
  bottom-right, one-pixel rim of `ink-1` on the bottom-right silhouette edge of
  large shapes where it reads.
- **Outline**: 1 art px `ink-4` (`#1a1626`) around every sprite silhouette.
  Interior lines use the darker tone of the local material (selective
  outlining), not black.
- No pillow shading (shading from the edges inward). Shade by form.
- Dithering: only in backdrops (sky gradients, fog), 2x2 ordered checker,
  never on characters or UI.
- No orphan pixels, no jaggies on curves: curve segments step 1-2-3 or 3-2-1,
  never 1-3-1.

## 4. Characters (the 20 avatars)

All avatars share one silhouette: a **ghost-blob bust** (round head flowing
into a wavy-hem body), like the original illustrated heads, so the cast reads
as a family. 32 x 32 frame, body occupies ~22 x 24 px, feet/hem at row 29,
leaving headroom for hats and squash/stretch.

- Eyes: 2 x 3 px whites with 1 px `ink-4` pupils, always on the same rows so
  expressions swap cleanly. Mouth on row 18-20.
- Identity comes from colour (body ramp) + one strong accessory/feature from
  the original art (viking: teal horned helmet + brown beard; ghost: cream
  sheet with "O" mouth; wizard: grape hat with stars; etc.).
- Animations (rows of the sheet, see `src/lib/pixel/avatarSprites.ts`):
  `idle` (4f, breathe: 1 px squash, hem wave), `blink` (2f, played randomly
  over idle), `cheer` (6f: anticipation squash, stretch jump, apex, land
  squash, settle), `buzzed` (4f: surprised wide eyes, quick hop), `sad`
  (4f: droop, eyes down, sweat drop), `hurt` (3f: flash white, squash,
  recover), `winner` (6f: bounce with crown, sparkle), `spawn` (5f: poof
  smoke to body), `despawn` (5f: body to poof). Walk/attack/directional sets
  don't apply (no avatar moves through a world in these games).
- Frame timing: 8 fps idle (125ms), 12 fps actions (83ms). Steps, never
  tweened between frames.

### The Virtual Host (Parm)

The AI host appears on screen as Parm: a 64 x 64 bust (navy suit, red tie,
glasses, short middle-parted hair with faded sides, a lined-up beard fading
into the sideburns, ear stud), drawn by
`scripts/pixel/gen-host.mjs` into `public/sprites/host/parm.png` (preview
`docs/pixel-art/host-preview.png`). Rows are moods (neutral, happy, excited,
surprised, sad, smirk), columns are mouth shapes (rest, small, wide, o, ee)
plus a blink; the layout lives in `src/lib/pixel/hostSprite.ts`. Skin uses a
sprite-only `skin` ramp (`#e9b98f #c98d64 #a86a4b #7c4838 #53302e`), not a
`--p-*` token. `HostSprite` picks the row from the line's host moment or
tutorial step (`hostMood`) and steps the mouth through the caption text
(`textVisemes`); `CaptionBar` puts him bottom-left with the bubble's tail at
his mouth, shown at 2x / 3x (lg).

## 5. Typography

All OFL-licensed Google Fonts via `next/font/google`:

| Role | Font | Use |
|---|---|---|
| `--font-display` | **Pixelify Sans** 700 | titles, round banners, big words |
| `--font-hand` (body) | **Pixelify Sans** 400/500 | questions, statements, body copy |
| `--font-score` | **Press Start 2P** | scores, timers, room code, short labels (caps) |

Press Start 2P only for short strings (<= ~24 chars); it is too wide for
prose. Sizes snap to multiples of 8px for Press Start 2P (8/16/24/32/48/64).
Text gets a 1 art px hard drop shadow (`ink-4`), never a blur shadow.

## 6. UI components (`.pixel` utilities in `src/styles/pixel/ui.css`)

- **Panel**: cream fill, 1 art px `ink-4` border with notched corners, 1 art px
  inner highlight (cream-1) top-left and shadow (cream-3) bottom-right, hard
  drop shadow `--px` x `--px` of `ink-5`.
- **Button**: chunky 9-slice look, 2 art px bottom "lip" in the shadow tone.
  Hover: lift 1 art px + brighten. Active: press down to the lip (the lip
  disappears), 60ms. Focus: 1 art px mustard ring outside the outline
  (stepped, not a blur ring).
- **Bars** (timer, progress, health): segmented, 1 art px gaps, fill colour
  steps mustard -> tomato under 25%, flashing at 2 fps in the last 5s.
- **Stamp / badges / nameplates / chips**: same notched frame, solid fills.
- Inputs: inset frame (shadow top-left, highlight bottom-right).

## 7. Motion and game feel

- Snappy: anticipation 1-2 frames, action, hold, recover. UI transitions use
  `steps()` where the pixel look matters (entrance pops: 4 steps, 160ms).
- Hit-stop: freeze 60-90ms on big moments (correct answer, buzz-in, reveal).
- Screen shake: max 2 art px, 200ms, only on big screen, never on phones'
  controls.
- Score counters roll digit by digit (stepped), not smooth tweens.
- Staggered entrances: 60ms per item.
- `prefers-reduced-motion: reduce`: sprites hold frame 0 of the state (or
  the state's key frame), particles off except a static flash, no shake, no
  hit-stop, no parallax drift.

## 8. Visual effects (`src/components/pixel/fx/`)

One pooled canvas particle system (pixel-snapped, palette-only colours,
`imageSmoothingEnabled=false`, rAF loop that stops when idle) plus CSS sprite
FX. Presets: `burst`, `sparkle`, `smoke`, `dust`, `confetti`, `shockwave`,
`speedLines`, `afterimage`, `impactFlash`, `teleport`, `spawnPoof`,
`embers/fireflies/stars` (ambient). Max 400 live particles, capped per preset.
Screen transitions: pixel-dissolve / iris wipe in 8 steps.

## 9. Environments (`src/components/pixel/backdrops/`)

Each game has its own pixel-art place, drawn as 3-4 parallax layers at
480 x 270 + animated elements, sharing the palette and the night-sky top.
Every framing or focal prop (curtains, pillars, monitors, cliffs, lantern
strings, signs) sits inside the 320 x 180 safe core, which is always shown
whole on landscape screens; the bleed only continues sky (up), ground or floor
(down) and side scenery (left/right) and may be cropped. Scene code in
`gen-backdrops.mjs` draws in core coordinates (x -80..400, y -45..225), and
the contact sheet marks the core with corner ticks:

| Game | Place |
|---|---|
| Lobby / podium | rooftop over a pixel city at night, marquee sign |
| Fact Frenzy (`buzz_trivia`) | neon game-show studio, bulb marquee, spotlights |
| Two Truths and a Lie (`ttal`) | foggy detective alley, flickering street lamp |
| Would You Rather (`wyr`) | crossroads under a split dusk sky, signpost |
| Most Likely To (`mlt`) | forest campfire, fireflies |
| Higher or Lower (`hol`) | mountain peaks, drifting clouds |
| Number Crunch (`num`) | retro computer lab / starfield console |
| Guess the Price (`gtp`) | night market stalls, hanging lanterns |
| Tank (`tank`) | underwater reef, light rays, bubbles |
| Charades (`charades`) | theatre stage, red curtains, footlights |

Backdrops sit behind content at low contrast (content panels must keep
WCAG AA text contrast on their own fills). Ambient animation is slow and
subtle; nothing flashes faster than 3 Hz.

## 10. Assets and licensing

All sprites, tiles and backdrops are original, generated from code in
`scripts/pixel/` (pixel maps in source, emitted as PNG with `sharp`, already
a Next.js dependency). Regenerate with `node scripts/pixel/<script>.mjs`.
Fonts are SIL Open Font License. No third-party art is used.
