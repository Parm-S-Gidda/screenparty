"use client";

// Shared building blocks for the game setup screens (host/new). One shell,
// one launch bar, and three controls: choice cards, option chips and toggles.
// The whole flow wears the pixel-art skin (.pixel); looks live in
// src/styles/pixel/site-setup.css, store pack cards stay cartoon (.cartoon-island).

import { useEffect, useRef, useState } from "react";
import { HOST_STYLES, type HostStyle } from "@/lib/ai/hostRules";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { CartridgeBoot, type BootPhase } from "@/components/setup/CartridgeBoot";
import { playSfx, preloadSfx } from "@/lib/sfx";
import { BackLink } from "@/components/cartoon/BackLink";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconArrowLeft, IconArrowRight, IconCheck, IconPlay, IconStar } from "@/components/pixel/icons";
import { gameHostSprite } from "@/components/public/pages/gameSprites";
import { GAMES } from "@/lib/games";
import { LIMITS, PLAN_LABELS, type PlanTier } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { gamePlayerCap, playerRange } from "@/lib/playerRange";
import { TUTORIALS } from "@/lib/tutorials";
import { PackArt } from "@/components/store/PackArt";
import type { OwnedPackOption } from "@/lib/store";

export function SetupShell({
  gameType,
  title,
  desc,
  error,
  busy,
  busyLabel,
  disabled,
  onLaunch,
  children,
}: {
  gameType: string;
  title: string;
  desc: React.ReactNode;
  error: string | null;
  busy: boolean;
  busyLabel?: string;
  disabled?: boolean;
  /** Creates the room; resolves to its code, or undefined after showing an error. */
  onLaunch: () => Promise<string | undefined>;
  children: React.ReactNode;
}) {
  const game = GAMES.find((g) => g.gameType === gameType);
  const router = useRouter();
  const reduce = useReducedMotion();
  const [boot, setBoot] = useState<BootPhase | null>(null);

  // Cartridge goes in while the room is created, then we zoom into the TV and
  // land in the lobby. The insert plays for at least its own length.
  async function launch() {
    const animate = !!game && !reduce;
    if (animate) {
      (["cartInsert", "powerOn", "static", "bootChime"] as const).forEach(preloadSfx);
      setBoot("insert");
      // the clack sits 450ms into the file; the cart lands at 660ms
      setTimeout(() => playSfx("cartInsert"), 210);
      setTimeout(() => playSfx("powerOn"), 800);
    }
    const [code] = await Promise.all([onLaunch(), animate ? wait(1500) : null]);
    if (!code) return setBoot(null);
    if (animate) {
      router.prefetch(`/screen/${code}`);
      setBoot("zoom");
      playSfx("whoosh");
      await wait(900);
      // the screen fills the window: static, cut to black, start-up chime into the lobby
      setBoot("static");
      playSfx("static");
      await wait(650);
      playSfx("bootChime");
    }
    router.push(`/screen/${code}`);
  }
  return (
    <main className="pixel site-page site-night setup-page flex w-full flex-1 flex-col">
      {/* a custom busy label means AI is writing the pack: the TV shows its progress */}
      {boot && game && <CartridgeBoot game={game} phase={boot} writing={Boolean(busyLabel)} />}
      {/* a compact title card, so the settings start near the top */}
      <header className="site-pagehead setup-head relative px-5 pb-6 pt-5">
        <div className="relative z-10 mx-auto w-full max-w-3xl">
          <BackLink href="/dashboard" label="dashboard" className="setup-back mb-3" />
          <div className="flex items-end justify-between gap-6">
            <div className="flex min-w-0 flex-col gap-2">
              <p className="setup-kicker font-score text-xs uppercase">Match setup</p>
              <h1 className="site-page-h1 font-display text-balance">{title}</h1>
              <p className="site-page-sub font-hand max-w-[52ch] text-pretty">{desc}</p>
            </div>
            {game && (
              <span aria-hidden className="site-host-spot setup-host hidden shrink-0 sm:flex">
                <PixelSprite avatarId={gameHostSprite(gameType)} size={64} />
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pt-6">
        <div className="setup-sections flex flex-col gap-8">{children}</div>

        {/* launch stays in reach on a phone while the settings scroll */}
        <div className="setup-launchbar sticky bottom-0 z-20 -mx-5 mt-10 flex flex-col gap-3 px-5 pb-5 pt-4">
          {error && (
            <p role="alert" className="px-frame setup-error font-hand px-3 py-2 text-center text-lg leading-snug">
              {error}
            </p>
          )}
          <div className="flex flex-col items-stretch sm:items-end">
            <button type="button" onClick={launch} disabled={busy || disabled || !!boot} className="px-btn site-btn site-btn--big setup-launch">
              {!busy && <IconPlay size={24} />}
              {busy ? (busyLabel ?? "Starting…") : "Start game"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One paper panel per group of settings, numbered like a menu (CSS counter). */
export function SetupSection({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="panel-paper setup-section p-5 md:p-8" aria-label={title}>
      <div className="setup-section-head mb-4">
        <h2 className="font-display text-2xl leading-tight">{title}</h2>
        {hint && <p className="setup-hint font-hand text-base leading-snug">{hint}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

/** Pixel text link with a trailing arrow, 44px tall on phones. */
export function SetupLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("link-label site-text-link setup-link inline-flex items-center", className)}>
      {children}
      <IconArrowRight size={16} className="site-text-link-arrow" />
    </Link>
  );
}

/** Fine print under anything the language model writes. */
const AI_FINE_PRINT =
  "Generated by an AI language model. It can get facts wrong or say something odd, and we can't vouch for what it writes, so give it a look before you play.";

/** One pack in the carousel, drawn like a store pack (box art + title). */
export type PackItem = { id: string; title: string; art: string; color: string; accent: string; locked?: boolean };

/** A DLC-style pack box: box art on top, title strip under it. */
function PackBox({ item, on, onClick }: { item: PackItem; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={item.locked}
      onClick={onClick}
      className="setup-packbox flex w-36 shrink-0 snap-start flex-col overflow-hidden rounded-xl border-[3px] text-left"
    >
      <span className="relative block">
        <PackArt art={item.art} color={item.color} accent={item.accent} className="h-24 border-b-[3px] border-[var(--ink)]" motifClassName="game-card-art" />
        {on && (
          <span className="setup-packbox-check absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border-[3px]">
            <IconCheck size={16} />
          </span>
        )}
        {item.locked && <span className="chip absolute left-1.5 top-1.5">Paid</span>}
      </span>
      <span className="font-display line-clamp-2 min-h-[3.25rem] px-2.5 py-2 text-base leading-tight">{item.title}</span>
    </button>
  );
}

/**
 * The host's packs (base packs, their own, store packs) in a carousel that
 * pages with arrow buttons, with the way to the store under it.
 */
export function PackCarousel({ items, value, onChange }: { items: PackItem[]; value: string; onChange: (id: string) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const measure = () => {
    const el = track.current;
    if (el) setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [items.length]);
  const page = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="flex flex-col gap-3">
      {/* dark rules above and below set the strip apart from the rest of the section */}
      {/* arrows get their own columns so they never cover a box */}
      <div className="setup-strip grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        <button type="button" aria-label="Previous packs" disabled={edge.start} onClick={() => page(-1)} className="px-btn setup-carousel-arrow">
          <IconArrowLeft size={16} />
        </button>
        <button type="button" aria-label="More packs" disabled={edge.end} onClick={() => page(1)} className="px-btn setup-carousel-arrow col-start-3 row-start-1">
          <IconArrowRight size={16} />
        </button>

        {/* pack boxes keep the store's cartoon look */}
        <div
          ref={track}
          onScroll={measure}
          role="radiogroup"
          aria-label="My packs"
          className="cartoon-island setup-carousel col-start-2 row-start-1 flex snap-x snap-mandatory gap-4 overflow-x-auto"
        >
          {items.map((p) => (
            <PackBox key={p.id} item={p} on={value === p.id} onClick={() => onChange(p.id)} />
          ))}
        </div>
      </div>
      <Link href="/store" className="px-btn site-btn self-center">
        Pack Store
        <IconArrowRight size={16} />
      </Link>
    </div>
  );
}

/** Stepped progress bar while AI writes: lights a segment every ~0.9s, never quite full. */
export function GenProgress({ label }: { label: string }) {
  const [lit, setLit] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setLit((n) => Math.min(n + 1, 11)), 900);
    return () => clearInterval(t);
  }, []);
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="setup-hint font-hand text-base">{label}</span>
      <div aria-hidden className="px-bar">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="px-bar-seg" data-on={i < lit || undefined} />
        ))}
      </div>
    </div>
  );
}

/**
 * "Generate" under the carousel: a theme box and one button. Greyed out (with
 * an upgrade link) on plans without AI. `progress` shows while it writes.
 */
export function GenerateRow({
  locked,
  topic,
  onTopic,
  placeholder,
  onGenerate,
  busy,
  progress,
  generated,
  selected,
  onSelect,
}: {
  locked: boolean;
  topic: string;
  onTopic: (v: string) => void;
  placeholder: string;
  onGenerate: () => void;
  busy?: boolean;
  progress?: React.ReactNode;
  /** the one generated pack; generating again replaces it */
  generated?: PackItem;
  selected?: boolean;
  onSelect?: () => void;
}) {
  return (
    <SetupSection title="Generate a pack" hint="Type any theme and get a fresh pack written for it.">
      <div className="flex flex-col gap-4">
        {locked && (
          <SetupLink href="/account#plans-heading" className="self-start">
            Paid plans only
          </SetupLink>
        )}
        <div className="flex flex-wrap items-center gap-5">
          <div className="cartoon-island" role="radiogroup" aria-label="Generated pack">
            {generated ? (
              <PackBox item={generated} on={Boolean(selected)} onClick={() => onSelect?.()} />
            ) : (
              <span className={cn("setup-packslot flex h-[calc(6rem+3.25rem+6px)] w-36 flex-col items-center justify-center gap-2 rounded-xl border-[3px] border-dashed p-3 text-center", locked && "setup-locked")}>
                <IconStar size={24} />
                <span className="font-hand text-base leading-tight">Your pack lands here</span>
              </span>
            )}
          </div>
          <form
            className={cn("flex min-w-[16rem] flex-1 flex-col gap-3", locked && "setup-locked")}
            inert={locked}
            onSubmit={(e) => {
              e.preventDefault();
              if (topic.trim() && !busy) onGenerate();
            }}
          >
            {/* theme and button share a line */}
            <div className="flex gap-3">
              <input
                aria-label="Pack theme"
                className="px-input font-hand h-12 w-full min-w-0 flex-1 px-3 text-lg"
                placeholder={placeholder}
                value={topic}
                onChange={(e) => onTopic(e.target.value)}
                maxLength={100}
                disabled={locked || busy}
              />
              <button type="submit" disabled={locked || busy || !topic.trim()} className="px-btn site-btn site-btn--teal shrink-0">
                <IconStar size={16} />
                {generated ? "New one" : "Generate"}
              </button>
            </div>
            {progress}
          </form>
        </div>
        <p className="setup-fineprint font-hand">{AI_FINE_PRINT}</p>
      </div>
    </SetupSection>
  );
}

export type PackSource = "standard" | "store" | "ai";

/** Box art for a generated pack. */
export const GENERATED_ART = { art: "bulb", color: "#2fa8a0", accent: "#a7f3d0" };

/** The base pack every party game has, as a carousel box. */
const CLASSIC: PackItem = { id: "", title: "Classic mix", art: "star", color: "#f0b429", accent: "#fff2a8" };

/**
 * Party-game content picker: the classic mix, owned store packs, and a
 * generated theme. A theme is written when the room opens (the boot screen
 * shows its progress), so Generate adds it to the carousel and selects it.
 */
export function PackSourceSection({
  source,
  onSource,
  ownedPacks,
  storePackId,
  onStorePack,
  ai,
}: {
  source: PackSource;
  onSource: (s: PackSource) => void;
  ownedPacks: OwnedPackOption[];
  storePackId: string;
  onStorePack: (id: string) => void;
  ai: { locked: boolean; topic: string; onTopic: (v: string) => void; placeholder: string };
}) {
  const [draft, setDraft] = useState("");
  const items: PackItem[] = [
    CLASSIC,
    ...ownedPacks.map((p) => ({ id: p.id, title: p.title, art: p.art, color: p.color, accent: p.accent })),
  ];
  const value = source === "ai" ? "ai" : source === "store" ? storePackId : "";
  return (
    <>
      <SetupSection title="Pack">
        <PackCarousel
          items={items}
          value={value}
          onChange={(id) => {
            onStorePack(id);
            onSource(id ? "store" : "standard");
          }}
        />
      </SetupSection>
      <GenerateRow
        locked={ai.locked}
        topic={draft}
        onTopic={setDraft}
        placeholder={ai.placeholder}
        onGenerate={() => {
          ai.onTopic(draft.trim());
          onSource("ai");
          setDraft("");
        }}
        generated={ai.topic ? { ...GENERATED_ART, id: "ai", title: ai.topic } : undefined}
        selected={source === "ai"}
        onSelect={() => onSource("ai")}
      />
    </>
  );
}

/** A labelled setting inside a section; rows are split by stepped dotted rules. */
export function SettingRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    // the control sits beside the label when both fit, and drops under it when it would squeeze the hint
    <div className="setup-row flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-5 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="font-display text-lg leading-tight">{label}</p>
        {hint && <p className="setup-hint font-hand mt-1 text-base leading-snug">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function CardFace({ title, meta, desc, on }: { title: string; meta?: string; desc?: string; on: boolean }) {
  return (
    <>
      <span className="flex w-full items-start justify-between gap-2">
        <span className="font-display flex items-center gap-2 text-lg leading-tight">
          {on && <IconCheck size={16} className="setup-check shrink-0" />}
          {title}
        </span>
        {meta && <span className="chip shrink-0">{meta}</span>}
      </span>
      {desc && <span className="setup-card-desc font-hand text-base leading-snug">{desc}</span>}
    </>
  );
}

type Choice<T extends string> = { value: T; label: string; desc?: string; disabled?: boolean; note?: string };

/** Big radio cards: the selected one turns mustard, gets a tick and sinks in. */
export function ChoiceCards<T extends string>({
  label,
  value,
  onChange,
  options,
  columns = 2,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: Choice<T>[];
  columns?: 2 | 4;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-5", columns === 4 ? "grid-cols-2 md:grid-cols-4" : "sm:grid-cols-2")}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className="px-frame setup-card flex min-h-11 min-w-0 flex-col items-start gap-1 p-4 text-left"
          >
            <CardFace title={o.label} meta={o.note} desc={o.desc} on={on} />
          </button>
        );
      })}
    </div>
  );
}

/** Short option lists (counts, seconds) as one row of arcade keys. */
export function OptionChips<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; disabled?: boolean; title?: string }[];
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-x-5 gap-y-4">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className="px-frame setup-key font-display min-h-11 min-w-11 px-3 text-base tabular-nums"
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Large on/off switch with a real 44px target; the knob jumps (no tween). */
export function Toggle({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="setup-switch flex min-h-11 items-center gap-2"
    >
      <span aria-hidden className="setup-switch-track">
        <span className="setup-switch-thumb" />
      </span>
      <span aria-hidden className="setup-switch-state font-display text-base">{checked ? "ON" : "OFF"}</span>
    </button>
  );
}

/** "How to play" row: on by default; greyed out until a game has a tutorial. */
export function TutorialRow({ gameType, value, onChange }: { gameType: string; value: boolean; onChange: (v: boolean) => void }) {
  const has = Boolean(TUTORIALS[gameType]);
  return (
    <SettingRow
      label="How to play"
      hint={has ? "A one-minute voiced demo on the big screen before round 1. Skippable." : "Tutorial coming soon for this game."}
    >
      <Toggle label="How to play" checked={has && value} disabled={!has} onChange={onChange} />
    </SettingRow>
  );
}

/** Virtual Host commentary level; the owner can change it on the TV mid-game. */
export function HostStyleRow({ value, onChange }: { value: HostStyle; onChange: (v: HostStyle) => void }) {
  return (
    <SettingRow label="Host personality" hint={`${HOST_STYLES.find((s) => s.value === value)?.desc} Players can opt out of teasing on their phones.`}>
      <OptionChips label="Host personality" value={value} onChange={onChange} options={HOST_STYLES} />
    </SettingRow>
  );
}

export const HOST_MODES = [
  { value: "self" as const, label: "You host", desc: "Run each round from the big screen yourself." },
  { value: "virtual" as const, label: "Virtual Host", desc: "It reads every question out loud and reacts, so you can play too." },
];

/** Shared helper for the room create call every setup form makes. */
export async function createRoom(body: Record<string, unknown>): Promise<string> {
  const res = await fetch("/api/rooms", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Could not create room");
  return data.code;
}

/** "Max players" row for a Game rules panel: a compact slider capped by the plan. */
export function PlayerCapRow({
  minimum,
  gameType,
  planTier,
  value,
  onChange,
}: {
  minimum?: number;
  gameType: string;
  planTier: PlanTier;
  value: number;
  onChange: (n: number) => void;
}) {
  const planMax = gamePlayerCap(gameType, LIMITS[planTier].maxPlayers);
  const { min, max } = playerRange(minimum ?? GAMES.find((g) => g.gameType === gameType)?.minPlayers ?? 1, planMax);
  const locked = min === max;
  const frac = locked ? 1 : (value - min) / (max - min);
  // knob centre travels from one radius in to one radius short of the end, so the fill always meets it
  const at = `calc(11px + (100% - 22px) * ${frac})`;
  return (
    <SettingRow
      label="Max players"
      hint={`This game allows up to ${planMax} on ${PLAN_LABELS[planTier]}. The room closes once it's full.`}
    >
      <div className="flex w-full items-center gap-3 sm:w-72">
        <span className="setup-hint font-score w-8 text-right text-xs tabular-nums" aria-hidden>
          {min}
        </span>
        <div className="relative h-11 flex-1">
          <div aria-hidden className="setup-slider-track absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden">
            <div className="setup-slider-fill h-full" style={{ width: at }} />
          </div>
          <div aria-hidden className="setup-slider-knob pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: at }} />
          {/* the real control sits on top, invisible, so keyboard, touch and screen readers work natively */}
          <input
            type="range"
            min={min}
            max={max}
            step={1}
            value={value}
            disabled={locked}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label="Max players"
            aria-valuetext={`${value} players`}
            className="cap-slider absolute inset-0 h-full w-full"
          />
        </div>
        <output className="px-frame setup-slider-out font-score flex h-11 min-w-12 items-center justify-center px-2 text-xs tabular-nums">
          {value}
        </output>
      </div>
    </SettingRow>
  );
}
