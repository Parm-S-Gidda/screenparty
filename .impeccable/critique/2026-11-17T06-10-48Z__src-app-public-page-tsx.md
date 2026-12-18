---
target: landing page
total_score: 21
max_score: 36
na_heuristics: 7
p0_count: 1
p1_count: 3
target_identity: "file:/Users/parmgidda/Desktop/Projects/screenparty/src/app/(public)/page.tsx"
target_fingerprint: "sha256:9539f44fe3085bb7818b2104232818ed82907c8fe01c3f7360e63dbf4f3b462e"
target_path: /Users/parmgidda/Desktop/Projects/screenparty/src/app/(public)/page.tsx
timestamp: 2026-11-17T06-10-48Z
slug: src-app-public-page-tsx
---
# Critique: landing page (src/app/(public)/page.tsx)
Method: dual-agent (A: design review · B: detector + browser overlay)

## Heuristics (21/36, 58%, Acceptable; 7 n/a)
1 Status 2: bad-code error ~4s, not announced (no aria-live); native tooltip on empty submit
2 Real world 3: Party Pass says "Virtual Host games per month" for a 24h pass; "1+ players"
3 Control 3: mobile menu lacks Esc/outside-tap close
4 Consistency 2: "host free" CTA has 4 labels; primary button color varies (mustard/ink/teal)
5 Error prevention 2: code input accepts any chars, no length/charset filter
6 Recognition 3: FAQ summaries have no expand chevron
7 n/a (marketing page)
8 Aesthetic/minimal 1: "No app"/"Nine games" repeated ~5x; 17 phone screens long; Why section duplicates trust strip
9 Error recovery 2: low-contrast error, no aria-invalid/describedby
10 Help 3: FAQ good; 5-player free cap buried

## Specificity
Skin is authored (panels, btn-rough, mascots, game-show copy); skeleton is generic SaaS template. No gameplay shown anywhere; 9 game cards share one placeholder star.
Detector: CLI 0 findings (did not scan globals.css). Browser overlay: 102 on / (70 hard-offset-shadow = intentional style, false positive; 18 undersized 9-10px text; 12 low-contrast; 1 straggler; 1 unbalanced heading; 1 nested card). /pricing: 62, same shared causes.

## Priority issues
- [P0] Virtual Host bullet list #4a4460 on #191624 = 1.9:1, page.tsx:399 -> use muted-foreground/cream
- [P1] Hero CTA contrast + no focus: teal "Host a free game" 2.5:1 (page.tsx:218); input outline-none (LandingJoinForm.tsx:45); .btn-rough no :focus-visible (globals.css:215); label 3.4:1
- [P1] No product proof: placeholder art on all game cards (PublicGameCard.tsx:15-37), no TV+phones hero visual; 18 buttons in game grid
- [P1] Hero hierarchy + trust: wordmark <p> larger than H1 (page.tsx:191/198); "Up to 50 players" hardcoded beside "Free to start" (page.tsx:239) while free = 5
- [P2] Landing pricing too heavy (4 tiers, ~2100px mobile), Party Pass "per month" copy (PricingSection.tsx:41)

## Personas
Jordan: two equal hero panels, "Play Free" needs an account, Virtual Host unexplained, FAQ no chevron.
Riley: input accepts "!", 50 vs 5 players, 1+ players, per-month on 24h pass, endless 360° spins.
Casey: 13.5k px page, 2-col cramped cards with 10px buttons, 36px hamburger, 25px FAQ rows, no sticky join/host CTA.

## Minor
Repeated star dividers (8x); identical section headers; Occasions chips read as link farm; INK constant redefined in 4 files; hero scrim fighting its own mascots; motion is only infinite ambient float, no entrances/reveals.

## Questions
Why isn't 5 seconds of real gameplay the hero? Who is the page for: player with a code or paying host? Does "Free party games" survive a free tier capped at 5?
