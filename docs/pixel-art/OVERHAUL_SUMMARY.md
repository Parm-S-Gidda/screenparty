# Pixel-Art Overhaul: Summary

Branch: `feature/pixel-art-overhaul`, cut from `tutorials-all-games` and not merged.
The in-game screens (host big screen `/screen`, phone `/play`, `/join`, tutorials)
now wear a 16-bit pixel-art skin scoped under `.pixel`. Marketing, dashboard,
setup and store pages keep the cartoon theme.

Visuals only. Nothing changed under `src/lib/game`, `src/app/api`, `src/hooks`,
`supabase/`, constants, types or tutorial scripts.

## Where things are

| What | Where |
|---|---|
| Design system (palette, grid, type, motion, FX, environments) | `docs/PIXEL_ART.md` |
| Live kit of sprites, UI, FX and backdrops | `/dev/pixel?section=sprites\|ui\|fx\|backdrops` (dev only) |
| Avatar sprite sheets (20 characters + default, 9 animations, 32x32) | `public/sprites/avatars/*.png`, metadata `src/lib/pixel/avatarSprites.ts`, generator `scripts/pixel/gen-avatars.mjs` |
| Environments (lobby, podium + one per game, parallax layers + animated props) | `public/sprites/env/**`, `src/components/pixel/backdrops/`, generator `scripts/pixel/gen-backdrops.mjs` |
| Sprite playback | `src/components/cartoon/Mascot.tsx` (same API as before), `src/components/pixel/PixelSprite.tsx`, `src/styles/pixel/sprites.css` |
| VFX system (pooled canvas particles, presets, shake, hit-stop, flash, afterimage, transitions, rolling counters) | `src/components/pixel/fx/` (API in its `README.md`), `src/styles/pixel/fx.css` |
| UI skin (tokens, notched frames, buttons, bars, inputs, stepped anims) | `src/styles/pixel/ui.css`, game-specific utilities in `src/styles/pixel/games.css` |
| Pixel icons | `src/components/pixel/icons.tsx` |
| Before/after screenshots | `docs/pixel-art/before/`, `docs/pixel-art/after/` |
| QA reports | `QA_VISUAL.md` (round 1), `QA_VISUAL_ROUND2.md`, `QA_TECHNICAL.md` |
| Tools research | `TOOLS_RESEARCH.md` |

Regenerate art with `node scripts/pixel/gen-avatars.mjs` or
`node scripts/pixel/gen-backdrops.mjs`. Both fail on any colour outside the palette.
After changing the sheets, bump `SHEET_VERSION` in `avatarSprites.ts`.

## Shared changes (every game)
- **Type:** Pixelify Sans for display and body text, Press Start 2P for scores, timers and short stamps. Ligatures are off. Sizes have minimums for TV viewing.
- **Frames:** notched pixel frames with a bevel and a hard drop shadow. No rounded corners, blur or rotation inside `.pixel`.
- **Timer and counters:** the timer is a segmented bar with one block per second (it drops a block on every tick), turns tomato and blinks in the last 5s. It shows on the main screen only, not on phones. Scores roll digit by digit.
- **Avatars:** pixel ghost-blob sprites with idle and random blinks, plus cheer, buzzed, sad, hurt, winner, spawn and despawn. They are drawn at whole multiples of 32px, at least 3x on the big screen.
- **Lobby:** players spawn in with a smoke poof and despawn when they leave.
- **Transitions:** phase changes use a stepped pixel dissolve or iris wipe, except a trivia question, which pops in with its timer (no wipe). Verdict pop-ups (BUZZ!, Correct!, Wrong!, Time's up!) take over the whole main screen over a plain dark dim: bounce in, hold about a second, then collapse before the answer reveal.
- **Backdrops:** each game has its own place, scaled by a whole-number factor and kept calm behind the content column.

## Per game

| Game | Environment | Added game-feel effects |
|---|---|---|
| Fact Frenzy | neon studio: truss towers, bulb chase, ON AIR sign, stepped spotlights | phones show a gold/silver/bronze medal with your buzz place, or OUT after a miss. buzz: hit-stop, impact flash and speed lines on the buzzer's stand, afterimage. Correct: burst and sparkle, cheer. Wrong: smoke, small shake, sad. Steals: smoke on the player who missed |
| Two Truths and a Lie (+ two lies) | foggy alley, flickering lamp, cat | lie unveil inside the existing timed beat sequence: hit-stop, flash and burst on the lie card, dust on the decoys. TRUE/FALSE tiles. Ready players sparkle |
| Would You Rather | crossroads, dusk/night split sky | majority reveal: shockwave and confetti from the winning side, dust on a tie. Opaque dim on the losing side. Phone lock-in pop |
| Most Likely To | forest campfire, fireflies | top pick: hit-stop, burst, shockwave, spotlight sparkle, 96px cheering hero |
| Higher or Lower | mountains, drifting clouds, flag | value rolls up, arrow slam, hit-stop and shockwave. Right voters cheer, wrong voters puff smoke |
| Number Crunch | console window on a starfield, CRTs | rows land one after another. Bullseye: hit-stop, flash, shockwave and burst. Miss: smoke |
| Guess the Player | night market, swaying lanterns | author unmask: hit-stop, flash and burst. Each guesser cheers or goes sad |
| Tank | underwater reef, light rays, bubbles, fish | sharks pop in one by one with sparkle or smoke. A fully funded pitch gets confetti. Points roll up |
| Charades | theatre stage, curtains, footlights | correct guess: burst and shockwave, teleport and afterimage on the actor. Points roll up |
| Join / lobby / podium | rooftop city with SCREEN PARTY marquee, searchlights on the podium | pixel avatar picker. Spawn and despawn. Winner flash, burst, star ambience |

## Tools and third-party assets
- No new npm dependencies. Art is generated from pixel maps in code with `sharp`, which ships with Next.js.
- Fonts: Pixelify Sans and Press Start 2P (both SIL OFL 1.1), loaded through `next/font/google` and self-hosted. They are not preloaded on marketing pages.
- No third-party art, no paid tools, no API keys. PixelLab, Aseprite MCP and Claude-PXL were researched and not used (see `TOOLS_RESEARCH.md`).

## Test and performance results (see `QA_TECHNICAL.md`)
- **Types:** `npx tsc --noEmit` is clean.
- **Lint:** `npm run lint` shows 3 errors. All were already on the base branch, which has 13; this branch fixes 10 and adds none.
- **Tests:** 19/19 pass with `node --import jiti/register --test` across the five test files, including the new FX engine self-check.
- **Build:** `npm run build` passes.
- **Frame rate** (dev server, a lower bound): 55 to 60 fps in tutorials. A 400-particle stress test runs at about 39 fps. The particle loop stops when idle.
- **Assets:** sprites are 160 KB and environments 328 KB.
- **Reduced motion:** sprites hold a key frame. Particles, shake, hit-stop and parallax drift are off.

## Known limitations
- Backdrops match the UI's 4px art pixel only at 1280 wide. They use 5x at 1600 and 6x at 1920, because there is one 320x180 art size and whole-number scaling.
- Pixelify Sans capitals misread in places, so in-game Pixelify text is never uppercased. Its lowercase `c` still reads a little like `o` at small sizes.
- `hitStop` freezes CSS animations and particles but not Framer Motion tweens.
- Checked only through the tutorial preview, which renders the real screens with fake state. A live multi-device room was not played end to end.
- Tutorial voice clips for hol, gtp, tank and charades return 404. They were missing before this branch; generate them with `scripts/gen-tutorial-voice.ts`.
- `public/avatars/*.png` (the old art) is no longer referenced from the game but is kept, as is the `next.config.ts` image pattern for it.
- Minor items left from visual QA round 2 (`QA_VISUAL_ROUND2.md`):
  - Some springs remain inside views: Podium, Scoreboard, CaptionBar, TTAL voters.
  - Chef and pirate are both red.
  - The phone caption bubble can overlap content.
  - A few `opacity-70` status lines and the `saturate-50` waiting sprite remain.
  - The Two Truths and a Lie tutorial payoff only holds for about 1s.
  - Low-contrast text: the Most Likely To and Charades headings on mustard.
  - Small backdrop touch-ups: the WYR sign post, Tank coral near the caption, the Number Crunch planet ring.
- `next/font/google` downloads the fonts at build time, so a build on a flaky network can fail once and pass when re-run.
