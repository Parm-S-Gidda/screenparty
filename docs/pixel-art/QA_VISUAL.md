# Visual QA: pixel-art overhaul (branch feature/pixel-art-overhaul)

Reviewer: independent visual QA / art director pass, 2026-12-06.
Method: `/dev/tutorial?game=<type>&mode=virtual` at 1600x900, "Play AI host tutorial", screenshots at 3s / 12s / 25s
(`after/<type>-1/2/3.png`, matching `before/`), plus extra moments at 40s and 55s (`<type>-x40/x55.png`), fast captures around
phase changes (`fxseq-buzz-*.png`), `mode=self` (buzz_trivia, hol), `teams=1` (buzz_trivia, wyr), `variation=two_lies` (ttal),
390x844 phone (`<type>-phone*.png`), `/join` at 1600 and 390, `/dev/pixel` full page plus FX buttons (`fx-*.png`).
Also ran a DOM audit (computed styles inside `.pixel`) for border-radius, blur shadows, filters, rotation, emoji,
non-pixelated images and Press Start 2P sizes.

Capture note: the first pass ran 3 tabs in parallel and background tabs froze framer-motion entrances at opacity 0 (empty
`hol-2`, ghosted `wyr-2`). Everything in `after/` was re-shot one tab at a time in the foreground, so those blanks are not
product bugs.

## Overall verdict

Compared with the before set, it's a big step up. The flat cartoon screens now have a real world behind them. Sprites are
crisp (nearest-neighbour, no blur anywhere), the 20-avatar cast reads as one family, the segmented timer bars, notched panels,
pixel icons and stamps are consistent, and the DOM audit found **zero** border-radius, blur shadows, blur filters or emoji
inside `.pixel`. Console is clean apart from missing tutorial mp3s and the AudioContext autoplay warning.

It still does not read as a "polished indie game". The tells are:

1. **Mixed pixel density ("mixels")**: sprites at 2x, UI chrome at 4x, backdrops at 5x, all in the same frame.
2. **Typography bugs**: Pixelify's `fi` ligature turns "first/five/fifty/fits" into "Arst/Ave/Afty/Ats". The bold display cut
   makes Z read as 2 and C as O ("BU22", "SPIOY", "1S0").
3. **Web-app motion**: smooth opacity/translate/scale crossfades between every phase and tutorial step, plus opacity-dimmed
   cards that let the backdrop bleed through.
4. **Effects in the wrong place**: full-screen StampPops cover the answer at the reveal moment, and TTAL TRUE/FALSE badges sit
   on top of the statement text.
5. **Layout fighting the backdrop**: the HUD sits on the ON AIR sign, the planet, the stage rig and the moon. Focal props
   (MLT campfire, num keyboard) are hidden under the caption bar. Key text floats on noisy sky with no plate.

## Per game

| Game | Verdict |
|---|---|
| Fact Frenzy (`buzz_trivia`) | Best screen in the set: the studio backdrop, contestant rail and buzz speed-lines all work. It loses points in four places. The CORRECT stamp covers "Jupiter" at the reveal. The question card is dimmed with `opacity-70`, so the rainbow arcs show through it. Leftover cartoon doodle stars and tape sit on the card. "BUZZ" reads "BU22". |
| Two Truths and a Lie (`ttal`) | Mood is right (foggy alley, lamp), and statement rows with A/B/C tiles look good. The reveal is the weak spot: TRUE/FALSE badges are centred on the statement text, and voter sprites are 1x (32px), overlapping and unreadable. The content scrim is a visible hard-edged rectangle. The moon sits behind the HUD. |
| Would You Rather (`wyr`) | Strongest concept backdrop (split dusk/night crossroads), but the noisiest. Its giant 2x2 dither seam runs right through the VS column. The losing card is `opacity: 0.45`, so clouds and birds draw through its text. Team lines ("Red picked a split", red on red sky) and "3 called it" float unplated. On phone the choice cards overflow (scrollWidth 442 > 390). |
| Most Likely To (`mlt`) | Clean and readable. The forest is weak: the trees are jagged blocky shards with stray teal pixels, not designed pines. The campfire, the scene's focal point, is hidden behind the caption bar. Name treatment is inconsistent: top picks get nameplates, the rest get bare 12px text. |
| Higher or Lower (`hol`) | Mountains read well, and the 88 / 206 number chips look great. Two problems: the title "OR LOWER" crosses a cream snowcap with no plate, and "0 / 4 voted" is low contrast. All tutorial voice clips are 404. |
| Guess the Player (`gtp`) | The night-market backdrop is lovely, but its high-contrast awning stripes sit directly behind the player row and its names. The reveal ("SAM!" stamp, check/X chips) is good. |
| Shark Tank (`tank`) | The reef is good. The deal StampPop ("2 INVESTORS! +150 PTS", about 1200px wide) slams over the investor row and cuts every sprite in half. "+150" reads "+1S0". The HUD's 4px text-shadow on blue water makes "HOW TO PLAY" look double-printed. |
| Charades | The theatre is the most "game-like" backdrop. The HUD collides with the lighting truss: the Skip button covers a lamp, and an ember sits on "PLAY". "THE WORD WAS..." is mustard-4 on mustard, which is low contrast. |
| Number Crunch (`num`) | The scale strip looks good. The Skip button is drawn on top of the ringed planet. The example cards in NUM_SUBMITTING (`num-x40`) are mostly empty dark boxes with a white bar through the middle and read as unfinished. The text-shadow on the white label bar smears the ink text. |
| `/join` | Good. The marquee rooftop and the input/button pair are on-brand. The "CODE" placeholder is so dark it reads as pre-filled. The header logo and "STEP 1 OF 2" are tiny on desktop. |
| `/dev/pixel` | Kits are complete and FX fire (burst, confetti, shockwave, rolling counter). The palette shows no rust/steel rows, and ink-4 is invisible against the page. The cartoon dot-grid page background leaks through. The checkbox renders as a detached dark square with an offset tick. Burst particles are tiny at 1600px. |

## Prioritised issues

Severity: **blocker** = ships looking broken or unreadable. **Major** = obviously amateur or inconsistent, fix before calling
it done. **Minor** = polish.

### Blockers

1. **[blocker] Broken `fi` ligature everywhere Pixelify Sans is used.** Every caption and body line: "first" renders "Arst",
   "five" "Ave", "fifty" "Afty", "fits" "Ats" (`buzz_trivia-x55`, `mlt-3`, `ttal-x40`, `gtp-x40`, `charades-x40`).
   Likely file: `src/styles/pixel/ui.css` (`.pixel` font block around line 130).
   Fix: add `font-variant-ligatures: none; font-feature-settings: "liga" 0, "clig" 0;` on `.pixel`, and on `.stage` too since
   the tutorial caption inherits it.
2. **[blocker] WYR choice cards overflow on phone.** `wyr-phone.png`: the right card is cut off ("Alway / be 30 / minute") and
   document scrollWidth is 442 at a 390 viewport.
   Likely file: `src/components/screens/WyrViews.tsx` (`WyrChoosingView`, the side-by-side card row).
   Fix: stack the cards (`flex-col sm:flex-row`) below 640px, give them `min-w-0`, and shrink the font to `text-2xl` on narrow
   screens.
3. **[blocker] StampPop covers the very thing being revealed.** In `fxseq-buzz-352`, CORRECT! sits fully over the answer
   panel "Jupiter" for the 2.2s hold. In `tank-x40`, "2 INVESTORS! +150 PTS" spans about 1200px and cuts the investor sprites
   in half. In `fxseq-buzz-192`, BUZZ! covers the question's last line.
   Likely file: `src/components/cartoon/Stamp.tsx` (`StampPop`: `fixed inset-0 ... justify-center`, `text-5xl md:text-7xl
   lg:text-8xl`). Callers: `MainScreen.tsx` AnswerView/BuzzedView, `TankViews.tsx:171`, `HolViews.tsx:181`,
   `CharadesViews.tsx:117`.
   Fix: anchor the stamp to the top third (`items-start pt-[12vh]`), cap it at `text-6xl` / `max-w-[60vw]`, and shorten the
   hold to about 1200ms. Alternatively, delay the answer panel until the stamp exits. Never cover the answer or the avatars.

### Major

4. **[major] Mixed pixel density across sprites, UI and backdrop.** At 1600 wide the backdrop draws 5 css px per art px, UI
   chrome uses `--px` = 4, and contestant/rail sprites are 64px, which is 2 px per art px. The lobby uses 96px (3x). Side by
   side (`buzz_trivia-2`: rail sprites against the 4px nameplate borders and 5px backdrop) the sprites look like they come from
   a finer-grained game.
   Likely files: `src/components/cartoon/Mascot.tsx` / `src/components/pixel/PixelSprite.tsx` size callers in
   `MainScreen.tsx` (`ContestantsRail`), `GtpViews.tsx:51,103,175,312`, `WyrViews.tsx` voters, `TtalMainViews.tsx` voters.
   Fix: on the big screen, make every in-world sprite 4x (128px), or at least 3x. Never render sprites below 3x at >= 1024px;
   add a `bigScreenMin` in AvatarBadge. Long term, render backdrops at 4x and letterbox, or author them at 400x225, so every
   layer shares the 4px art pixel.
5. **[major] Phase and tutorial transitions are smooth web tweens.** `MainScreen.tsx:247-249` uses `opacity 0->1, y 18 ->0`
   (0.22s eased). `TutorialPlayer.tsx` step motion uses `opacity 0, y 24, scale 0.97`. Mid-transition frames (`buzz_trivia-x40`)
   show translucent, sub-pixel-shifted and sub-scaled pixel art. This breaks bible §7 (entrance pops in 4 steps,
   pixel-dissolve/iris transitions).
   Fix: remove `scale` and translate. Use `transition={{ duration: 0.16, ease: steps(4) }}`, or the existing
   `ScreenTransition` dissolve in `src/components/pixel/fx/ScreenTransition.tsx`. Snap any y offset to multiples of `--px`.
6. **[major] Dimming done with opacity, so the backdrop bleeds through cards.** Buzz AnswerView question board uses
   `opacity-70` (`MainScreen.tsx:944`) and the rainbow arcs draw through the text (`buzz_trivia-x40`). The WYR losing side is
   `opacity: dim ? 0.45 : 1` (`WyrViews.tsx:78`), and the cloud and birds show through "Always be 10 minutes late" (`wyr-x40`,
   `wyr-teams-45s`).
   Fix: keep cards opaque and dim them with palette swaps instead, e.g. a `.px-dim` class that sets `background:
   var(--p-cream-3); color: var(--p-cream-4)` (for WYR, `--p-steel-4` fill with `--p-steel-2` text), or a 2x2 ink dither
   overlay. Never use opacity on content panels.
7. **[major] TTAL reveal badges sit on top of the statement text.** In `ttal-two_lies-45s`, TRUE/FALSE are centred at
   `left-1/2 top-0` and overlap "by a goose", "cooking", "country".
   Likely file: `src/components/screens/TtalMainViews.tsx:307` and `:350`.
   Fix: hang the badge on the row's top border (`-top-4`, `left-24` next to the letter tile), or replace the letter tile with a
   TRUE/FALSE tile. Also bump the voter sprites on the right of each row from 32px to at least 64px and stop them overlapping:
   add `gap-1` and don't use negative margins.
8. **[major] Display-font glyphs misread.** Pixelify Sans 700 at display sizes makes Z look like 2 ("BU22 IN NOW!", "BU22ED",
   "FREN2Y"), C look like O ("SPIOY FOODS", "AOTING", "PIOK", "OORREOT!"), and 5 look like S ("+1S0"). This shows up on the
   most important words in the game.
   Likely file: `src/styles/pixel/ui.css:130,218` (`--font-display` -> `--font-pixel`, `.font-display { font-weight: 700 }`).
   Fix: use weight 500/600 for display text above 48px, where the 700 cut collapses counters. Use Press Start 2P for short
   all-caps stamps and numbers (CORRECT!, BUZZ!, +150), which the bible already allows for 24 chars or fewer. Re-check
   "FACT FRENZY" and "BUZZ IN NOW!" after the change.
9. **[major] HUD collides with backdrop props.** The tutorial "HOW TO PLAY" bar and "Skip tutorial" button sit on the num
   ringed planet (`num-2/3/x40`), on charades' lighting truss with a lamp hidden under Skip and an ember on "PLAY"
   (`charades-2/3`), under the TTAL moon (`ttal-2`, `ttal-phone`), and next to buzz's ON AIR sign. The HUD also jumps
   vertically between steps (y=78, 101, 163, 195) because it lives inside the vertically centred content column.
   Likely file: `src/components/tutorial/TutorialPlayer.tsx:99-119`.
   Fix: pin the HUD to a fixed top strip (`absolute top-[calc(var(--px)*6)] inset-x-0`) on a solid `ink-4` notched plate, and
   move backdrop focal props out of the top 120px band in `src/components/pixel/backdrops/scenes.gen.ts` (num planet, ttal moon).
10. **[major] Tiny, blurry HUD and caption labels.** "Skip tutorial" and "how to play" are `text-[8px]` (TutorialPlayer
    :101,:113). The caption footer "the host · tap to skip" is `text-[10px]` Press Start in hard-coded `#6b5a3e`
    (`src/components/game/CaptionBar.tsx:34`), which is not a multiple of 8 and so resamples. The owner End-game buttons in the
    big-screen header are `text-[8px] opacity-70` (`MainScreen.tsx:205,213,221`). Nobody on a couch can read 8px on a TV, and
    `opacity-70` is a web idiom.
    Fix: use 16px minimum for Press Start on the big screen and 8px only on phones. Make the caption footer 16px in
    `var(--p-cream-4)`, and drop the opacity on header buttons.
11. **[major] Hard text-shadow applied to dark text on light fills, and to tiny text.** "Ketchup" and "The surface of the sun"
    on the white label bar (`num-x40`, zoomed) and the `/dev/pixel` "Sample panel" body text are ink-on-cream with an ink-5
    shadow, which smears into faux-bold mush. On tank's blue water the 4px `--tsh` on 8px "HOW TO PLAY" reads as
    double-printed text (`tank-3`).
    Likely file: `src/styles/pixel/ui.css:136-140` (global `text-shadow: var(--tsh-sm)` on `.pixel`) and `:218-230`.
    Fix: no text-shadow by default. Apply `--tsh` only to light text on dark or backdrop surfaces (`.font-display` and
    `.font-score` outside `.panel`, `.stamp`, `[data-surface=light]`), and use `--px-half` for anything under 16px.
12. **[major] Key text floats directly on busy backdrops with no plate.** Examples: WYR "Pick your side and call the
    majority...", "1 OF 4 ANSWERED", "Red picked a split" (red text on red sky), "Blue picked..." and "3 called it (+100
    each)" (`wyr-2`, `wyr-teams-45s`); GTP names over awning stripes (`gtp-2/3`); HOL "0 / 4 voted" and "IS THE RIGHT ONE
    HIGHER OR LOWER?" over clouds (`hol-x40`); charades "Guesses coming in on phones..." on the purple stage.
    Likely files: `WyrViews.tsx:191,199,219`, `GtpViews.tsx:96,103`, `HolViews.tsx` (voted line), `CharadesViews.tsx`.
    Fix: wrap these status lines in an ink `chip`/nameplate. Alternatively, add a soft ink-5 2x2 dither band behind the
    content column in `PixelBackdrop.tsx`, but a plate is cleaner.
13. **[major] Backdrop focal props hidden under the caption bar.** The MLT campfire (the scene's whole point per bible §9) and
    the num keyboard sit bottom-centre, exactly under the caption bar (compare the `/dev/pixel` thumbnails with `mlt-2`,
    `num-2`), so MLT just looks like dark trees. The buzz rainbow arcs pass behind the question card, and the HOL snowcap sits
    behind "OR LOWER".
    Likely file: `src/components/pixel/backdrops/scenes.gen.ts` (and its generator in `scripts/pixel/`).
    Fix: move the focal props to the lower-left or lower-right thirds, outside the 800px-wide content column and the 160px
    caption band.
14. **[major] The WYR backdrop is too loud.** The 2x2 checker transition between the dusk and night halves is about 150px wide
    and runs vertically through the VS column. Large dithered gradients cover most of the sky, and the sun and sky contrast is
    higher than any content panel (`wyr-1/2/x40`). This breaks bible §9 ("backdrops sit behind content at low contrast").
    Fix: narrow the dither seam to 2-3 art px bands, drop sky saturation one ramp step (tomato-3 to coral-4/grape-4), and keep
    the split behind the VS badge but darker.
15. **[major] Leftover cartoon decoration on pixel panels.** `DoodleStar` teal and pink stars hang off the question card
    corners (`MainScreen.tsx:460-461,684-685`, with `opacity-80`). Every Panel has two tape strips (`Panel tape`). `tilt` props
    are still passed (`MainScreen.tsx:452,674`; neutralised by `.tilt{rotate:none}`, but they're dead code). On phone the stars
    poke outside the card edge (`buzz_trivia-phone`). It reads as cartoon theme with a pixel filter.
    Fix: delete DoodleStar from in-game views. Replace tape with a pixel rivet or notch detail, or keep tape only on the
    tutorial caption. Remove the `tilt` props.
16. **[major] Correct-answer FX smothers the winner.** At `fxseq-buzz-352` a large cream particle cloud (spawnPoof/smoke style)
    covers Priya's sprite and nameplate name, and the sprite flashes white, which is the `hurt` read, on a *correct* answer.
    Likely file: the FX call in `MainScreen.tsx` AnswerView (`src/components/pixel/fx/presets.ts`).
    Fix: use `sparkle` and a `burst` in mustard/leaf above the head, not over the nameplate. Play `cheer`, not a white flash.
17. **[major] Spotlight sweeps rotate pixel art with continuous transforms.** `env-prop env-a-sweep` reports
    `matrix(0.985, 0.168, ...)`, so the stepped cone edges are resampled every frame into anti-aliased jaggies.
    Likely file: `src/styles/pixel/env.css` (`env-a-sweep` keyframes).
    Fix: animate the sweep with 3-4 pre-drawn cone frames (sprite-sheet `steps()`), or step the rotate in 4-6 discrete angles.

### Minor

18. **[minor] Inconsistent name treatment.** The lobby uses mixed-case Pixelify nameplates ("Sam"), the rail uses uppercase
    Press Start ("SAM"), MLT and GTP non-top players get bare 12px text, and phone mocks use plain text under the frame. Fix:
    one `Nameplate` everywhere a player's name sits under a sprite.
19. **[minor] Tutorial phone mocks have no phone.** In `ttal-2`, `wyr-3`, `mlt-3`, `hol-3` and `tank-3` the "phone" is a dark
    notched panel with a name under it, so it reads as a random dialog. Fix: in `src/components/tutorial/demo.tsx`, draw a
    pixel phone bezel (ink-4 frame, speaker slot, 2 art px corner steps).
20. **[minor] Phone controls are tiny.** "Lock them in" is 222x29 (below the 44px tap target). The self-host Correct, Wrong and
    Reveal buttons are about 24px tall with roughly 10px text, and "ANSWER: Jupiter" is leaf-green on cream (low contrast)
    (`buzz_trivia-self-30s`). TTAL chip labels "TRUTH #1" / "THE LIE" are about 7px. Likely files: `TtalPlayerViews.tsx`,
    `HostController.tsx`, `WyrViews.tsx` phone panel. Fix: `min-h-11` on every phone button, 16px text, and ink-4 for the
    answer.
21. **[minor] TTAL content scrim is a visible hard-edged box** behind the centre column (`ttal-3`, `ttal-x55`: a darker
    rectangle from x≈365 to x≈1265). Fix: remove it, or give it a dithered edge.
22. **[minor] Voter mini-sprites at 1x (32px)** under the WYR counts (`wyr-x40`) and on TTAL rows are barely identifiable at TV
    distance. Make them at least 64px (2x), or 96px.
23. **[minor] Num example cards look unfinished** (`num-x40`): 230x230 dark boxes with the number and a white bar floating in
    the middle and dead space above and below. Fix: make them cream panels with the number in a top chip and the example text
    filling the body, or shrink the boxes to fit the content.
24. **[minor] Same-colour avatars.** Chef, pirate and knight are all tomato bodies, cool and mustache are both rust, and nerd
    and detective are both teal. In a 4-player game, Priya and Marcus are two red blobs side by side. Fix:
    `src/lib/pixel/avatarSprites.ts`: move pirate to grape or steel and mustache to mustard.
25. **[minor] Phone backdrop crop leaves fragments.** At 390px the buzz rainbow arcs and spotlights show as stray coloured
    stubs at the left and right edges (`buzz_trivia-phone*`). Fix: on phones, use a simplified backdrop variant, or crop to the
    centre with the arcs omitted.
26. **[minor] Caption bar overlaps content when it runs to 3 lines.** It clips the bottom of the contestant nameplates in
    `buzz_trivia-teams-62s` and covers the rail on phone (known, but still ugly). Fix: reserve the caption band height in the
    stage layout (`pb-[caption height]`) instead of overlaying.
27. **[minor] /join placeholder "CODE"** is dark mustard-5 and looks like real input. Use cream-3 or cream-4 for the
    placeholder.
28. **[minor] /dev/pixel showcase gaps.** The palette shows no rust/steel ramps, and the ink-4 swatch is invisible on the page
    background (add a cream outline). The cartoon dot-grid page background still shows. The checkbox in "Inputs, chips,
    badges" renders as a detached dark square with an offset tick. Burst particles (1-2 art px) are small for a 1600px
    screen; consider 2-3 art px for big-screen presets.
29. **[minor] Duplicate `@keyframes px-pop`** in `src/styles/pixel/fx.css:6` and `src/styles/pixel/ui.css:636` with different
    curves. The last one wins, so which pop you get depends on CSS order. Keep one.
30. **[minor] Missing tutorial voice clips** (404): every clip for `hol`, `gtp`, `tank` and `charades` under
    `/tutorials/<game>/virtual/*.mp3`. The tutorials then run on fallback timing. Regenerate them with
    `scripts/gen-tutorial-voice.ts` (not a pixel-art bug, but it makes the tutorials feel broken).

## What's good (keep it)

- Sprites: crisp, outlined, consistent silhouette, readable expressions. Idle, blink and cheer frames step correctly (frame
  sampling on `/dev/pixel` changes every ~100ms, no tweening).
- Segmented timer bars, notched panels, number chips (HOL 88/206), A/B/C letter tiles, check/X chips, Scoreboard rank boxes.
- FX engine fires and is palette-correct. The rolling score counter works.
- Backdrops: each game has a distinct place and they share the night-sky family. Studio, theatre, reef and night market are
  the strongest.
- No border-radius, blur, emoji or non-pixelated images anywhere inside `.pixel`.

## Not checked

The real `/screen` and `/play` routes with a live room (lobby join/leave, podium/GAME_OVER, team results), prefers-reduced-motion,
tablet `--px: 3px`, and audio sync.
