# Website pages QA: pixel-art skin (feature/pixel-art-overhaul)

Independent review of the public pages on `http://localhost:3000` (dev server). Every
page was loaded at 1280x800, 1366x768, 1440x900, 1512x982, 1024x768 and 390x844 in headless
Chrome. Each page was scrolled top to bottom first so that the scroll-reveal content fires.

Screenshots are in `docs/pixel-art/site/qa/pages/`:
- full-page shots: `<vw>x<vh>-<page>.png`
- viewport-by-viewport slices: `views/<vw>x<vh>-<page>-<n>.png`
- 2x zooms: `zoom-*.png`

## Automated checks (all 16 routes x 6 sizes)

| Check | Result |
|---|---|
| Horizontal overflow (`scrollWidth > innerWidth`) | **None** at any size |
| Content crossing its `<section>` | **None real.** Every hit was one of two expected cases. (1) Closed `<details>` answers on /help and the FAQs, which still report a box. (2) Cards and chips inside the intended horizontal scrollers (`.site-shelf-track` and the store chip row on phones) |
| Clipped text or buttons | None, outside the store shelf scroller |
| Cream-on-cream contrast (the `site.css` h2 + p rule) | **Not occurring.** The override in `site-pages.css:512-517` resets the colours inside panels. Fails found: store badges only (P3-1) |
| Console | 0 errors, 0 hydration errors. Only "AudioContext was not allowed to start" warnings, on every page |
| Phone tap targets under 44px | Footer "Help" is 36x44. Inline prose links are 22-24px tall (normal for links inside text) |
| `/store/halloween-howl/checkout`, `/store/library` | **Not reviewed.** Both redirect to `/login` when signed out, and creating an account was out of scope |

## P1: broken or clearly visible

1. **How It Works hero: the TV's scanline glass draws over the phone.** At every size, a dark
   2px rectangle (the TV screen's inset edge) cuts across the top-left of the phone and partly
   covers the "H" key.
   - Screenshots: `zoom-1280-hiw-hero-device.png`, `views/390x844-how-it-works-0.png`
   - Cause: `.site-tv-glass` has `z-index: 3` (`src/styles/pixel/site.css:390`), and
     `.site-howset .site-phone` (`src/styles/pixel/site-pages.css:333`) has no z-index.
     The home page avoids this because `.site-stage > .site-phone` sets `z-index: 4`.
   - Fix: add `z-index: 4` to `.site-howset .site-phone`.

2. **/occasions and /pricing: the scenery strip cuts the SCREEN PARTY sign in half.** These
   pages use `scene="podium"` with `--row: 84`, which frames the searchlights. At every laptop
   size the strip ends partway down the sign, so only the top of "SCREEN" shows and "PARTY"
   is lost:
   - 1366: 30px of the 81px sign cut off
   - 1440: 23px cut off
   - 1512: 66px of the 108px sign cut off
   - 1024: the bottom is also cut

   The searchlight beams are also cut at the top edge, and the buildings sit on nothing.
   On phones the strip is mostly empty sky.
   - Screenshots: `zoom-1512-occasions-strip.png`, `zoom-1512-pricing-strip.png`,
     `views/1280x800-occasions-0.png`, `views/1280x800-pricing-0.png`,
     `views/390x844-occasions-0.png`
   - Source: `src/styles/pixel/site-pages.css:507` (`.site-pagehead[data-scene="podium"] … --row: 84`),
     `src/app/(public)/occasions/page.tsx:35`, `src/app/(public)/pricing/page.tsx:113`
   - Fix: pick a `--row` that puts the whole sign and the roof line inside the strip, as the
     lobby pages (/games, /occasions/house-parties) do. Or move the sign out of the cropped
     band.

## P2: noticeable polish

1. **The store and the in-game screens call a game "Number Crunch", but the marketing site calls
   it "Number Rating".** The 90s Throwback pack's chips and Halloween Howl's "What's inside"
   card say "Number Crunch". /games, the home cards and the footer say "Number Rating".
   - Screenshots: `views/1280x800-store-0.png`, `views/1280x800-store-halloween-howl-1.png`
   - Source: `src/lib/store.ts:18` and `src/lib/games.ts:411`. The tutorials and `MainScreen.tsx:64`
     also use "Number Crunch".

2. **Pricing (1024-1440): the plan buttons wrap unevenly.**
   - At 1280-1440, "Get a Party Pass" and "Choose Pro Host" wrap to two lines, while
     "Host free" and "Start Party+" stay on one. The buttons in the row end up different heights.
   - At 1024, three of the four wrap.
   - Screenshots: `views/1280x800-pricing-1.png`, `views/1024x768-pricing-1.png`
   - Source: plan cards in `src/app/(public)/pricing/page.tsx`. Fix with shorter labels, a
     smaller button font, or a 2x2 grid below about 1300px.

3. **Pricing on phones: the comparison table hides half its columns with no hint.** The table
   is `min-w-[36rem]` inside an `overflow-x-auto` panel (605px of content in a 342px box). Only
   Free and Party Pass show, "Once" sits flush against the panel edge, and nothing tells the
   reader they can scroll.
   - Screenshot: `views/390x844-pricing-4.png`
   - Source: `.site-compare` in the pricing page. Options: a sticky first column, an edge fade,
     or stacked per-plan rows on phones.

4. **Store (1280x800, 1366x768): the featured banner is taller than the screen.**
   - The art panel is about 765px tall, so "See the pack" and the price sit right at the fold.
   - The carousel controls and the search bar are below the fold.
   - Screenshots: `views/1280x800-store-0.png`, `views/1280x800-store-1.png`
   - Source: featured hero in `src/app/(public)/store/page.tsx`. Cap the art's height or its
     aspect ratio on laptop screens.

5. **Store on phones: the scrollers bleed past the page gutter with no affordance.** The
   category chip row and the "On sale now" shelf cut the next item mid-word (for example "B…"),
   and the search placeholder is truncated ("…or spor").
   - Screenshot: `views/390x844-store-1.png`
   - Source: `.site-chip` row, `.site-shelf-track`

## P3: nits

1. **Store badges fail AA contrast.**
   - The cartoon "-33%" sale stickers are cream `#f5ecd4` on tomato `#e2493b`: 3.40:1 at 18px.
   - The pixel "FEATURED" / "DEALS END SOON" badges are `#fffaf0` on `#e2493b`: 3.84:1 at 16px.
   - Screenshots: `views/1280x800-store-1.png`, `views/1280x800-store-2.png`
   - Source: `.site-store-note` and the card discount sticker. Darkening the red (for example
     `--p-red-4`) fixes both.
2. **The night star tile's 3x3 "+" sparkles show through long prose** ("About the technology"
   on /virtual-host), where they read like stray punctuation between words.
   - Screenshot: `views/1280x800-virtual-host-2.png`
   - Source: `.site-night` background tile, `site.css:150`
3. **The Virtual Host plan table mixes two value fonts.** "3 (free in beta)" is set in the
   chunky score font, while the other rows read as plain numbers.
   - Screenshot: `views/1280x800-virtual-host-2.png`
4. **Fact Frenzy / TTAL / Virtual Host on phones: the stage strip shows only the middle of the
   stage.** No pillars are visible and the audience heads are cut at the bottom. It reads as
   an empty band.
   - Screenshot: `views/390x844-games-fact-frenzy-1.png`
5. **Footer "Help" link is 36px wide on phones** (under 44px). Source: `.site-footer-link`.
6. **AudioContext warning on every marketing page.** UI sounds create an AudioContext before
   any user gesture. This was already noted in QA_HOME.

## Checked and fine

- **Hero containment on the home page.** At 1024, 1280, 1366 and 1512, the hero section runs
  84 to 976px (84 to 945px at 1024). "Host a free game" ends at 792px (761px at 1024), above
  the brick band at every size. At 1280x800 it sits right at the fold but inside its section.
- **Strips on the lobby/rooftop and stage pages.** /games, /occasions/house-parties,
  /games/[slug] and /virtual-host frame the strips cleanly at every laptop size; the sign and
  rooftop are whole.
- **Panels on band sections.** Section headings and leads on band surfaces, and the cream
  panels inside them, have correct contrast.
- **Help and legal pages.** /help, /privacy and /terms show no layout problems.
