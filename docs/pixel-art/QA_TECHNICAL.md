# Pixel-art overhaul: technical QA

Branch `feature/pixel-art-overhaul` @ `650431c`, diffed against `tutorials-all-games`
(12 commits, 206 files, +7372/-925). Reviewer did not build any of it. Date 2026-12-06.

## Results

| Check | Result | Notes |
|---|---|---|
| `npx tsc --noEmit` | PASS | exit 0, no output |
| `npm run lint` (HEAD) | 3 errors, 2 warnings | all pre-existing: `PlayerScreen.tsx:42` set-state-in-effect (base line 40), `useRoomState.ts:19,21` purity/memoization; warnings in `useVirtualHostDriver.ts:562`, `rateLimit.ts:14` |
| lint on base (`tutorials-all-games` worktree) | 13 errors, 2 warnings | branch **removes 10 errors** (Confetti `Math.random` in render x5, WyrViews static-components x4, HostController set-state-in-effect x1) and adds none |
| Tests `node --import jiti/register --test src/**/*.test.ts` | PASS 19/19 | 5 files incl. new `pixel/fx/engine.test.ts` (4 tests). Plain `node --test` fails 2 files (`store.test.ts`, `gameContent.test.ts`) on extensionless imports; pre-existing, both files say to run with `--import jiti/register` |
| `npm run build` | PASS | compiled in 9.0s, 51/51 static pages; ran alongside the dev server without collision |
| Engine/API/DB/realtime diff | none | only `src/lib/pixel/avatarSprites.ts` (new) under `src/lib`; nothing in `src/lib/game`, `src/app/api`, `src/hooks`, `supabase/`, constants, types or tutorial scripts |
| FPS `/dev/pixel?section=fx`, idle | 57.7 | 1200x650, DPR 2, 10 CSS animations (3 running) |
| FPS `/dev/pixel` FX stress (6 presets x5 in 4s, ~400-particle cap) | 39.2, worst frame 66ms | dev build, shared browser; see caveat |
| FX rAF loop when idle | stops | 196 `tick` frames during the burst, **0** in the 2s after particles died; owned canvas removed |
| FPS tutorial `buzz_trivia` (AI host) | 31-35 during load, then 60.5 | first ~16s overlapped the other QA agent's 4 tutorial tabs + first-compile; with `.env` hidden there was no difference (60.3 vs 60.5), so the backdrop is not the cost |
| FPS tutorial `wyr` | 57.8-60.3 (FX beat 58.0) | 14-20 animations |
| FPS tutorial `hol` | 55.3-59.0 (FX beat 56.3) | 8-19 animations; 6 shake mutations + 3 hit-stops seen, page never scrollable at 1200x650 |
| CSS animations (`document.getAnimations()`) | 8-22 per screen | env layers use transform/opacity only; sprites step `background-position` (repaints only on step) |
| Reduced motion (`/dev/pixel` + `ttal` tutorial) | PASS with one gap | 0 engine ticks, 0 shake/hit-stop mutations, 0 flash overlays on the FX page, env animations none; idle sprites `animation: none`. Gap: one-shot+`then` sprites still carry an animation (see L3) |
| Console errors | 0 from the overhaul | `hol` tutorial: 7x 404 for `/tutorials/hol/virtual/*.mp3`; those clips never existed on base either (pre-existing, not this branch) |
| Sprite/backdrop requests | 0 non-200 | 20-24 sprite requests per tutorial, ~6 KB transferred (cached); all 27 backdrop paths in `scenes.gen.ts` and all 20 avatar sheets + `default.png` exist |
| Asset sizes | `public/sprites` 476 KB (avatars 160 KB, env 316 KB, 99 files) | old `public/avatars` (1.0 MB) is now unreferenced, see L6 |

Caveat: all FPS numbers come from the Next dev server (unminified React, dev checks) in a
Playwright Chrome that another QA agent was driving at the same time with several
tutorial tabs open. Treat them as a lower bound; a production build will do better.

## Regression review summary

- Gameplay paths are intact. Every `act(...)`/`sendAction` call, `disabled` condition and
  submit handler is still there; the only handler changes wrap the original call with an FX
  call first (`fx.at(e.currentTarget, "dust"); void submit()`, `guess(id, el)`,
  `invest(val, el)`), and FX calls are no-ops on the server or under reduced motion.
- Keys: `BuzzedView` is now keyed per buzz (`playerId-attempt`) in place of the old
  `shakeKey` remount of the whole stage wrapper, so behaviour matches and less remounts.
  `RoundStart`, `PixelSprite` and `AutoAdvanceWait` keys hold no user input. No
  input/textarea is under a changing key.
- `HostController` `AutoAdvanceWait`: `setSecondsLeft(total)` was taken out of the effect
  and replaced with `key={session.state}`. Same countdown behaviour (the component remounts
  on every state change and `total` only depends on `state`). This is a lint fix, not a visual
  change, but it is harmless.
- Effects vs the 5s poll: every new FX effect is keyed on primitives (`beatKey`, `topKey`,
  `submittedKey`, `wrongAt`, `verdict`, joined id strings) or guarded (`playedPhase` in TTAL),
  so an object-identity refetch does not refire them. All timers/intervals are cleared on
  unmount. `fx.ambient` is stopped in cleanup (GameOver stars, `PixelConfetti`).
- Hooks order: new hooks sit above the early `return null`s (`BuzzedView`, `TankRevealView`,
  `GameOverView`); rules-of-hooks lint is clean.
- FX engine: fixed 400-particle pool with no allocation after construction, dt clamped to
  50ms, loop stops at idle, resize listener added/removed with the canvas, StrictMode
  attach/detach/attach is safe. The canvas is deliberately low-res (`innerWidth/scale`) and
  upscaled with `image-rendering: pixelated`, so DPR does not apply.
- Dialog/Select portal wrapper: a block `div.pixel` (or `display: contents`) around portal
  content. `.pixel.pixel` only sets variables/font, so there are no layout side effects;
  `pixelRoot()` still finds the page `<main>` first (document order).
- Buzz button: `motion.button whileTap` became a plain `button` with `:active` CSS, and
  focus-visible rings are defined in `ui.css:376-381`.

## Issues (by priority)

| # | Sev | Where | Problem | Fix |
|---|---|---|---|---|
| M1 | Medium (a11y) | `PlayerScreen.tsx:127,160,205`, `JoinFlow.tsx:131,155,184,194,208,233,255`, `MainScreen.tsx` (12x), `TutorialPlayer.tsx` (2x), `TtalPlayerViews.tsx` (4x) | 29 labels/controls dropped from 10-12px to `text-[8px]` (Press Start 2P). On phones, "leave room"/"leave game" are 8px at 40-50% opacity, and the join-form `<label>`s plus the "log in" link are 8px. Contrast and legibility fall below WCAG guidance and the tap targets shrink. The TV "room code"/"music" labels are hard to read from a couch. | Use 12px (1.5x the font's grid) or more for interactive text and form labels, drop the `opacity-40/50` on the leave buttons (use `--cream-muted`), and give the leave buttons `min-h-11 px-3`. Keep 8px for decorative captions only. |
| L1 | Low | `pixel/fx/fx.ts:44-58` (`shake` on `pixelRoot()` = `<main class="pixel">`) | Shake writes `transform` on `<main>`. For those 200ms `<main>` becomes the containing block for its `position: fixed` children (`.env` backdrop, FX canvas, `ScreenTransition` canvas, `CaptionBar`) and a stacking context (`.env` has `z-index:-1`). If the page is ever scrolled (TV with zoomed text, long scoreboard), the backdrop, particles and caption jump to `<main>`'s origin during the shake. It did not trigger in testing because the page never scrolled at 1200x650. | Shake the content wrapper (the `relative z-10 flex-1` div in `MainScreen`) instead of `<main>`, e.g. tag it `data-shake-root` and use that as the default target. Use the same element for `hitStop` if the backdrop should keep moving. |
| L2 | Low (a11y) | `pixel/fx/PixelCounter.tsx:31` | `role="img"` with `aria-label={value}` on a score makes screen readers say "1200, image" and drops the inline text semantics. Before the branch, scores were plain text. | Drop `role="img"`. Put a visually-hidden `<span className="sr-only">{value}</span>` next to the `aria-hidden` digits instead, or use `aria-live="off"` text. |
| L3 | Low | `styles/pixel/sprites.css:24` vs `:39-43` | The reduced-motion rule `.px-sprite[data-play] { animation: none }` (0,2,0) loses to `.px-sprite[data-play][data-then]` (0,3,0). Buzzed/cheer sprites keep `px-sprite-a, px-sprite-b`, and the global reduce rule (0.01ms) then snaps them to the last frame of the `then` loop rather than the state's key frame (docs/PIXEL_ART.md §8). This is visually static, so not a motion hazard. | In the reduce block, use `.px-sprite[data-play], .px-sprite[data-play][data-then] { animation: none; }` (or `!important`). |
| L4 | Low | `screens/NumViews.tsx:47-49` (`useLockInSparkle`) | `classList.remove/add("px-bounce")` imperatively edits a React-owned `className`. A re-render that changes that element's className drops the class mid-bounce. Cosmetic only. | Restart the animation with `el.animate(...)`/`getAnimations()` or a `data-bounce` attribute toggle, not the class. |
| L5 | Low (perf) | `app/layout.tsx` | `Pixelify_Sans` (3 weights) and `Press_Start_2P` are loaded on the root layout, so every marketing/dashboard route preloads two extra font families it never uses. | Move the pixel fonts into the game route layouts (`/screen`, `/play`, `/join`, `/dev`), or set `preload: false` on them. |
| L6 | Low (cleanup) | `public/avatars/` (1.0 MB), `next.config.ts` `localPatterns /avatars/**?v=4`, `lib/constants.ts:3` comment | The illustrated avatar PNGs are no longer referenced from `src`; the config pattern and comment are stale. | Delete `public/avatars` (check external links/OG images first), update the comment and remove the `localPatterns` entry. |
| L7 | Info | `PlayerScreen.tsx` wrong-answer view `px-shake` | The art bible says "never on phones" for screen shake. This is an element shake of the mascot/stamp, not the screen, and it is disabled under reduced motion. | Acceptable; note it in PIXEL_ART.md §8 so it isn't "fixed" later. |
| L8 | Info, pre-existing | `public/tutorials/hol/` missing | The HOL tutorial 404s on all 7 voice clips. Not caused by this branch. | `node --env-file=.env.local scripts/gen-tutorial-voice.ts --game=hol`. |
| L9 | Info, pre-existing | `src/lib/store.test.ts`, `src/lib/ai/gameContent.test.ts` | These fail under plain `node --test` (extensionless imports). | Add an `npm test` script: `node --import jiti/register --test 'src/**/*.test.ts'`. |

No blocker and no high-severity issue was found. Nothing in the diff changes engine
state, scoring, API payloads, realtime subscriptions or data shapes.
