# Pixel FX (`src/components/pixel/fx`)

Pixel-art particles, game-feel helpers and stepped CSS sprite FX (art bible:
`docs/PIXEL_ART.md` §7-8). Showcase: `/dev/pixel?section=fx` (`&demo=1` auto-fires).

## API

```ts
import { FxLayer, fx, shake, hitStop, flash, afterimage, ScreenTransition, PixelCounter, useCountUp } from "@/components/pixel/fx";
```

| API | What it does |
|---|---|
| `<FxLayer />` | Mount once per page (host `/screen`, phone `/play`). Owns the shared fixed canvas (z-index 45, `pointer-events: none`). Unmount clears every particle and emitter. Optional: without it the first emit creates a body canvas that removes itself when idle. |
| `fx.emit(preset, x, y, opts?)` | Fire a preset at viewport CSS coords (`e.clientX/Y`). |
| `fx.at(el \| DOMRect, preset, opts?)` | Fire at the centre of an element; `opts.w/h` default to its size (teleport uses them). Null-safe. |
| `fx.ambient(name, opts?) => stop()` | Start `stars` / `embers` / `fireflies` / `confettiRain`. Call `stop()` in your effect cleanup. |
| `fx.clear()` | Kill all particles and emitters now. |
| `shake(intensity=2, ms=200, target=.pixel)` | Stepped screen shake, max 2 art px. Skipped below 1024px wide (never shake phone controls). |
| `hitStop(ms=75, target=.pixel)` | Freezes CSS animations under target (`.px-hitstop`) and the particle engine, clamped to 90ms. Framer Motion tweens are not paused. |
| `flash()` | Full-screen cream flash, 2 frames (~80ms). Throttled to < 3 Hz. Reduced motion: one faint static frame. |
| `afterimage(el, ms=250)` | Ghost trail: drops stepped-fading clones of `el` every 50ms while it moves. |
| `<ScreenTransition trigger={x} variant="dissolve" \| "iris" \| "none" />` | When `trigger` changes the screen starts covered (before paint) and uncovers in 8 steps (~360ms). Put it once near the screen root with `trigger={session.state}`. `"none"` skips the wipe: MainScreen uses it for every game's question phase, which pops in instead. |
| `<PixelCounter value={n} />`, `useCountUp(n, {steps, stepMs})` | Stepped roll to the new value (8 steps x 60ms); changed digits drop in with `.px-digit`. |
| `<Confetti count />` (`src/components/game/Confetti.tsx`) | Same props as before; now a steady pixel confetti rain via `confettiRain`. |

`opts`: `count` (clamped per preset), `color` (palette ramp: `mustard`, `tomato`,
`teal`, `coral`, `grape`, `leaf`, `sky`, `cream`, `ink`), `dir` (speedLines),
`w`/`h` (art px), `rate` (ambient per second).

Everything is a no-op on the server. Under `prefers-reduced-motion: reduce` particles,
shake, hit-stop, afterimage, transitions and counter rolls are off; `flash()` shows one
subtle static frame.

### Presets

`burst`, `sparkle`, `smoke`, `dust`, `confetti`, `shockwave`, `speedLines`,
`impactFlash`, `teleport`, `spawnPoof`, `despawnPoof`. Ambient: `stars`, `embers`,
`fireflies`, `confettiRain`.

### CSS utilities (`src/styles/pixel/fx.css`, all stepped)

`.px-pop` (4-frame entrance, 160ms), `.px-bounce`, `.px-float`, `.px-blink` (1 Hz),
`.px-flash` (single hit flash), `.px-shake`, `.px-digit`, `.px-stagger`. Stagger with
`style={{ "--i": index }}` (60ms per item). Offsets use `var(--px)`. Replay a one-shot
by re-keying the element.

## Recommended effect per game moment

| Moment | Big screen (`/screen`) | Phone (`/play`) |
|---|---|---|
| Buzz-in | `fx.at(nameplate, "impactFlash")` + `"speedLines"` toward the buzzer, `hitStop(70)`, `shake(1)` | `.px-pop` on the "You buzzed" stamp |
| Correct | `hitStop(80)`, `fx.at(answer, "burst", {color:"teal"})` + `"shockwave", {color:"teal"}`, `"sparkle"` on the player's stand, `flash()` | `fx.at(card, "sparkle", {color:"leaf"})` |
| Wrong | `fx.at(answer, "smoke")`, `.px-shake` on the answer panel, `.px-flash` on the player | `.px-shake` on the result card (no screen shake) |
| Reveal (answer / lie / majority) | `<ScreenTransition variant="iris">` on the phase change, then `hitStop(75)` + `"shockwave"` on the revealed item, `.px-pop` with `--i` stagger for the results | `.px-pop` on the result |
| Vote / answer locked | `fx.at(playerChip, "sparkle", {count:3})` + `.px-bounce` on the chip | `fx.at(button, "dust")` + `.px-pop` on the locked stamp |
| Score up | `<PixelCounter value={score}/>`, `fx.at(scoreEl, "sparkle")` | `<PixelCounter/>` |
| Round start | `<ScreenTransition trigger={state}/>` (dissolve) + `.px-pop` on the round banner, `"speedLines"` behind it | `.px-pop` on the banner |
| Winner / podium | `<Confetti/>` + `fx.at(winner, "burst")` + `"shockwave"`, `shake()`, `flash()` once; `fx.ambient("stars")` while on podium | `<Confetti count={50}/>` |
| Player join | `fx.at(avatar, "spawnPoof")` (or `"teleport"`) + `.px-pop` | — |
| Player leave | `fx.at(avatar, "despawnPoof")` before removing | — |
| Backdrop ambience | `fx.ambient("fireflies")` (forest), `"embers"` (campfire), `"stars"` (rooftop/console) | none (keep phones calm) |

Rules: shake only on the big screen; hit-stop only on big moments (one per beat);
never more than one `flash()` per moment; particles must clear in < 1s over text.

## Perf / internals

- `engine.ts`: one canvas at viewport / art-px (`/4` >= 1024px, `/3` >= 640px, `/2`
  phones) upscaled with `image-rendering: pixelated`, smoothing off, integer-snapped
  rects. Fixed pool of 400 preallocated particles (swap-remove, no per-frame allocation;
  spawns beyond the cap are dropped). rAF runs only while particles or emitters are
  alive. Colours come only from `PALETTE` and fade by stepping through a ramp (no alpha).
- Self-check: `node --test src/components/pixel/fx/engine.test.ts` (pool cap/reuse,
  palette-only colours for every preset, integer rects).
