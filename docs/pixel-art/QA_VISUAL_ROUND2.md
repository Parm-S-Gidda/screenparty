# Visual QA round 2: pixel-art overhaul (branch feature/pixel-art-overhaul)

Reviewer: independent visual QA, round 2, 2026-12-08. Checked against commits 64b96a3..5ee55fb.

Method: same as round 1. `/dev/tutorial?game=<type>&mode=virtual` at 1600x900 on port 3001, one foreground tab, "Play AI host
tutorial", shots at 3s / 12s / 25s → `after/<type>-1/2/3.png`. Phone shots are at 390x844 (`after/<buzz_trivia|wyr|ttal>-phone.png`,
taken at 12s). `/join` was shot at both sizes. I also took some captures that are not saved in `after/`:
- extra moments at 40s for every game
- 44 to 62s for TTAL
- every StampPop, captured as soon as it appeared, for buzz_trivia and tank
- a 120ms frame sequence of the tank reveal
- phone frames at 5s, 25s and 40s with `document.documentElement.scrollWidth`

DOM checks: no non-identity transform matrices (no rotation), and no border-radius or CSS filters inside `.pixel` during the TTAL reveal.
Console: the only errors are tutorial mp3 404s for hol, gtp, tank and charades, plus the AudioContext autoplay warning.

`after/` now holds only the clean set: 27 big-screen shots, 3 phone shots, `join.png` and `join-phone.png` (32 files). I deleted the
round-1 extras (x40/x55, fxseq, fx-*, dev-pixel, teams, self, two_lies, phone-x25).

## Verdict

The fixes are real. Text is readable everywhere: the `fi` ligature and Z/C/5 bugs are gone. The HUD is pinned and plated, cards
are opaque, the TTAL reveal is clean, and stamps no longer cover the answer. Backdrops now leave the content column alone. On a
TV this now reads as one game.

It is still short of polished in three ways:
1. **Particle FX still land on sprite faces.** The fix for #16 covered the correct answer only. BUZZ and the tank reveal still
   do it.
2. **Motion is partly stepped.** Top-level transitions are stepped. Springs inside the views still tween continuously.
3. **One new layout break on desktop `/join`.**

## Round-1 issues: status

| # | Sev | Issue | Status | Evidence / what's left |
|---|---|---|---|---|
| 1 | blocker | `fi` ligature ("Arst", "Ave") | **Fixed** | "First", "fifty", "five" render correctly in every caption. |
| 2 | blocker | WYR phone cards overflow (scrollWidth 442) | **Fixed** | scrollWidth is 390 at 5/12/25/40s for wyr, buzz and ttal, and 390 on /join. The cards stack (`wyr-phone.png`). |
| 3 | blocker | StampPop covers the answer and avatars | **Fixed** (new minor N3) | The stamp sits at y≈108, under the HUD, and is at most ~550px wide (tank 724px). It no longer touches the answer, rail or investors. It now covers the "Question 1" tag and the top edge of the question card (see N3). |
| 4 | major | Mixed pixel density | **Partly** | Big-screen sprites are now 3x (`px-tv3`, ~96px) and the pitcher is 4x. UI chrome is still 4x, and TTAL row voters are 2x (`px-s2`, 64px). 3x sprites beside 4px borders are still visibly finer-grained (`buzz_trivia-2` rail vs nameplate frames). |
| 5 | major | Smooth web-tween transitions | **Partly** | Phase and step swaps now use opacity with `steps(4)` (`MainScreen.tsx:250-253`, `TutorialPlayer.tsx:139-142`). Continuous springs and translates remain in: `MainScreen.tsx:856` (buzz banner y16), `:975` (answer reveal spring y26), `:1121` (winner scale 0.6 spring), `TtalMainViews.tsx` voter `scale:0` spring, `CaptionBar.tsx:22` (y64), `tutorial/demo.tsx:27-28,133,174` (`pop`/`cheer` springs), `NumTutorialScenes.tsx:46,58,73,163`, `Podium.tsx:51,59`, `Scoreboard.tsx:75`. |
| 6 | major | Opacity dimming on cards | **Fixed** (minor leftovers, N11) | The buzz question board dims with a palette swap (`buzz_trivia-stamp` frames). The losing WYR card is a dark-teal palette dim (`wyr-x40`) and nothing bleeds through. |
| 7 | major | TTAL badges on the text; 32px voters | **Fixed** | TRUE/FALSE hang on the top border at the left, and the frame turns the verdict colour. Voters are 64px and don't overlap. |
| 8 | major | Display glyphs misread (BU22, OORREOT, +1S0) | **Fixed** | "BUZZ!", "CORRECT!", "TIME'S UP!", "+150" and "Fact Frenzy" all read correctly. |
| 9 | major | HUD collides with props and jumps vertically | **Fixed** | The HUD is a solid ink plate at the same y on every step and in every game. The num planet, ttal moon and charades truss are clear of it. |
| 10 | major | Tiny HUD and caption labels | **Partly** | The HUD and the caption footer ("THE HOST · TAP TO SKIP") are now ~16px Press Start in cream-4. Still too small at TV distance: nameplate names in the buzz rail, MLT and GTP (~14px Pixelify), and everything inside the phone mocks on the big screen: WYR option buttons (~11px, `wyr-3`), "Lock them in" (`ttal-2`), tank product body (`tank-3`), charades "animals" (~9px, `charades-2`). |
| 11 | major | Text-shadow on dark-on-light text | **Fixed** | Ink on cream is clean everywhere (num example cards, caption, question board). The HUD on the tank water no longer double-prints. |
| 12 | major | Key text floats on busy backdrops | **Fixed** | WYR "Pick your side…", "1 OF 4 ANSWERED" and "3 called it" sit on ink plates. HOL title and "0 / 4 voted" are plated. Charades "Guesses coming in…" is plated. GTP names are now nameplates. |
| 13 | major | Focal props under the caption | **Fixed** | The MLT campfire is now lower-left, the num keyboards and monitors moved to the sides, and the HOL snowcaps are at the edges. The buzz rainbow arcs still pass just behind the question card edges (cosmetic). |
| 14 | major | WYR backdrop too loud | **Partly** | The 150px checker seam is gone, but a hard vertical colour split now runs at x≈800 straight down through the VS column (`wyr-2`, `wyr-x40`). The left sunset (tomato/coral) is still more saturated than the teal card on top of it. The "THIS" sign's S is clipped by its own post (N10). |
| 15 | major | Leftover cartoon decoration | **Mostly fixed** | No DoodleStars or tape on big-screen panels. Dead `tilt` props remain in `PlayerScreen.tsx:115,358,439`, and `Tape`/`TapedLabel` still exist in `Panel.tsx`. |
| 16 | major | Correct-answer FX smothers the winner | **Partly** | CORRECT now plays leaf/mustard sparkles above Priya's head, with no white flash. The same fault moved elsewhere: BUZZ `impactFlash` whites out the buzzer's sprite and nameplate, and the tank reveal drops ink/cream blocks on the investors' faces (N2). |
| 17 | major | Spotlight sweep rotated with transforms | **Fixed** | Sweeps are pre-drawn frame strips (`env.css:128`). The DOM shows no rotation matrices. |
| 18 | minor | Inconsistent name treatment | Partly | MLT and GTP non-top players now get nameplates. Phone mocks still have bare text names under the panel (`wyr-3`, `tank-3`, `charades-2`, num 40s). |
| 19 | minor | Phone mocks have no phone | Not fixed | Still a dark notched panel. |
| 20 | minor | Phone controls tiny | Not checked live | The mock buttons on the big screen are still ~28px tall. |
| 21 | minor | TTAL hard-edged scrim | Fixed | No visible scrim rectangle. |
| 22 | minor | 1x voter mini-sprites | Fixed on the big screen | Still ~24px on phone (WYR phone reveal). |
| 23 | minor | Num example cards look unfinished | Fixed | Cream cards with a "SECRET n" header chip. |
| 24 | minor | Same-colour avatars | Not fixed | Chef (Priya) and pirate (Marcus) are still two tomato blobs side by side in every rail. |
| 25 | minor | Phone backdrop fragments | Partly | Small curtain stubs remain at the top-left of `buzz_trivia-phone`. Acceptable. |
| 26 | minor | Caption overlaps content | Not fixed on phone | `buzz_trivia-phone`: the caption covers the rail scores. WYR phone reveal: the "3" count and its voters are fully under the caption. WYR phone 25s: the second mock is cut off. |
| 27 | minor | /join placeholder looks filled | Fixed | "CODE" is now a light tan. |
| 28 | minor | /dev/pixel gaps | Not checked | |
| 29 | minor | Duplicate `@keyframes px-pop` | Fixed | Only `fx.css:6` remains. |
| 30 | minor | Missing tutorial mp3s | Not fixed | hol, gtp, tank and charades are all still 404 (`public/tutorials/hol/virtual` doesn't exist). |

## New issues

**N1. [major] /join desktop header collision (regression).** Screen: `/join` at 1600 (`after/join.png`). "STEP 1 OF" wraps, and the
"2" drops onto a second line that overlaps the "ScreenParty" logo. The header is 408px wide inside `max-w-md`. The logo is
`md:text-4xl` (246px) and the step label is `md:text-base tracking-[0.2em]` (needs ~170px), so they don't fit. Phone is fine.
- File: `src/components/JoinFlow.tsx:124-134`.
- Fix: add `shrink-0 whitespace-nowrap` to the step `<span>`, and drop the logo to `md:text-3xl`. Alternatively, move the header
  outside the `max-w-md` column, which also answers round-1's "logo tiny on desktop".

**N2. [major] Particle FX still land on sprite faces.**
- (a) Tank reveal (120ms sequence, ~37.7–39.0s). `fx.at(el, …)` targets the whole investor column, so the effect centres on the
  sprite's face.
  - `sparkle` (cream→mustard-3) and `smoke` (`grow: 2`, ramp ending in `ink[0..1]`) paint 8–12px grey and ink squares over
    Sam's, Priya's and Jules' faces for about 1s.
  - The pitcher's mustard `burst` covers Marcus's face.
  - It reads as a rendering glitch, not a celebration.
- (b) BUZZ (`MainScreen.tsx:835`). `impactFlash` with mustard on the stand flashes cream blocks over Priya's sprite and half her
  nameplate ("Pri…"). That is the same "hurt" read round 1 flagged for the correct answer.
- Files: `src/components/screens/TankViews.tsx:129,136,142` and `MainScreen.tsx:830-836`.
- Fix: reuse the pattern already in `MainScreen.tsx:923-928`. Target a point above the head (sprite top minus 8 art px) or the
  chip. For "pass", fire `dust` at the feet instead of `smoke` on the face. Give BUZZ `speedLines` only, or play the
  `impactFlash` on the rail floor behind the sprite (lower z) rather than over it.

**N3. [minor] Stamps cover the "Question N" tag and the top of the question card.** Screen: buzz.
- CORRECT! hides half of "Question 1".
- TIME'S UP! hides it almost entirely ("Questi").
- BUZZ! overlaps the card's top border and the "Priya" label inside it.

The answer is safe, but the overlap looks accidental. File: `src/components/cartoon/Stamp.tsx:97` (`pt-[12vh]`) and the
QuestionBoard tag. Fix: hide the tag while a StampPop is live. Alternatively, push the board down by the stamp height during
AnswerView and TimesUp, so the stamp sits in reserved space rather than on the card.

**N4. [minor] The TTAL reveal payoff is on screen for about 1s.** Timeline measured from `.px-badge` changes:
- TRUE at 39.9s and 42.4s
- FALSE at 44.8s
- "+100 ×2 / +50" at 46.0s
- the tutorial cuts to the Scoreboard at 47.0s

The most important beat in the game flashes by. Files: `src/components/screens/TtalMainViews.tsx:176-188` (900/1200ms phases)
and the reveal step in `src/components/tutorial/TtalTutorialScenes.tsx` / `src/lib/tutorials.ts`. Fix: add a minimum step hold
of about 3s after `done`, or pass a faster phase delay (600–700ms) in tutorial scenes. Also check the two_lies variation.

**N5. [minor] "YOU'RE PITCHING!" and "YOU'RE ACTING!" wrap to two lines and touch their frames.** Screens: `tank-3`,
`charades-2` (phone mock on the big screen). The stamp is too large for the ~220px mock. Files: tank and charades player views
(`TankViews.tsx`, `CharadesViews.tsx`). Fix: use `Stamp size="sm"` plus `whitespace-nowrap`, or shorter copy ("PITCH!", "ACT!").

**N6. [minor] Low-contrast labels on mustard and cream.**
- MLT reveal: "MOST LIKELY TO…" in mustard-4 on a mustard plate (`mlt-x40`).
- Charades: "YOUR WORD" and "animals" (~9px) on mustard (`charades-2`).
- Buzz: "waiting on their answer…" in salmon on cream (`buzz_trivia-3`).

Fix: use `--p-ink-3`/`--p-ink-4` text on mustard, and ink-3 for the buzz sub-line. The charades category needs at least 14px.

**N7. [minor] Num planet crowds the content.**
- The ring's left tip comes within ~10px of Jules's example card (num 40s) and touches the scale card's right edge (`num-2`).
- The "no numbers for you" chip is ~30px off-centre in its card (`num-3`).

Files: `src/components/pixel/backdrops/scenes.gen.ts` (num planet: move it up and right, or shrink the ring) and
`NumTutorialScenes.tsx` / `NumViews.tsx` (chip `self-center`).

**N8. [minor] HOL voting cards have unequal heights** (`hol-2`: left ~150px, right ~222px, because only the right card has the
"?" chip). The VS row looks broken. File: `src/components/screens/HolViews.tsx`. Fix: `items-stretch` on the row, and reserve
the number-chip slot on both cards.

**N9. [minor] Tank coral spikes poke into the UI band.** Red coral meets the left end of the timer bar and sits between the timer
and the caption (`tank-2`). File: `scenes.gen.ts` (reef). Fix: shift it out of the x 410–1190 column, or drop it below y 720.

**N10. [minor] The WYR "THIS" sign is clipped by its own post** (it reads "THI5"). The hard sky split at x≈800 also sits under
VS (#14). File: `scenes.gen.ts` (wyr). Fix: draw the post behind the sign boards. Soften the split to a 2–3 art-px dither band
and darken it one ramp step.

**N11. [minor] Web idioms left in game views.**
- `opacity-70/80` on status text: `HolViews.tsx:225,258,264`, `CharadesViews.tsx:149,152,179,229,245,248`,
  `GtpViews.tsx:287,295,319,327,336,346`, `TankViews.tsx:230,244`.
- `saturate-50` filter on unfinished players: `NumViews.tsx:204`. It produces off-palette colours.

Fix: use `--p-cream-3` text colour, and a palette dim (`.px-dim`) or dither overlay instead of the filter.

Note: the round black "N" badge at the bottom-left of every shot is the Next.js dev indicator, not part of the product.

## Not checked

- `/screen` and `/play` with a live room (lobby, podium/GAME_OVER, team results)
- self-host controller and real phone controls (#20)
- `teams=1`, `two_lies`
- reduced motion
- tablet `--px: 3px`
- `/dev/pixel` (#28)
