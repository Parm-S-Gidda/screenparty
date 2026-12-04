// Run with: node --test src/components/pixel/fx/engine.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_COLORS, MAX_PARTICLES, Pool, artScale, circlePoints, render, toArt, type ParticleInit } from "./engine.ts";
import { ambients, presets, type PresetName } from "./presets.ts";

test("pool caps live particles and reuses the same objects", () => {
  const pool = new Pool();
  const objects = new Set(pool.items);
  for (let i = 0; i < MAX_PARTICLES + 100; i++) pool.spawn({ life: 0.1 });
  assert.equal(pool.alive, MAX_PARTICLES);
  assert.equal(pool.spawn({}), null);
  pool.update(0.2); // all expire
  assert.equal(pool.alive, 0);
  const p = pool.spawn({ life: 1, x: 5 });
  assert.ok(p && objects.has(p), "spawned particle comes from the preallocated pool");
  assert.equal(p.age, 0);
  assert.equal(pool.items.length, MAX_PARTICLES);
});

test("swap-remove keeps survivors alive", () => {
  const pool = new Pool(4);
  pool.spawn({ life: 0.05 });
  pool.spawn({ life: 1, x: 7 });
  pool.spawn({ life: 0.05 });
  pool.update(0.1);
  assert.equal(pool.alive, 1);
  assert.equal(pool.items[0].x, 7);
});

test("every preset and ambient emits palette-only colours within its cap", () => {
  for (const name of Object.keys(presets) as PresetName[]) {
    const out: ParticleInit[] = [];
    presets[name]((p) => out.push(p), 50, 50, { count: 10_000, w: 40, h: 40 });
    assert.ok(out.length > 0 && out.length <= 150, `${name} emitted ${out.length}`);
    for (const p of out) for (const c of p.ramp ?? []) assert.ok(ALL_COLORS.has(c), `${name}: ${c} not in palette`);
  }
  for (const make of Object.values(ambients)) {
    const out: ParticleInit[] = [];
    for (let i = 0; i < 20; i++) make().spawn((p) => out.push(p), 300, 200);
    for (const p of out) for (const c of p.ramp ?? []) assert.ok(ALL_COLORS.has(c), c);
  }
  for (const ramp of [presets.burst, presets.sparkle].map((f) => {
    const out: ParticleInit[] = [];
    f((p) => out.push(p), 0, 0, { color: "teal" });
    return out[0].ramp ?? [];
  })) assert.ok(ramp.every((c) => ALL_COLORS.has(c)));
});

test("render draws only integer, grid-snapped rects", () => {
  const pool = new Pool();
  for (const name of Object.keys(presets) as PresetName[]) presets[name]((p) => pool.spawn(p), 33.3, 41.7, {});
  pool.update(0.037);
  const rects: number[][] = [];
  const fills = new Set<string>();
  const ctx = {
    fillStyle: "" as string,
    fillRect(...a: number[]) { rects.push(a); fills.add(this.fillStyle); },
  };
  render(ctx as never, pool);
  assert.ok(rects.length > 0);
  for (const r of rects) assert.ok(r.every(Number.isInteger), `non-integer rect ${r}`);
  for (const c of fills) assert.ok(ALL_COLORS.has(c), c);
});

test("art scale and snapping", () => {
  assert.equal(artScale(1920), 4);
  assert.equal(artScale(800), 3);
  assert.equal(artScale(390), 2);
  assert.equal(toArt(101, 4), 25);
  assert.ok(circlePoints(5).every(([x, y]) => Number.isInteger(x) && Number.isInteger(y) && Math.abs(Math.hypot(x, y) - 5) < 1));
});
