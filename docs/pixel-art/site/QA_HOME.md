# Home page QA: pixel-art redesign (commit 7d08c2e)

Independent review of `http://localhost:3001/` (dev server, Turbopack) at 1440x900,
1920x1080, 1024x768 and 390x844, plus reduced motion and the shared nav/footer on
/games, /pricing, /how-it-works, /virtual-host and /store. Screenshots: `docs/pixel-art/site/qa/`.

## Verdict

**It ships as a credible indie-game landing page, with fixes needed first.** The hero
(a CRT showing a live Higher-or-Lower round, a phone controller, the night rooftop), the
storyboard strip, and the game cards each showing that game's world are consistent and
look deliberate. Edges are crisp, there are no rounded or rotated leftovers inside
`.pixel`, there is no horizontal overflow at any width, hero CLS is 0, focus rings show
on every control, and with reduced motion nothing animates and all content is visible.

What holds it back:
- Pixelify Sans draws **"5" so it looks like "S" or "8"**, so the player limits are misread.
- Reduced motion causes a **hydration mismatch**, which this commit introduced.
- **Escape does not close the mobile menu.**
- Press Start 2P is set at sizes that are not multiples of 8 (soft text). The CTAs with
  the smallest labels on the page are the most important ones.
- The pricing cards have no buttons.

No blockers. None of the other public pages is broken.

## Measurements

| Check | Result |
|---|---|
| h1 count / heading order | 1 h1; h2 > h3 in order, nothing skipped. Step h3 names read "1Open a room…" because the badge is inside the h3 (aria-hidden, so screen readers are fine) |
| Images / SVG | no `<img>`; every decorative SVG and stage is `aria-hidden` (HeroStage, storyboard visuals, card thumbs, arcade cast) |
| Contrast (getComputedStyle) | hero lede 16.0:1, card body 9.3:1, card meta 8px `#6b5a3e` on cream 5.65:1, footer caps 6.0:1, nav 15:1, join error `#a8302a` on cream 5.71:1. All pass AA |
| Focus ring | 4px mustard `#f7c843` + 8px offset on every control. Against cream (FAQ summary, join input) it is about **1.4:1**, below the 3:1 non-text minimum |
| Tap targets (390) | all ≥44px tall; footer "Help" is 36px wide |
| Overflow | scrollWidth = innerWidth at 390/1024/1440/1920 |
| CLS (hero) | 0.000 at every width |
| Animations at rest (1440, top of page) | 137 registered, **16 running**, 117 paused off-screen or until hover. Hover/focus on a card switches its 7 thumb animations from paused to running (works) |
| Reduced motion | 0 animations, 0 hidden elements after a full scroll. One hydration error (see M2) |
| First load (dev) | 131 requests. 95 are CSS-background PNG layers (**all 9 game worlds + hero + 16 avatars**, about 490 KB on disk, all fetched eagerly), 7 preloaded woff2 (126 KB), `click.wav` 172 KB. JS sizes are dev/Turbopack and not representative |
| Console | 0 errors normally. 2x "AudioContext was not allowed to start" (UiSounds preloading on a marketing page). 1 hydration error under reduced motion. The expected 404 from `/api/rooms/ABCD/state` for a fake code |
| Join form | empty submit shows "Type the code from the big screen." (role=alert, aria-invalid). `abcd` is uppercased to ABCD, then "No room with that code, double-check it!" and the page stays put. Same behaviour as before |
| FAQ | `<details>`: Enter and Space both toggle; the stepped plus becomes a minus |
| Mobile menu | opens and closes with the burger (aria-expanded updates), Tab moves into the links, **Escape does nothing** |

## Issues (prioritised)

### Major

**M1. Digits in Pixelify Sans: "5" reads as "S"/"8" (hero, pricing, FAQ, footer).**
"Free for up to 5 players" reads as "up to S players". The Free card's "Up to 5 players"
and "Pro Host covers up to 50 players" read as 8 and 80, so the core price/limit message
is wrong at a glance. Confirmed in `qa/zoom-digit-5.png`; the DOM text is "5".
Files: `src/app/(public)/page.tsx:200`, `:127`, `:320` (and every `font-hand` digit).
Fix: wrap numbers in body copy in `<span className="font-score">` (Press Start 2P, at a
multiple of 8px), or make a `.num` class that does this. The simplest global option is a
`unicode-range` @font-face that sends digits 0-9 to Press Start 2P (or another pixel face
with an open 5) inside `.pixel`.

**M2. Reduced motion: hydration mismatch, and reveal content is server-rendered at opacity 0.**
`useReducedMotion()` is `null` on the server and `true` on the client, so `RevealItem`
switches variants during hydration. React logs "A tree hydrated but some attributes …
didn't match" (opacity "0" / translateY(16px) on the server, 1 on the client) and does not
patch it up. Independently of that, every RevealItem (game cards, plans, host, CTA) ships
`opacity:0` in the HTML, so no-JS readers and the time before hydration see blank
sections. This commit introduced it; the old reduced variant also started at opacity 0, so
it did not mismatch.
File: `src/components/public/Reveal.tsx:14-17, 40-46`.
Fix: always pass the same `item` variants and handle reduced motion with
`<MotionConfig reducedMotion="user">` or a CSS `@media (prefers-reduced-motion: reduce)`
override that sets `opacity:1; transform:none !important` on the reveal items. Better
still, drive the reveal with a CSS class and `animation-timeline`/IntersectionObserver so
the SSR HTML is visible.

**M3. Escape does not close the mobile menu, and focus is not managed.**
File: `src/components/public/PublicNav.tsx:22-95`.
Fix: add a `keydown` listener while `open` that runs `setOpen(false)` and focuses the
burger on Escape. Add `aria-controls="mobile-nav"` on the button and `id` on the nav.
Also close the menu when the route changes (pathname effect).

**M4. Press Start 2P set at 10/12px breaks the art bible's 8px grid (soft glyphs), and the
key CTAs carry the smallest labels.**
PIXEL_ART.md:101 says Press Start sizes snap to 8/16/24. Measured: nav and footer "JOIN A
GAME"/"HOST FREE" at 12px (`site.css:94`), "GOT A ROOM CODE?" at 12px (`:144`), step
numbers at 12px (`:541`), "SEE HOW IT PLAYS" at 10px !important (`:730`), plus the 12px
media-query overrides at `:358, :457, :667, :823, :994, :1018` and `ui.css:548` (`.link-label`).
At 12px each font pixel is 1.5 device px, so edges smear. The nav's main conversion
buttons also end up visually weaker than the 18px nav links beside them (hierarchy
inversion).
Fix: use 8px or 16px only. For the `site-btn--sm` CTAs use 16px Press Start, or switch
them to Pixelify 700 at 18-20px like the hero buttons. Make card meta ("3+ PLAYERS", which
currently wraps to two 8px lines) a single line at 8px, or drop it into the badge row.

**M5. Pricing cards have no action, and the pricing footnote mixes fonts.**
Three plan cards with no CTA each; the only exit is "Compare all plans". That link renders
in Press Start caps, larger than and on a different baseline from the Pixelify sentence
before it ("…50 players.COMPARE ALL PLANS").
Files: `src/app/(public)/page.tsx:299-324`.
Fix: add one `px-btn` per card ("Start free" → /signup, "Get a Party Pass" →
/pricing#party-pass, "Go Party+" → /pricing), and make the footnote link
`font-hand underline` at the same size, or put it on its own line as a button.

### Minor

**m1. Hero lobby sign is cropped to "EN" at 1024-1599px.** At 1440 the fragment on the
left edge reads as a rendering glitch, not a crop. At 1920 the full "SCREEN PARTY" sign
reads well; at 1024 it is off-canvas entirely, which is fine. Cause: the backdrop is
pinned right at ≥1024 (`site.css:117-126`). Fix: pin right only from about 1600px, or keep
the right pin and hide the sign layer below 1600px.

**m2. Phone (390): the controller covers the 4th TV voter; at 1024 it covers half of
it.** This is acceptable as a "phone in front of TV" depth cue, but the cut-off sprite
looks accidental. Fix: at <1024px render 3 voters (`VOTERS.slice(0,3)` via a CSS
`:nth-child(4){display:none}` in the phone media query), or shift `.site-hol-voters`
left by one slot. File: `src/components/public/HeroStage.tsx:11-16`, `site.css:324-340`.

**m3. 1024x768: the headline breaks into 4 lines ("Party / games / for the / big screen")
and the join form starts at the fold.** Fix: lower the clamp floor at `lg`
(`site.css` `.site-h1` `clamp(2.75rem, 7vw, 4.75rem)`, so 7vw ≈ 72px at 1024 is too big)
to about 5.5vw between 1024 and 1279px.

**m4. Focus ring on cream surfaces has about 1.4:1 contrast** (FAQ summary sits inside a
cream panel, join input inside the cream join panel). Fix (`ui.css:429-433`): on cream
contexts use an ink outline (`.panel :focus-visible, .site-faq summary:focus-visible
{ outline-color: var(--p-ink-4) }`).

**m5. FAQ panels use the cartoon token `var(--cream)` inline**, which shows a whiter
cream than the other pixel panels (`PublicFAQ.tsx:37`). The cartoon chevron SVG is still
in the DOM (hidden by `.cartoon-only`). Fix: drop the inline style inside `.pixel` (let
`.panel` paint `--p-cream-2`).

**m6. "VIRTUAL HOST" badge on all 9 cards** adds noise and tells the visitor nothing
(every game supports it), and it starts every card link's accessible name ("Virtual Host
Buzz-in trivia Fact Frenzy …"). Fix: drop it from the home grid, or mark it
`aria-hidden` and say it once in the section sub-heading (`PublicGameCard.tsx:58-65`).

**m7. Every game world is fetched on first load.** 95 background PNGs (all 9 scene
layer sets), mostly below the fold, about 490 KB on disk. Small per file, but it is the
bulk of the request count. Fix: render `<PixelBackdrop>` in `.site-thumb` only after the
card is near the viewport (IntersectionObserver or `content-visibility:auto` plus
`contain-intrinsic-size` on `.site-thumb`). Alternatively, use one pre-composited
thumbnail PNG per game and keep the layered scene for hover.

**m8. Phone page is about 10,800px tall**, and the games grid alone is about 3,400px
(9 full cards). Fix: below `sm`, use a horizontal snap-scroll row of cards, or show 4
cards plus a "See all 9 games" button.

**m9. Footer at 390: "NO APP · NO CONSOLE · JUST BROWSERS" wraps as "JUST / BROWSERS".**
Fix: `text-wrap: balance`, or drop the separators below `sm` and stack three lines.
The footer's tiny 12px Press Start "HOST FREE"/"JOIN A GAME" buttons in 240px-wide boxes
look unfinished (same fix as M4).

**m10. Storyboard phone mini-boxes ("H 4 Y U") are about 5px glyphs, which do not read.**
Fix: show 2-3 boxes at 8px, or drop the characters and keep the caret
(`page.tsx:83-90`, `site.css:597`).

**m11. Join error pushes the layout.** The error line grows the form by about 36px and,
because the grid is `items-center`, the TV jumps down 18px. Fix: reserve the error line
(`min-h-[1.75rem]` with `visibility`), or `items-start` on the hero grid at lg.

**m12. Host band is sparse at 1440:** a 128px wizard in a 480px-tall band with a
detached speech bubble. Fix: scale the sprite 2x on `md+` (integer, 256px), or put the
bubble beside the wizard.

**m13. Marketing page pulls in game audio.** `UiSounds` (`src/app/layout.tsx:116`)
preloads `click.wav` (172 KB, uncompressed WAV) on every page and logs AudioContext
autoplay warnings twice. This is pre-existing. Fix: lazily create the context on first
pointerdown, and ship .ogg/.mp3 at a few KB.

**m14. Seven font files are preloaded on every route** (the uncommitted `layout.tsx`
change removes `preload:false` for Pixelify/Press Start). That is right for the home
hero, but it also preloads the cartoon fonts (Luckiest Guy, Gochi Hand, Oswald) that the
pixel home no longer uses above the fold. Fix: keep the pixel preloads and set
`preload:false` on the cartoon display/hand fonts, since the in-game `.stage` pages load
them on use.

### SEO (mostly pre-existing, cheap to fix while here)

- **Title duplicated:** "Free Party Games for the Big Screen | ScreenParty · ScreenParty".
  The root template (`layout.tsx:58`) appends `· ScreenParty` to page titles that already
  end in `| ScreenParty` (`page.tsx:17`; same on /games, /pricing, /how-it-works,
  /virtual-host, /store). Fix: `title: { absolute: … }` on the home page, or drop the
  `| ${BRAND_NAME}` suffix from page titles.
- **Home `openGraph` replaces the root one:** the home page has no `og:image`, `og:type`,
  `og:url` or `og:site_name` (`page.tsx:20-24`; Next does not deep-merge `openGraph`).
  Fix: spread the shared fields, or delete the page-level `openGraph` and rely on the
  title/description.
- **JSON-LD `SearchAction` targets `/games?q=`, which the games page does not handle**
  (`page.tsx:154-158`). Remove it.

## Other public pages (shared nav/footer)

/games, /pricing, /how-it-works, /virtual-host and /store at 1440 and 390: nothing is
broken. Pixel nav and footer render, the active link gets its underline, no overflow,
1 h1 each, no console errors. They are still the cartoon `.stage` look under a pixel nav
(expected for now), so the jump in typography from the pixel nav to the Luckiest Guy
headlines is obvious. The home pricing card values match /pricing (5 / 20 / 50) in the
DOM, but M1 makes them look different.
