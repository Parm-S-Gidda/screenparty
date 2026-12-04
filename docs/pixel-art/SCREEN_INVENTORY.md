# Screen inventory (pixel-art overhaul map)

Baseline: commit 41d369c. Line numbers are from the working tree at ~21:46 on 2026-12-03
(MainScreen/PlayerScreen only had `pixel` added to a className, so their lines match HEAD).
Lines drift as agents edit: grep for the quoted anchor if a number is off.

## Routing and shared shell

| Surface | Entry | Notes |
|---|---|---|
| Big screen | `src/app/screen/[code]/page.tsx` -> `MainScreen` (`src/components/screens/MainScreen.tsx:67`) | Header `RoundBanner` + room-code `TapedLabel` (:174-218); `SpotRays`/`StarField` backdrop (:170-172); `CaptionBar` (AI host captions, :266); `MusicVolumeSlider` (:276) |
| Phase switch (big) | `StateView` `MainScreen.tsx:312-382` | switch on `session.state`; `REVEAL` dispatches on `gameType` (:367-374) |
| Phase transition | `MainScreen.tsx:240-247` | `AnimatePresence mode="wait"` keyed by `session.state` (fade/slide 0.22s). **Universal "phase changed" hook.** |
| Phone | `src/app/play/[code]/page.tsx` -> `PlayerScreen` (`PlayerScreen.tsx:33`) | `PlayerHeader` (:182, Mascot 38px :201); lobby Mascot idle 130px (:111); `PhaseTimerBar` (:106); `GameOverPhone` (:550) |
| Phase switch (phone) | `PlayerGameView` `PlayerScreen.tsx:227-385` | switch on `session.state`; REVEAL by gameType (:281-288) |
| Self-host controller | `HostController.tsx:12` (trivia), `TtalHostControls` `TtalPlayerViews.tsx:217` | AvatarBadge of buzzer `HostController.tsx:117` |
| Tutorials | `TutorialPlayer.tsx` (SCENES map :24-34), scenes `src/components/tutorial/*TutorialScenes.tsx` | `demo.tsx` renders the REAL `StateView` (:106-112) and `PlayerGameView` in a drawn phone (:116-145). Reskinning views reskins tutorials automatically. |
| Dev preview | `/dev/tutorial?game=<type>&mode=virtual|self` (`src/app/dev/tutorial/TutorialPreview.tsx`), `/dev/test` (`TestMultiView.tsx`), `/dev/pixel` (new showcase) | |

State signals: `RoomStateResponse` / `PublicPayload` in `src/lib/game/types.ts:91-253` (payload) and `:307-363` (response; `me.*` per-player vote/submit fields; per-game progress `ttal/wyr/mlt/hol/gtp/tank/num` with `submitted*Ids`).

## Shared phases (all games)

| Phase | Big screen | Phone | Moment / signal |
|---|---|---|---|
| LOBBY | `LobbyView` `MainScreen.tsx:400`; cards `LobbyPlayerCard` :506 (`PlayerStand` expression `idle`, host badge) inside `AnimatePresence` (:459-467 free, ~:450 teams) | `PlayerScreen.tsx:109-133` (Mascot idle 130) | **Player join/leave**: `LobbyPlayerCard` motion `initial/exit` scale 0.4 spring (:520-526), keyed by `player.id`. Team move: same card re-keyed under other team column (SET_TEAM). |
| Tutorial | `TutorialPlayer` replaces StateView while `state==="LOBBY"` (`MainScreen.tsx:248-258`) | n/a | onDone -> START_GAME |
| SCOREBOARD | `ScoreboardView` `MainScreen.tsx:900` (plays `whoosh` :916; `Scoreboard` :925) | `PlayerScreen.tsx:371-383` (`Scoreboard` compact, highlights me) | **Score deltas**: `Scoreboard.tsx:70` rows are `motion.div layout` (rank reorder animates). No numeric delta/count-up exists yet; compute delta from previous `state.scores`. |
| GAME_OVER | `GameOverView` `MainScreen.tsx:935`: teams -> `Confetti` :954 + `Burst` :955 + team panels with Mascots `winner`/`incorrect` :982-988; solo -> `Confetti` :1007, spring winner title :1008-1033, `Podium` :1035 | `GameOverPhone` `PlayerScreen.tsx:550`: `Confetti count=50` if won (:568), Mascot `winner`/`idle` (:570) | **Podium/winner**: `payload.podium` (place 1 = winner), `payload.teamResult.winner`. `Podium.tsx:41-83` staggered rise, Mascot `winner` (1st) / `correct` (2nd,3rd) :56-58. Engine: `endGame` `engine.ts:212` (`computePodium` :191, teamResult :239). |
| Round start | every engine writes its first phase state + `*Round.openedAt` (see per-game) | | key change on `session.questionIndex` / new `openedAt` |
| Countdown | `PhaseTimerBar` `cartoon/TimerBar.tsx:61` (urgent -> `anim-tick` :35); durations `lib/game/phaseTimer.ts` | same | timer urgency = last seconds |

## Per game

### Fact Frenzy (`buzz_trivia`), engine `src/lib/game/engine.ts`
| Phase | Big | Phone |
|---|---|---|
| QUESTION_PREVIEW (`engine.ts:343`) | `PreviewView` :657 (`anim-wobble` :661) | `BuzzButton` early (`PlayerScreen.tsx:289-308`, :470) |
| BUZZ_OPEN (:359, reopen after wrong :529) | `BuzzOpenView` :676, `QuestionBoard` :620, `ContestantsRail` :588 | `BuzzButton` (:310-339); "Buzzed Nth" disabled state :484-493 |
| PLAYER_BUZZED (:395, steal re-target :515) | `BuzzedView` :762 (Mascot `buzzed` 60 :794) | buzzer: `AnswerInput` (virtual, :390) or Mascot `buzzed` + pulsing "You're up!" (:325-334); others `BuzzButton` |
| SHOW_ANSWER (`revealAnswer` :254) | `AnswerView` :834 (reveal sfx delayed :843) | own result Mascot `correct`+Stamp `+N!` / `incorrect`+Stamp red (:341-369) |

Moments:
- **Question appears**: `BuzzOpenView` `playSfx("question")` when fresh (`MainScreen.tsx:730`).
- **Buzz lands**: stage remount + `anim-shake` keyed `buzz-${playerId}-${attempt}` (`MainScreen.tsx:161-164`, :237); `StampPop` mustard "buzz" sfx with buzzer name (:826); `PlayerStand highlight` (:612). Signal: `payload.buzz` / state -> PLAYER_BUZZED.
- **Wrong answer (steal/reopen)**: `StampPop` red key `lastResult.at` (:741 in BuzzOpen, :822 in Buzzed). Signal: `payload.lastResult.correct===false`, `engine.ts:473` (built in `resolveAnswer` :422).
- **Correct / final wrong / time's up**: `AnswerView` StampPop green/red (:861) or mustard "timesup" (:855). Rail expressions `correct`/`incorrect` from `lastResult` (`ContestantsRail` :593-600). Points delta = `lastResult.points` (can be negative).
- Typed-answer judging: `lib/game/judge.ts`; `handleSubmitAnswer` `engine.ts:557`.

### Two Truths and a Lie (`ttal`), engine `ttal.ts` (no teams; variation `two_lies`)
| Phase | Big (`TtalMainViews.tsx`) | Phone (`TtalPlayerViews.tsx`) |
|---|---|---|
| COLLECTING (`ttal.ts:106`, :249) | `TtalCollectingView` :23 (AvatarBadge lg, dimmed until submitted :51) | `TtalStatementForm` :17 (submitted state :43) |
| VOTING (:228) | `TtalVotingView` :65 (subject AvatarBadge xl `buzzed` :88) | `TtalVotePanel` :127 |
| REVEAL (:325) | `TtalRevealView` :139 | `TtalRevealPanel` :303 |
Moments:
- **Player submitted statements**: `state.ttal.submittedPlayerIds` grows (`TtalMainViews.tsx:24,51`).
- **Vote locked**: `me.myVoteStatementId`; progress `ttal.votesIn/votersNeeded`.
- **Reveal sequence (already choreographed)**: `phase` timer `TtalMainViews.tsx:161-166` (900ms then 1200ms steps); per-statement `votersShown`/`stamped` :226-227; sfx beats :177-208 (`hover`, `correct`/`error` on unveil :196, `coin` :201, `collect` per fooled voter :204). Correct-voter chip :288-297; fooled voters fly to subject :318-339; subject AvatarBadge `correct`/`idle` :312-315. Signal: `ttalReveal.oddStatementId`, `correctVoterIds`, `fooledVoterIds`, `subjectPoints`, `guesserPoints`.
- Phone result: fooled-N / called it / fooled (`TtalPlayerViews.tsx:329-350`).

### Majority Would You Rather (`wyr`), engine `wyr.ts`
| Phase | Big (`WyrViews.tsx`) | Phone |
|---|---|---|
| WYR_CHOOSING (`wyr.ts:76`, :246) | `WyrChoosingView` :19 (answered count :31) | `WyrChoosePanel` :218 (locked :237) |
| REVEAL (:141) | `WyrRevealView` :105 (vote-share corner :70-101; majority banner :128; dim losing side :137; AvatarBadge sm voters :155; summary :198-205) | `WyrRevealPanel` :325 (calledIt :353, withMajority :354) |
Moments: vote locked (`wyr.submittedPlayerIds`, `me.hasSubmitted`); **majority reveal** `wyrReveal.majority` (`"tie"` = nobody scores); predictors `correctPredictorIds` + `predictorPoints`; teams `teamMajorities`; `timedOut`. No Stamp/Burst used in WYR today (only framer motion).

### Most Likely To (`mlt`), engine `mlt.ts`
| MLT_VOTING (`mlt.ts:68`, :200) | `MltVotingView` `MltViews.tsx:16` (Mascot 52 per player, submitted :28) | `MltVotePanel` :160 (chosen Stamp ✓ :204) |
| REVEAL (:126) | `MltRevealView` :78: top player `Burst` :120 + Mascot `correct` 72 :121; StampPop green winner :137 / mustard tie :144 | `MltRevealPanel` :216 (Stamp :233) |
Signals: `mltReveal.topPlayerIds` (len>1 = tie), `winnerVoterIds`, `voterPoints`, `topPlayerPoints`; `me.myMltVoteTarget`.

### Higher or Lower (`hol`), engine `hol.ts`
| HOL_VOTING (`hol.ts:74`, :215) | `HolVotingView` `HolViews.tsx:13` (voted count :25) | `HolVotePanel` :136 (`me.myHolVote`) |
| HOL_REVEAL (:146) | `HolRevealView` :74: correct = majority===correctAnswer (:89); StampPop green/red :116, mustard tie :122 | `HolRevealPanel` :190 (Stamp +pts :206 / red :208) |
Signals: `holReveal.leftValue/rightValue` (number reveal = count-up candidate), `correctAnswer`, `majority`, `correctVoterIds`, `voterPoints`. `holRound.leftValue===null` on round 1.

### Guess the Player (`gtp`), engine `gtp.ts`
| GTP_ANSWERING (`gtp.ts:81`, :347) | `GtpAnsweringView` `GtpViews.tsx:16` (Mascot 50, submitted :19) | `GtpAnswerForm` :165 (Stamp "Submitted!" :195) |
| GTP_GUESSING (:167, per answer `gtpRound.answerIndex`) | `GtpGuessingView` :58 | `GtpGuessPanel` :230 (`me.myGtpGuess`) |
| REVEAL (:247) | `GtpRevealView` :114: author Mascot `correct` 80 + Stamp name :141-142; correct guessers line :147-149 | `GtpRevealPanel` :290 (Mascot `correct` :303, Stamp +pts :310) |
Signals: `gtpReveal.answerPlayerId`, `correctGuesserIds`, `guesserPoints`, `writerPoints`. Note :227 can jump straight to SCOREBOARD.

### Shark Tank (`tank`), engine `tank.ts`
| TANK_PITCHING (`tank.ts:86`, :224) | `TankPitchingView` `TankViews.tsx:15` (pitcher Mascot `buzzed` :32) | pitcher Stamp "You're pitching!" :181; others `TankPitchPhone` :166 (Mascot `buzzed` :195) |
| TANK_INVESTING (:147) | `TankInvestingView` :56 | `TankInvestPhone` :205 (`me.myTankInvestment`; Mascot party/robot `buzzed` :227) |
| REVEAL (:157) | `TankRevealView` :104: Mascot `correct`/`incorrect` :123; `Burst` + StampPop green :132-133 / StampPop red :138; investor Mascots `correct`/`idle` :146 | `TankRevealPhone` :279 (Stamps :292-310) |
Signals: `tankReveal.investorCount`, `investments[].invested`, `pitcherPoints`; progress `tank.investmentsIn/investorsNeeded`.

### Charades (`charades`), engine `charades.ts`
| CHARADES_ACTING (`charades.ts:85`, :211) | `CharadesActingView` `CharadesViews.tsx:14` (actor Mascot `buzzed` :31) | actor `CharadesActPhone` :111 (Stamp :118, `me.charadesWord`); others `CharadesGuessPhone` :135 |
| REVEAL (:127 guessed, :157 timeout) | `CharadesRevealView` :55: actor Mascot `correct`/`incorrect` :81, winner Mascot `correct` :87, Stamps +pts :83/:89, StampPop green/red :95/:97 | `CharadesRevealPhone` :204 (word Stamp :215) |
Signals: `charadesReveal.winnerId` (null = nobody), `guesserPoints`, `actorPoints`. **A correct guess immediately ends acting** (engine :127).

### Number Crunch (`num`), engine `num.ts`
| NUM_SUBMITTING (`num.ts:103`, :372) | `NumSubmittingView` `NumViews.tsx:133` (Mascot 52, `saturate-50` until done :165) | `NumSubmitPhone` :357 (guesser Mascot `buzzed` :379; Stamp "Locked in" :394) |
| NUM_GUESSING (:185) | `NumGuessingView` :183; live slider pointer Mascot riding ruler (`NumScale` :22, pointer :55; live :198-217) | `NumGuessPhone` :449 (DRAFT_NUM_GUESS streams `numGuessing.live`; Stamp "Guesses in" :502) |
| REVEAL (:269) | `NumRevealView` :252 (Stamp green :272), `RevealRow` :293 (diff :302, actual number :322) | `NumRevealPhone` :574 (Stamps :585, :599, :601) |
Signals: `numReveal.examples[].actualNumber/guessedNumber/points`, `guesserPoints`; `me.myNumAssignment`.

## Effects inventory (where they fire today)

- **Mascot** (`cartoon/Mascot.tsx`): expressions `idle|buzzed|correct|incorrect|winner` (:12-17). Expression -> class: buzzed/winner/correct `anim-cheer`, incorrect `anim-slump` + `saturate-[0.6]`, idle `anim-bob` (:40-46, :77); winner draws a crown (:54). Rendered via `AvatarBadge` (`game/AvatarBadge.tsx`, animate off at size sm), `PlayerStand` (`cartoon/PlayerStand.tsx:36`, animate off when highlighted), `Podium.tsx:56`, `Scoreboard.tsx:99` (AvatarBadge, no expression), `demo.tsx:160,177`. Per-view usages: see per-game tables.
- **StampPop** (`cartoon/Stamp.tsx:41`): mounts, plays optional `sfx` once, hides after `holdMs` (default 2200). Uses: MainScreen :741 :822 :826 :855 :861; Hol :116 :122; Mlt :137 :144; Tank :133 :138; Charades :95 :97. **Static `Stamp`**: PlayerScreen :350 :355; Num :272 :394 :502 :585 :599 :601; Gtp :142 :195 :304 :310; Hol :206 :208; Charades :83 :89 :118 :215; Mlt :204 :233; Tank :181 :292 :296 :309 :310; NumTutorialScenes :47 :115.
- **Burst** (`cartoon/Doodles.tsx:60`): MainScreen :955 (team win), MltViews :120 (top pick), TankViews :132 (deal).
- **Confetti** (`game/Confetti.tsx`, currently being rewritten by another agent): MainScreen :954 :1007, PlayerScreen :568.
- **anim-\*** (keyframes `app/globals.css:448-535`): `anim-shake` MainScreen :237; `anim-wobble` MainScreen :661; `anim-tick` TimerBar :35; `anim-cheer/slump/bob` Mascot; `animate-pulse` (Tailwind) on waiting text in several views.
- **SFX** (`lib/sfx.ts:8-23`, `playSfx` :243): buzz, correct, wrong, timesup, fanfare, tick, whoosh, reveal, question, hover, click, coin, collect, error. Call sites: MainScreen :730 :843 :916, TtalMainViews :190-204, StampPop `sfx` prop.
- **Framer motion** in views: Lobby card spring, Podium stagger, Scoreboard `layout`, WyrViews (:74-205, :338), TtalPlayerViews (:148, :313), TtalMainViews reveal, GameOver title spring. Root wrapped in `MotionConfig reducedMotion="user"` (MainScreen :168).
- **lucide-react**: NOT used in any in-game screen; only `components/ui/dialog.tsx` and `components/ui/select.tsx` (shadcn). Glyphs like ✓ are text (Mlt :204, Gtp :149).

## Commands
- `npm run lint` (eslint), `npm run build` (next build), `npx tsc --noEmit` (catches tutorial fake-payload drift).
- Tests are `node:test` files run directly: `node --test src/lib/game/phaseTimer.test.ts`, `src/lib/store.test.ts`, `src/lib/playerRange.test.ts`, `src/lib/ai/gameContent.test.ts`, new `src/components/pixel/fx/engine.test.ts`. No `test` script, no Playwright config.
- Visual check: `/dev/tutorial?game=<type>&mode=virtual|self[&teams=1&variation=two_lies]`.

## Fragile spots
- `MainScreen.tsx:161-164,231-238`: the stage div is re-keyed per buzz to replay `anim-shake`; anything stateful inside remounts on every buzz.
- `AnimatePresence mode="wait"` keyed by `session.state` (:240): REVEAL->REVEAL across rounds does not remount; per-round effects must key on `questionIndex`/payload ids.
- StampPop plays its sfx in a mount effect and relies on `key` (e.g. `lastResult.at`) to replay; wrapping it in a parent that remounts will double-fire sounds.
- TTAL reveal is a timer-driven sequence with sfx beats (`TtalMainViews.tsx:161-208`); keep durations in sync with AI-host captions and the voiced tutorial.
- Tutorials render the real views with fake payloads (`demo.tsx`, `withFreshClocks`); any new required prop/payload field breaks every `*TutorialScenes.tsx` (run `npx tsc`). AGENTS.md requires tutorial updates when screens change.
- Phone tutorial at 390px width shows only the caption bubble (scene is not visible at that width) - baseline `*-phone.png` reflect that.
- `.stage` scoping: dashboard/marketing must not get in-game styles; `layout.tsx` body already has `stage` globally. The new `.pixel` class is on MainScreen `<main>` (:168, :306) and `src/styles/pixel/ui.css` is still a stub.
- `prefers-reduced-motion` guard exists for `anim-hero-bounce` (globals.css:535) and via `MotionConfig`; new effects need the same.
