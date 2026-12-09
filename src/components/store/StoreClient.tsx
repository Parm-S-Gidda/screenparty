"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { PackArt } from "./PackArt";
import { PackCard, PriceTag } from "./PackCard";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { PACK_GAME_LABELS, isNew, onSale, priceOf, type PackGame, type StorePack } from "@/lib/store";
import { IconArrowLeft, IconArrowRight } from "@/components/pixel/icons";

const SPRING = { type: "spring", stiffness: 420, damping: 26 } as const;

type Filter = "all" | "sale" | "new" | "owned" | `tag:${string}`;
type Sort = "featured" | "newest" | "price-asc" | "price-desc";

const SORTS: { value: Sort; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

export function StoreClient({ packs, signedIn }: { packs: StorePack[]; signedIn: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("featured");

  const featured = packs.filter((p) => p.featured);
  const tags = useMemo(() => [...new Set(packs.flatMap((p) => p.tags))].sort(), [packs]);
  const browsing = !query.trim() && filter === "all" && sort === "featured";

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = packs.filter((p) => {
      if (q && ![p.title, p.tagline, ...p.tags].some((s) => s.toLowerCase().includes(q))) return false;
      if (filter === "sale") return onSale(p);
      if (filter === "new") return isNew(p);
      if (filter === "owned") return p.owned;
      if (filter.startsWith("tag:")) return p.tags.includes(filter.slice(4));
      return true;
    });
    const by: Record<Sort, (a: StorePack, b: StorePack) => number> = {
      // featured first, then real (playable) packs, then newest
      featured: (a, b) => Number(b.featured) - Number(a.featured) || Number(a.isDemo) - Number(b.isDemo) || b.releasedAt.localeCompare(a.releasedAt),
      newest: (a, b) => b.releasedAt.localeCompare(a.releasedAt),
      "price-asc": (a, b) => priceOf(a) - priceOf(b),
      "price-desc": (a, b) => priceOf(b) - priceOf(a),
    };
    return [...list].sort(by[sort]);
  }, [packs, query, filter, sort]);

  const chips: { value: Filter; label: string }[] = [
    { value: "all", label: "All packs" },
    { value: "sale", label: "On sale" },
    { value: "new", label: "New" },
    ...(signedIn ? [{ value: "owned" as Filter, label: "Owned" }] : []),
    ...tags.map((t) => ({ value: `tag:${t}` as Filter, label: t })),
  ];

  return (
    <div className="pixel site-page site-night">
      <StoreAwning />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-5 pb-24 pt-8 md:px-8">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className="font-display site-store-h1">
              Pack <span style={{ color: "var(--p-mustard-2)" }}>Store</span>
            </h1>
            <p className="font-hand site-store-lede mt-3 max-w-[46ch]">
              One pack, every game. Buy Halloween once and it brings spooky trivia, would-you-rathers, charades and more to all of them.
            </p>
          </div>
          {signedIn && (
            <Link href="/store/library" className="px-btn site-btn site-btn--teal">
              My packs
            </Link>
          )}
        </header>

        {featured.length > 0 && <FeaturedCarousel packs={featured} />}

        <section aria-label="Find a pack" className="flex flex-col gap-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search packs</span>
              <SearchGlyph />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search packs, like spooky or sports"
                className="px-input font-hand site-search w-full"
              />
            </label>
            <label className="flex items-center gap-3">
              <span className="font-score site-store-label">Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="px-input font-hand site-select">
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div role="radiogroup" aria-label="Filter packs" className="site-chips flex gap-3 overflow-x-auto pb-3 pl-1 pr-3 pt-1 md:flex-wrap">
            {chips.map((c) => {
              const on = filter === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setFilter(c.value)}
                  className="px-btn font-hand site-chip shrink-0"
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </section>

        {browsing ? (
          <>
            <PackRow title="On sale now" note="Deals end soon" packs={packs.filter((p) => onSale(p))} />
            <PackRow title="New this month" packs={packs.filter((p) => isNew(p))} />
            <section aria-labelledby="all-heading" className="flex flex-col gap-6">
              <h2 id="all-heading" className="font-display site-store-h2">Every pack</h2>
              <PackGrid packs={results} />
            </section>
          </>
        ) : (
          <section aria-live="polite" className="flex flex-col gap-6">
            <p className="font-score site-store-label">
              {results.length} {results.length === 1 ? "pack" : "packs"}
            </p>
            {results.length > 0 ? (
              <PackGrid packs={results} />
            ) : (
              <div className="panel flex flex-col items-center gap-5 px-6 py-12 text-center">
                <p className="font-display text-3xl" style={{ color: "var(--p-ink-4)" }}>No packs match that</p>
                <button
                  type="button"
                  onClick={() => { setQuery(""); setFilter("all"); setSort("featured"); }}
                  className="px-btn site-btn site-btn--ink"
                >
                  Show every pack
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/** Striped shop awning over the store front: tomato/cream stripes, stepped scallops. */
export function StoreAwning() {
  return <div aria-hidden className="site-awning" />;
}

// 8 x 8 art px magnifier, drawn on the --px grid like the rest of the chrome
const GLASS = ["..###...", ".#...#..", "#.....#.", "#.....#.", "#.....#.", ".#...#..", "..####..", "......##"];
function SearchGlyph() {
  return (
    <svg viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden className="site-search-glyph">
      {GLASS.flatMap((row, y) => [...row].map((c, x) => (c === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} /> : null)))}
    </svg>
  );
}

function PackGrid({ packs }: { packs: StorePack[] }) {
  return (
    <motion.ul layout className="cartoon-island grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <AnimatePresence mode="popLayout">
        {packs.map((p, i) => (
          <motion.li
            key={p.id}
            layout
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { ...SPRING, delay: Math.min(i, 6) * 0.06 } }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
          >
            <PackCard pack={p} />
          </motion.li>
        ))}
      </AnimatePresence>
    </motion.ul>
  );
}

/** A titled, sideways-scrolling shelf of packs. The scroller is the shelf
 * itself, inside the page column: it scrolls, the page never does. */
function PackRow({ title, note, packs }: { title: string; note?: string; packs: StorePack[] }) {
  if (packs.length === 0) return null;
  const id = `row-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id={id} className="font-display site-store-h2">{title}</h2>
        {note && <span className="px-badge font-score site-store-note">{note}</span>}
      </div>
      <div className="site-shelf">
        {/* focusable so keyboard users can scroll it with the arrow keys */}
        <div className="site-shelf-track" tabIndex={0} role="region" aria-labelledby={id}>
          <RevealList as="ul" className="cartoon-island flex snap-x gap-5">
            {packs.map((p) => (
              <RevealItem key={p.id} className="w-64 shrink-0 snap-start">
                <PackCard pack={p} />
              </RevealItem>
            ))}
          </RevealList>
        </div>
      </div>
    </section>
  );
}

/** The store's focal moment: featured packs on a rotating marquee. */
function FeaturedCarousel({ packs }: { packs: StorePack[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const pack = packs[i % packs.length];

  useEffect(() => {
    if (paused || reduce || packs.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % packs.length), 6000);
    return () => clearInterval(id);
  }, [paused, reduce, packs.length]);

  const games = Object.keys(pack.counts) as PackGame[];
  // stepped like the rest of the pixel chrome: 4 held frames, no tween
  const step = reduce ? { duration: 0.15 } : { duration: 0.16, ease: STEPS4 };
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured packs"
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="panel site-feature relative overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={pack.id}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0, transition: step }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -32, transition: step }}
            className="grid md:grid-cols-[1.1fr_1fr]"
          >
            <Link href={`/store/${pack.slug}`} aria-hidden tabIndex={-1} className="cartoon-island site-feature-art">
              <PackArt art={pack.art} color={pack.color} accent={pack.accent} className="h-56 md:h-full md:min-h-80" />
            </Link>
            <div className="flex min-w-0 flex-col justify-center gap-4 p-6 md:p-8">
              <span className="px-badge font-score site-store-note self-start">Featured</span>
              <h2 className="font-display site-feature-title">{pack.title}</h2>
              <p className="font-hand text-xl leading-snug" style={{ color: "var(--p-ink-2)" }}>{pack.tagline}</p>
              {games.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Works in">
                  {games.map((g) => (
                    <li key={g} className="font-hand site-tag">
                      {PACK_GAME_LABELS[g].name}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href={`/store/${pack.slug}`} className="px-btn site-btn">
                  {pack.owned ? "You own this" : "See the pack"}
                </Link>
                {!pack.owned && <PriceTag pack={pack} size="lg" />}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {packs.length > 1 && (
        <div className="mt-5 flex items-center justify-center gap-1">
          <ArrowButton dir={-1} onClick={() => setI((n) => (n - 1 + packs.length) % packs.length)} />
          {packs.map((p, n) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Show ${p.title}`}
              aria-current={n === i % packs.length}
              onClick={() => setI(n)}
              className="site-pip"
            >
              <i aria-hidden />
            </button>
          ))}
          <ArrowButton dir={1} onClick={() => setI((n) => (n + 1) % packs.length)} />
        </div>
      )}
    </section>
  );
}

const STEPS4 = (t: number) => Math.min(1, Math.ceil(t * 4) / 4);

function ArrowButton({ dir, onClick }: { dir: 1 | -1; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 1 ? "Next featured pack" : "Previous featured pack"}
      className="px-btn site-arrow"
    >
      {dir === 1 ? <IconArrowRight size={16} /> : <IconArrowLeft size={16} />}
    </button>
  );
}
