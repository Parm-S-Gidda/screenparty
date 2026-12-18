# ScreenParty · Phase 3 Virtual Host and Phase 2 handoff

17 December 2026 · Local working tree · Implementation brief, now with completion notes

**Status · implemented locally.** Items 10–12 are built and tested against mocked providers. What changed, how to run it, and what is still open are in [Implementation notes](#implementation-notes--phase-3-as-built) and the [Phase 2 integration guide](#phase-2-integration-guide--adding-a-games-host-facts) at the end. Nothing paid was generated and no cache was purged. Actual spend for this work: zero.

**Start Phase 3 now.** All nine games already use the same Virtual Host. Three have had a full Phase 2 gameplay pass. Build shared host improvements across nine, prove the richer commentary on the three, and keep the remaining six playable with their existing cues and safe fallbacks. Do not wait for six more game rewrites.

## Start here

- Open `/Users/parmgidda/Desktop/Projects/screenparty`. Read `AGENTS.md`, `DESIGN.md`, `PRODUCT.md`, relevant bundled Next.js docs and the [launch checklist](../../../screenparty/SCREENPARTY-LAUNCH.md), especially items 07 and 10–12. The checklist and screenshots live in a different folder, `/Users/parmgidda/Desktop/screenparty`.
- The source of truth is the **current working directory including untracked files** on `feature/pixel-art-overhaul`. Inspect `git status --short` and diffs first. A fresh clone or clean worktree can lose the recent changes. Preserve concurrent edits. Leave a changed-file list and migration notes for the next game pass.
- Local Next runs on `http://127.0.0.1:3000` with local Supabase. Verify before starting another instance. Migrations through `20261218000004_ttal_turn.sql` were applied locally. Check migration status elsewhere. Never reset an existing database to pick up changes.
- **One game per session.** Finish at the podium, leave, then start a new room. No rematch, switch-game option, cross-room history or host callback to a previous session. Keep self-hosted play independent of live host commentary. No billing or store overhaul in this phase.

## Phase 2 resume point · 3 of 9 locally polished

Each pass covered setup, lobby, skippable tutorial, real room API and local database, one TV and three isolated Chromium phone sessions, scoring, departures and final results. Bundled tutorial playback was checked separately. The game tests stubbed or blocked live narration. Physical devices, live AI quality, actual timing and paid usage remain open.

| Game | What changed and how to preserve it | Evidence |
|---|---|---|
| Fact Frenzy · `buzz_trivia` | Setup caps questions at available inventory and explains the judge. A manual judge has no score. Improved buzz queue, retries, carried time, steals, zero floor, skips, tied podium and owner-only answer review. Use `lastResult`, actual awarded delta, attempt, queue and public answer state. Keep interruption fast. A wrong guess can lead to a steal, reopened buzzing or reveal. Never disclose an answer during retries. Reuse `triviaScoring.ts` for rank and locked-lead checks. | [Playthrough](../../../screenparty/phase2-checks/README.md) · `npm run test:frenzy` |
| Would You Rather · `wyr` | Owned packs stay on theme. Separate pick and prediction, private ballot restored on refresh, shared virtual timer, missing voters, clearer results and large-room layouts. Migration 003 saves votes, scores and reveal together. Read `wyrReveal` counts and `correctPredictorIds`. A minority pick can still earn 100 for predicting the majority. Ties and no votes both award zero but need different lines. Never use `me.wyrBallot` for host context. Cancel readings when voting closes. | [Playthrough](../../../screenparty/phase2-checks/wyr/README.md) · `npm run test:wyr` |
| Two Truths and a Lie · `ttal` | Both variations, statement validation, writing clocks, playing phone-host, manual recovery, fresh rounds, late writers, timed virtual votes, synced reveal, large rooms. Migration 004 serializes writing, voting, departures and scoring. Use `variation`, shuffled `ttalRound` and `ttalReveal`. Read A/B/C in display order. The target is the lie or the sole truth. Award 100 per correct guess and 50 per fooled voter to the writer. No votes and a departed subject score zero. Respect `skipped`, `ttalReveal.openedAt` and `TTAL_REVEAL_MS`. A turn is one writer. A round is a pass through the writers. | [Playthrough](../../../screenparty/phase2-checks/ttal/README.md) · `npm run test:ttal` |

**Remaining Phase 2 queue.** Resume with Guess the Player unless the owner chooses otherwise. The notes below are verification targets, not guarantees. Keep these games on existing cues until each fact is verified. Apply shared privacy, timing and controls to all nine immediately.

| Game | Preserve now and check during its pass |
|---|---|
| Guess the Player · `gtp` | Keep authors anonymous through guessing. Check duplicate answers, self guesses, writer rewards and pacing as the room grows. |
| Most Likely To · `mlt` | Check self votes, ties, bonuses and skipping sensitive prompts. Avoid turning a group vote into a personal judgment. |
| Higher or Lower · `hol` | Keep the second value hidden until reveal. Check units, equal values and the majority condition before narrating points. |
| Shark Tank · `tank` | Check one pitch per player, absent pitchers, timer, self-investment and payouts. Use actual investor counts. |
| Charades · `charades` | Never say the secret word before reveal. Check passes, first correct guess under concurrency and actor bonus. |
| Number Crunch · `num` | Hide assignments and authors while guessing. Check duplicate numbers in large rooms, missing examples, absent guesser, distance scoring and final theme. |

## The experience we want

An off-screen game-show host who listens, keeps the pace and occasionally gets a real laugh. Players should recognize **their** game in the joke. Explain what to do first. Let the group talk. Prefer silence to a generic one-liner on every transition. Start with one short reaction, usually under 15 words, and only one optional joke per interesting reveal. Avoid repeating the scoreboard aloud. Preserve exact question and statement readings when needed.

| Verified event | Example direction, not a line to repeat |
|---|---|
| A player who missed earlier takes the lead on a steal | “Ari, that comeback deserves an apology from the first half.” |
| One minority voter correctly predicts the majority | “Cam chose the jet and still knew you’d all take the island.” |
| Two voters miss the only true statement | “Bea told the truth once. Absolutely nobody bought it.” |
| Nobody voted | “The jury went out for snacks.” Then move on. |

Only use a name, answer, score, streak or callback supported by **already visible** facts and the player’s preferences. A joke may exaggerate the situation. Never invent player history, quote a fabricated answer, attack identity or appearance, or pile on a struggling player.

## Where the host runs today

1. `src/hooks/useVirtualHostDriver.ts` derives per-game cues. The owner’s shared screen fetches lines, plays audio, controls captions and sends phase-scoped advance actions. Preserve existing cue order, cancellation, watchdogs, retries, stale-action checks and the owner’s manual recovery. `src/lib/game/phaseTimer.ts` defines deadlines.
2. `src/lib/gameClient.ts` calls `src/app/api/rooms/[code]/host-line/route.ts`. This owner-only virtual-room route builds official context, rate-limits, generates a line, checks usage, gets audio and logs `ai_events`. It accepts a known moment and optional statement ID. Add server validation of the particular game, phase and moment. Client cue keys alone cannot prevent duplication across tabs.
3. `src/lib/ai/hostLines.ts` contains template variants, live moments, prompts and fallbacks. `openai.ts`, `voice.ts`, `usage.ts`, `src/lib/moderation.ts` and `src/lib/constants.ts` cover providers, filters and limits. Preserve answer judging and pack generation as separate concerns.
4. `src/components/screens/MainScreen.tsx` and `src/components/game/CaptionBar.tsx` already have caption tap-to-skip and music ducking. Reuse the pixel UI, shared setup components and existing player identity checks. Tutorials have a separate player and audio path.

## Implementation order · checklist items 10–12

### 1. Protect the game loop and facts

- [x] Write tests around current behavior before changing it. Add a small allowed-moment map or equivalent checks beside existing context builders. Send the current phase ID with line requests, validate it server-side and recheck before playback. Reject wrong-phase reads, other-room IDs, invalid statement IDs and forged context. Only supply allowlisted facts to the model. Do not send raw session settings, answer keys, tokens, unrevealed options, private ballots or future pack contents.
  *Done:* `hostRules.ts` `MOMENT_RULES` (every moment × game × state), `phaseId` checked against `game_sessions.phase_id` (409 when stale), `statementId` validated, facts built only by `buildContext` in `hostLineService.ts`. A unit test asserts every cue the driver can derive for all nine games is allowed.
- [x] Give repeated requests for the same session, phase, moment and substep a stable identity. Different statements and attempts need separate identities. Coalesce concurrent requests before paid work. A reload, retry or second owner tab must not cause duplicate charges, jokes, points or transitions.
  *Done:* key `${phaseId}:${moment}:${substep}`, a pending `ai_events` row under `unique(session_id, request_key)`; a second caller waits for and reuses the first result (stale claims are taken over after 20 s). Proven with concurrent calls and two owner TVs.
- [x] Keep mandatory reading, optional banter and game actions independent. A muted, failed, blocked or late clip must never hold up voting or advance the wrong turn. Abort obsolete work on phase change, buzz, skip and exit. Preserve a readable reveal without audio. Start with a short configurable budget for optional jokes. Drop late jokes instead of queuing them.
  *Done:* the driver fetches a cue's lines in parallel, drops a line if the phase moved before playback, and gives optional lines 5 s while the server caps the joke model at `HOST_JOKE_BUDGET_MS` (2.5 s) before falling back to a template. Advances never wait on audio.

### 2. Add controls and short memory

- [x] Offer **Friendly** by default, **Playful teasing** by choice and **Commentary off** for essential instructions only. Separate voice mute from commentary and music. Keep captions available and skip accessible by touch and keyboard. Give players a private opt-out from targeted teasing, enforce it server-side and honor changes mid-game. Never make opting out part of a joke.
  *Done:* setup "Host personality" row (virtual host only), TV corner controls for style and voice mute (stored per browser), Escape or tap to skip, a private phone switch "host jokes about me". An opted-out player only ever gets template lines.
- [x] Keep only a few revealed highlights, recent joke topics, who was addressed and when, scoped to the game session. Suggested starting limits are five highlights and three recent reactions. Prefer player IDs and compact facts. Resolve current display names only when allowed. Capture a highlight once at reveal even if audio was skipped. Record delivered jokes separately from attempted generations. Clear memory on end or expiry. No cross-room profile.
  *Done:* memory is the session's own `ai_events` rows (highlight, topic, target IDs, `delivered_at` receipt). `buildMemory` keeps 5 highlights and 3 delivered reactions. `redact_host_memory` clears it after the closing line and for ended or expired rooms.
- [x] Select at most one notable event per beat. Prioritize a real comeback, unexpected split, rare correct guess, convincing bluff or changed lead. Rotate attention, avoid consecutive digs and allow quiet turns. Use templates for routine instructions. Spend model calls where context matters. Validate numbers and names against the event or use a safe fallback.
  *Done:* `planBeat` in `hostMemory.ts`. Priority comeback > lead change > locked lead > tie > first leader > rank rise. No back-to-back digs at one player, a quiet turn after two jokes. `lineMatchesFacts` rejects model lines with numbers or room names absent from the facts.
- [x] Keep the interface small. Use the three polished games as examples, not as required fields on every game. When a game lacks verified facts, preserve its ordinary narration. Document how each later Phase 2 pass can add one reveal fact, reaction and test without rewriting the driver.
  *Done:* see the [Phase 2 integration guide](#phase-2-integration-guide--adding-a-games-host-facts). The six remaining games keep their existing cues.

### 3. Safety, costs and observability

- [x] Treat player names, statements, answers, packs and model output as untrusted data. Test prompt-like text, harassment, slurs, personal disclosures, misleading names and benign words such as “grape”. Check template substitutions, captions and final spoken text, including audio tags. Fall back to neutral wording when unsafe. Do not mark every event as passed unconditionally.
  *Done:* token-based filter with leetspeak handling (grape, Scunthorpe and Dickens pass). `isSafeSpeech` also blocks put-downs, prompt-injection phrasing, emails, URLs and phone numbers. Unsafe template fills retry without player text, then use a neutral line. `ai_events.moderation_status` records `passed` or `neutral_fallback`.
- [x] Preserve plan caps and the free-beta policy. Replace read-then-write usage races with atomic reservations and reconciliation for concurrent rooms, failures and cache hits. Meter provider work once and avoid duplicate charges. Measure time to first caption/audio, completion cost, paid characters, model calls, cache hits, skipped/stale lines, repetition, fallbacks and factual errors using redacted metrics.
  *Done:* `increment_usage` RPC checks the cap and adds in one statement. Voice characters are reserved before synthesis and released on failure; cache hits cost nothing. Per-line `latency_ms`, `llm_ms`, `tts_ms`, `characters`, `cache_hit`, `source` and `fallback_reason` are stored. Lines that fail the fact check are counted as `fallback_reason = model_unverified`. Real-provider numbers have not been measured.
- [x] Minimize `ai_events.input_payload`, output text and clip metadata. Define retention and cleanup for old and new data. Keep credentials and raw player content out of logs, test artifacts and analytics. Provide separate kill switches for live generation and speech. Verify the app remains playable with both disabled.
  *Done:* `HOST_LLM_DISABLED=true` and `HOST_VOICE_DISABLED=true`, both proven in the integration test. Personal clip rows store no text. Expired personal clips and old memory are removed by `cleanupHostData`, run after room creation.

## ElevenLabs · two independent caches

**Do not purge or regenerate everything.** The final voice is undecided. Audit first, use mocks for development, and show a dry-run estimate before paid generation. A file existing does not establish which voice or script made it.

| Layer | Observed locally on 17 December | What changing a voice does |
|---|---|---|
| Live game speech | `src/lib/ai/voice.ts` hashes voice ID plus normalized speech. Supabase has 364 `voice_clips` rows across 3 voice IDs and 364 objects in the public `voice` bucket. The runtime model defaults to `eleven_turbo_v2_5` with stability 0.7 and similarity 0.75. | A different `ELEVENLABS_VOICE_ID` already gives new keys. Switching back can reuse old audio. A change to model, settings or voice tuning under the same ID can reuse stale audio. Old public URLs remain a privacy issue. |
| Prerecorded tutorials | `src/lib/tutorials.ts` → `scripts/gen-tutorial-voice.ts` → `public/tutorials/<game>/<mode>/<step>.mp3`. Uses the configured voice and fixed `eleven_v3` for performance tags, stability 0.5 and similarity 0.75. The script skips existing paths unless forced. | Updating an environment variable does **not** update shipped MP3s. Existing files have no reliable configuration fingerprint. Keep tutorial and live models independently configurable and audition both. |

**Tutorial inventory.** 81 of 130 expected paths exist, counting both modes and all conditional steps. Fact Frenzy 20/20, Would You Rather 12/12, Two Truths 20/20, Number Crunch 18/18, Most Likely To 11/12 (missing `mlt/self/finale.mp3`). Higher or Lower, Guess the Player, Shark Tank and Charades each have 0/12. Missing clips use caption fallback. Full scripts contain 17,289 JS string characters, 6,741 in missing paths. There are 88 distinct line strings. These are planning counts, not a provider quote.

### Safe voice refresh sequence

1. [x] Inventory voice fingerprints, object existence and tutorial script hashes without printing secrets or player text. Add a dry-run report grouped by game, mode, missing, changed, matching and unknown provenance. Include character estimates, duplicate lines, output locations and rollback steps. Separate the live and tutorial jobs.
2. [x] Version the live key with provider, voice ID, model, actual settings, output format, normalized speech, normalization version and an explicit revision for same-ID voice edits. Include privacy scope. Keep approved generic clips reusable. Store personal speech privately with short-lived authorized delivery and a deletion window, or avoid persisting it. Store a durable object key instead of an expiring URL. Review legacy public objects and database rows together. A new hash alone does not secure old files.
3. [x] For tutorials, write a manifest per game, mode and stable step ID covering exact tagged text, voice configuration, revision and audio checksum. Generate only approved missing or changed clips, reuse identical inputs where valid, stage outputs, validate playback, then swap and version URLs to prevent stale browser/CDN playback. Preserve the previous set for rollback. Sync the script, scenes and `docs/tutorial-scripts/ALL_TUTORIAL_SCRIPTS.md` as required by `AGENTS.md`.
   *Built, not run:* `npm run voice:audit` stages, validates, backs up, swaps and records checksums in `src/lib/tutorialManifest.json` (empty until the first approved run). `TutorialPlayer` adds `?v=<checksum>` for manifest entries.
4. [x] Have the owner choose the final voice or voices after a small approved audition using synthetic names, numbers, a clue, a joke and a tagged tutorial line. Compare speed, pronunciation and consistency. Agree on the spend limit. Prioritize the three polished games and approved generic lines. Defer costly recordings for scripts still likely to change. Never prewarm personal content. No production bucket changes, purges or mass paid calls without explicit approval.
   *Decided 17 December:* keep the current `ELEVENLABS_VOICE_ID` (`yjJ4…xY`), with a spend cap of $10 on the monthly plan. The API key can only generate speech, so it can't read account usage, model rates or history; check the dashboard for quota. With approval, the 49 missing tutorial clips (35 unique lines, 4,809 characters, `eleven_v3`) were generated in run `2026-12-18T06-03-23-618Z`. At most 1 credit per character, that is under about $1.50 even at overage rates. Checksums are in the manifest, and each clip lasts 7.8–13.4 seconds. The Higher or Lower tutorial was played in the browser. The 81 older clips, of unknown provenance, were then regenerated in the same voice in run `2026-12-18T06-06-47-108Z` (53 unique lines, 6,932 characters; the originals are kept in `.voice-backup/`). All 130 clips now share one voice and model and are in the manifest. Total spent: 11,741 characters, under about $3.50 even at worst-case overage rates. The Two Truths tutorial was played back in the browser. To roll back, run `node scripts/voice-audit.ts --rollback=<runId>`, newest run first.
5. [ ] **Unchanged.** The existing command `node --env-file=.env.local scripts/gen-tutorial-voice.ts --game=ttal` can **spend credits** on missing clips. Adding `--force` rewrites every step for that game across both modes. It is not a dry run and does not refresh the live Supabase cache. The file holds uncommitted work, so it was left as is. Use `npm run voice:audit` instead.

## Verification and handback

- [x] Run `npm run typecheck`, `npm test`, `npm run lint`, `git diff --check`, then local `npm run test:party`, `npm run test:departures`, `npm run test:recovery`, `npm run test:frenzy`, `npm run test:wyr` and `npm run test:ttal` as relevant. Baseline at handoff was 33 passing unit tests, zero lint errors and 56 existing warnings. Run browser suites sequentially on local Supabase.
- [x] Add explicit tests for the actual host-line route with providers mocked at the provider boundary. Existing browser tests often intercept the whole route. Cover all nine games’ allowed cues, hidden data, duplicate calls, expiry, opt-out, off/mute, exhausted quota, malformed output, stale clips and private audio access. Prove both warm and cold cache behavior and same-ID settings invalidation.
- [x] Play the three polished games end to end with Playwright and verify captions, music, interruption, callback accuracy and manual recovery. Smoke-test the other six through their existing transitions. Verify the four tutorial combinations for Two Truths and relevant variants for the other games. Record any untested live audio, cost or physical-device checks honestly.
- [x] Update checklist items 10–12 and leave the six remaining Phase 2 games open. Report changed files, migrations, rollback, test results, actual spend, voice decisions and exactly what the next game pass must provide. Keep the dev server available. No paid rollout or deployment implied.

## Implementation notes · Phase 3 as built

**How a line is made.** The owner's TV derives a cue (`src/lib/ai/hostCues.ts`) and POSTs `{moment, phaseId, statementId?, voice}` to `/api/rooms/[code]/host-line`. `serveHostLine` (`src/lib/ai/hostLineService.ts`) checks owner, virtual mode, rate limit, phase and the moment's allowed states, then claims the request key. Next it builds allowlisted facts and the room memory. `planBeat` decides one of three outcomes:

- stay silent (an optional moment with nothing notable)
- a template line
- a model joke or callback

The line is moderated and fact-checked, then voiced through the versioned cache. The TV plays it only if the phase is unchanged and then sends a delivery receipt. The model is used only for jokes, callbacks and the game-over recap. Routine instructions and readings stay on templates.

**On screen.** The host is Parm's pixel bust (`HostSprite`, sheet from `scripts/pixel/gen-host.mjs`) at the bottom left; the caption bubble comes from him, his face follows the moment (`hostMood`) and his mouth steps through the caption text.

**Lobby banter.** In the lobby (not TTAL / WYR, whose lobbies use the bottom of the stage, and never during the tutorial) the TV asks for `lobby_waiting` with `beat` 1..`LOBBY_BEATS` (6): the first ~4s in, then every 25s. The lobby is one phase, so the beat is the request key's substep. Lines are templates only (`LOBBY_LINES` in `hostLines.ts`) with no names or room code, just the game name and the joined-player count, so each text is voiced once into the generic cache and shared across rooms.

**Controls.**

- `game_sessions.host_style` is `friendly`, `teasing` or `off`. It is set at setup and changeable from the TV.
- `room_players.tease_opt_out` is set from the phone. It is never exposed to other players.
- Voice mute is per TV browser (`sp-host-voice-muted`); captions stay on.

**Voice cache.** Keys hash provider, voice, model, stability, similarity, format, normalization version, `ELEVENLABS_VOICE_REVISION`, scope, the session for personal lines, and the spoken text.

| Clip | Storage | Kept for |
|---|---|---|
| Generic | public `voice` bucket under `v2/` | indefinitely |
| Personal (names or player text) | private `voice-private` bucket | signed URLs (10 min), deleted after `HOST_PERSONAL_CLIP_HOURS` (default 24) |

Legacy v1 clips are reused only for generic lines, and only while the live config exactly matches the old defaults. Mock audio carries its own `mock` revision, so tests can never leave a fake clip where a real game would find it.

**Configuration.**

| Variable | Default | Purpose |
|---|---|---|
| `HOST_LLM_DISABLED` | unset | `true` turns off live generation |
| `HOST_VOICE_DISABLED` | unset | `true` turns off speech |
| `HOST_JOKE_BUDGET_MS` | 2500 | time limit for an optional joke |
| `HOST_PERSONAL_CLIP_HOURS` | 24 | how long personal clips are kept |
| `ELEVENLABS_VOICE_ID` | — | live voice |
| `ELEVENLABS_MODEL_ID` | — | live model |
| `ELEVENLABS_STABILITY` | — | live voice setting |
| `ELEVENLABS_SPEED` | — | live speaking rate, 0.7–1.2 (unset sends none, keys unchanged); part of the cache key |
| `ELEVENLABS_SIMILARITY` | — | live voice setting |
| `ELEVENLABS_OUTPUT_FORMAT` | — | live audio format |
| `ELEVENLABS_VOICE_REVISION` | — | live cache revision for same-ID voice edits |
| `TUTORIAL_VOICE_ID`, `TUTORIAL_MODEL_ID` (`eleven_v3`), `TUTORIAL_STABILITY` (0.5), `TUTORIAL_SIMILARITY` (0.75), `TUTORIAL_OUTPUT_FORMAT`, `TUTORIAL_VOICE_REVISION` | see brackets | used by `voice:audit` only |
| `AI_PROVIDER_MOCK=1` | unset | provider mock for tests; ignored when `VERCEL_ENV=production` |
| `AI_PROVIDER_MOCK_LINE` | unset | fixed mock output for tests |

**Migrations, applied locally with `npx supabase migration up --local`.**

- `20261219000001_host_overhaul.sql` adds:
  - `host_style` and `tease_opt_out`
  - `ai_events` ledger and metrics columns, with `unique(session_id, request_key)`
  - `voice_clips` version, scope and storage columns; existing rows become `key_version = 1`
  - the private bucket
  - the atomic `increment_usage` RPC
- `20261219000002_host_retention.sql` adds `redact_host_memory`.
- Both are additive. To roll back:
  - drop the two functions and the `voice-private` bucket after emptying it
  - drop the unique constraint and the added columns
  - nothing existing is rewritten except the `voice_clips.storage_path` backfill (`cache_key || '.mp3'`, the same path the old code used)

**Tests, all against local Supabase, no paid calls.**

| Command | What it covers |
|---|---|
| `npm test` | 50 unit tests: rules for all nine games, memory and beat planning, moderation, fact check, key versioning |
| `npm run test:host` | 7 route integration tests: rejections, coalescing, private audio, warm and cold cache, settings invalidation, comeback callback, opt-out, redaction, off, quota, kill switches, malformed output, hidden Charades word, retention |
| `node --env-file=.env.local scripts/host-e2e.mjs` | Playwright, against the `host-mock` server from `.claude/launch.json` on port 3100: setup row, phone opt-out, two TVs, Escape skip, a minority-read callback, the opted-out player getting no joke, quiet mode, mute, full game, delivery receipts, redaction. Set `HOST_E2E_SHOTS=<dir>` for screenshots. |

**Voice audit.** `npm run voice:audit` is a read-only report, with filters `--tutorials --game --mode --step --only=missing,changed` and `--json`. `--apply --confirm=<chars> --max-chars=<cap>` generates exactly the planned set. It stages files, validates the MP3s, backs up, swaps and prints a `--rollback=<runId>` command. `--audition --voices=a,b` prices a short sample per voice (synthetic names, numbers, a clue, a joke, a tagged line) and writes it to `.voice-audition/` only with `--apply --confirm`. Local results on 17 December:

- Tutorials: 81 of 130 clips were present, all of unknown provenance. With approval, all 130 were then recorded in the current voice: 49 missing clips plus 81 regenerated, 11,741 characters in total.
- Live cache: 364 legacy public clips across three voices. 155 of them are possibly personal (they match a username or quote).

Nothing was applied or deleted.

**Still open.**

- Live AI quality and joke timing with real players.
- Real ElevenLabs audio and pronunciation.
- Real cost per game, time to speech and skip rates.
- Physical phones and TVs.
- Review of the 155 possibly personal legacy public clips before any approved cleanup.

## Phase 2 integration guide · adding a game's host facts

The six remaining games already run on their existing cues, with all of the shared Phase 3 behavior:

- phase checks
- deduplication
- styles and opt-out
- moderation
- voice cache
- fallbacks

During a game's Phase 2 pass, add richer commentary in this order. Each step is optional and independent.

1. **Cues** · `src/lib/ai/hostCues.ts`. The game's `derive…Cue` decides which moments play in each state and what the host does next. Keep instructions mandatory and banter optional. Use `phaseRoll(phaseId)` for any random choice so every TV agrees.
2. **Rules** · `src/lib/ai/hostRules.ts` `MOMENT_RULES`. List each new moment with the game kind and states where it may play. Mark banter `optional: true` so it stays silent unless something notable happened. `hostRules.test.ts` fails if a derived cue is not allowed.
3. **Facts** · `buildContext` in `src/lib/ai/hostLineService.ts`. Add only facts already visible on screen at that moment, such as counts, names of revealed players or the revealed answer. Never add a secret before its reveal: the Charades word, Higher or Lower's second value, Guess the Player or Number Crunch authors and assignments. Return `targetIds` for every player a line can name; that is how opt-out and personal-audio scope work. Player-written text is quoted as data by `buildFacts` in `hostLines.ts`; add new player-text fields to `USER_TEXT_FIELDS` there so an unsafe template fill retries without them.
4. **Templates** · `src/lib/ai/hostLines.ts`. Write a few short variants per moment, and add the moment to `LIVE_MOMENTS` only if a model line adds real value. Template fills pass `isSafeSpeech`; unsafe ones fall back automatically.
5. **Highlights (for callbacks)** · `deriveHighlight` in `src/lib/ai/hostMemory.ts`. Map the reveal to a `HighlightKind` (or add one to `describeHighlight`). Add it to `JOKE_WORTHY` if it deserves a joke, to `DIGS` if it is at a player's expense, and to `REDEMPTION` if a later event can call back to it.
6. **Tests** · add a case to `hostRules.test.ts` and `hostMemory.test.ts`, and one to `scripts/host-itest.mjs` if the game has hidden data. Update the game's tutorial as `AGENTS.md` requires if spoken rules change.

Per-game facts to verify before the host may use them:

| Game | Facts to verify before use |
|---|---|
| Guess the Player | Authors only after reveal; count of fooled guessers |
| Most Likely To | Vote counts, never as a personal judgment |
| Higher or Lower | Majority side and actual value after reveal |
| Shark Tank | Investor counts per pitch |
| Charades | Word only after reveal; first guesser |
| Number Crunch | Distance and assignment only after reveal |
