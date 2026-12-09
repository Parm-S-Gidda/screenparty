"use client";

// Shared building blocks for the game setup screens (host/new). One shell,
// one launch bar, and three controls: choice cards, option chips and toggles.
// The whole flow wears the pixel-art skin (.pixel); looks live in
// src/styles/pixel/site-setup.css, store pack cards stay cartoon (.cartoon-island).

import Link from "next/link";
import { BackLink } from "@/components/cartoon/BackLink";
import { PixelBackdrop, type BackdropScene } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconArrowRight, IconCheck, IconLock, IconPlay, IconStar, IconUsers } from "@/components/pixel/icons";
import { gameHostSprite } from "@/components/public/pages/gameSprites";
import { GAMES } from "@/lib/games";
import { LIMITS, PLAN_LABELS, type PlanTier } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { playerRange } from "@/lib/playerRange";
import { TUTORIALS } from "@/lib/tutorials";
import { PackArt } from "@/components/store/PackArt";
import type { OwnedPackOption } from "@/lib/store";

export function SetupShell({
  gameType,
  title,
  desc,
  error,
  busy,
  busyLabel = "Opening room…",
  disabled,
  onLaunch,
  maxPlayers,
  children,
}: {
  gameType: string;
  title: string;
  desc: React.ReactNode;
  error: string | null;
  busy: boolean;
  busyLabel?: string;
  disabled?: boolean;
  onLaunch: () => void;
  maxPlayers: number;
  children: React.ReactNode;
}) {
  const game = GAMES.find((g) => g.gameType === gameType);
  return (
    <main className="pixel site-page site-night setup-page flex w-full flex-1 flex-col">
      {/* title card over a strip of the game's own pixel world */}
      <header className="site-pagehead setup-head relative overflow-hidden px-5 pt-5" data-scene={game ? gameType : undefined}>
        <div className="relative z-10 mx-auto w-full max-w-3xl">
          <BackLink href="/dashboard" label="dashboard" className="setup-back mb-4" />
          <div className="flex items-end justify-between gap-6">
            <div className="flex min-w-0 flex-col gap-3">
              <p className="setup-kicker font-score text-xs uppercase">Match setup</p>
              <h1 className="site-page-h1 font-display text-balance">{title}</h1>
              <p className="site-page-sub font-hand max-w-[52ch] text-pretty">{desc}</p>
            </div>
            {game && (
              <span aria-hidden className="site-host-spot setup-host hidden shrink-0 sm:flex">
                <PixelSprite avatarId={gameHostSprite(gameType)} size={96} />
              </span>
            )}
          </div>
        </div>
        {game && (
          <div aria-hidden className="site-world-strip">
            <PixelBackdrop scene={gameType as BackdropScene} contained />
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pt-8">
        <div className="setup-sections flex flex-col gap-8">{children}</div>

        {/* launch stays in reach on a phone while the settings scroll */}
        <div className="setup-launchbar sticky bottom-0 z-20 -mx-5 mt-10 flex flex-col gap-3 px-5 pb-5 pt-4">
          {error && (
            <p role="alert" className="px-frame setup-error font-hand px-3 py-2 text-center text-lg leading-snug">
              {error}
            </p>
          )}
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="setup-capacity font-score order-2 flex items-center justify-center gap-2 text-xs uppercase sm:order-1 sm:justify-start">
              <IconUsers size={16} />
              Room for {maxPlayers} {maxPlayers === 1 ? "player" : "players"}
            </p>
            <button type="button" onClick={onLaunch} disabled={busy || disabled} className="px-btn site-btn site-btn--big setup-launch order-1 sm:order-2">
              {!busy && <IconPlay size={24} />}
              {busy ? busyLabel : "Open the room"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

/** One paper panel per group of settings, numbered like a menu (CSS counter). */
export function SetupSection({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="panel-paper setup-section p-5 md:p-6" aria-label={title}>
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

/**
 * "AI theme" panel: type a topic and AI writes the game's content around it.
 * Paid only: on the free plan it stays visible but greyed, with a way to the
 * plans. `children` holds game-specific extras (trivia's count + write button).
 */
export function AiThemeSection({
  locked,
  topic,
  onTopic,
  placeholder,
  hint,
  status,
  children,
}: {
  locked: boolean;
  topic: string;
  onTopic: (v: string) => void;
  placeholder: string;
  hint: string;
  status?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="panel-paper setup-section p-5 md:p-6" aria-label="AI theme">
      <div className="setup-section-head mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl leading-tight">AI theme</h2>
          <p className="setup-hint font-hand text-base leading-snug">{hint}</p>
        </div>
        <span className="px-badge setup-badge shrink-0" data-tone={locked ? "locked" : "ai"}>
          {locked ? <IconLock size={16} /> : <IconStar size={16} />}
          {locked ? "Paid plans" : "AI"}
        </span>
      </div>
      <div className={cn("flex flex-col gap-3", locked && "setup-locked")} inert={locked}>
        <input
          aria-label="Theme"
          className="px-input font-hand h-12 w-full px-3 text-lg"
          placeholder={placeholder}
          value={topic}
          onChange={(e) => onTopic(e.target.value)}
          maxLength={100}
          disabled={locked}
        />
        {children}
      </div>
      {locked ? (
        <a href="/account#plans-heading" className="link-label site-text-link setup-link mt-3 inline-flex items-center">
          Upgrade to unlock AI themes
          <IconArrowRight size={16} className="site-text-link-arrow" />
        </a>
      ) : (
        status && (
          <p role="status" className="setup-hint font-hand mt-2 text-base">
            {status}
          </p>
        )
      )}
    </section>
  );
}

/** Empty-state box inside a section: a waiting ghost and a line or two. */
export function SetupEmpty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="setup-empty flex flex-col items-center gap-2 px-4 py-6 text-center">
      <PixelSprite avatarId="ghost" size={64} />
      <p className="font-display text-lg">{title}</p>
      {children}
    </div>
  );
}

/** Owned packs from the store as radio cards; "" means the standard mix. */
export function OwnedPackPicker({
  packs,
  value,
  onChange,
  unit,
}: {
  packs: OwnedPackOption[];
  value: string;
  onChange: (id: string) => void;
  unit: string;
}) {
  if (packs.length === 0) {
    return (
      <SetupEmpty title="No store packs yet">
        <p className="setup-hint font-hand max-w-sm text-base">Themed packs like Halloween or 90s Throwback work in every game.</p>
        <SetupLink href="/store">Browse the pack store</SetupLink>
      </SetupEmpty>
    );
  }
  const options = [{ id: "", title: "Standard mix", count: 0 } as const, ...packs];
  return (
    <div className="flex flex-col gap-3">
      {/* store pack cards keep their cartoon look */}
      <div role="radiogroup" aria-label="Pack" className="cartoon-island grid gap-3 sm:grid-cols-2">
        {options.map((p) => {
          const on = value === p.id;
          return (
            <button
              key={p.id || "standard"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(p.id)}
              className="flex min-h-16 items-center gap-3 overflow-hidden rounded-xl border-[3px] p-2 pr-4 text-left transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--mustard)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              style={{
                borderColor: "var(--ink)",
                background: on ? "var(--ink)" : "var(--card-white)",
                boxShadow: on ? "none" : "3px 3px 0 rgba(0,0,0,0.35)",
                transform: on ? "translate(2px, 2px)" : undefined,
              }}
            >
              {"art" in p ? (
                <PackArt art={p.art} color={p.color} accent={p.accent} className="h-12 w-12 shrink-0 rounded-lg border-2 border-[var(--ink)]" />
              ) : (
                <span className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-dashed text-xl" style={{ borderColor: on ? "var(--cream)" : "var(--ink)", color: on ? "var(--cream)" : "var(--ink)" }}>
                  ★
                </span>
              )}
              <span className="flex min-w-0 flex-col">
                <span className="font-display truncate text-lg leading-tight" style={{ color: on ? "var(--cream)" : "var(--ink)" }}>{p.title}</span>
                <span className="font-score text-xs uppercase tracking-[0.12em]" style={{ color: on ? "var(--cream-muted)" : "var(--ink-label)" }}>
                  {p.id ? `${p.count} ${unit}` : "Our built-in content"}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <SetupLink href="/store" className="self-start">Get more packs in the store</SetupLink>
    </div>
  );
}

/** A labelled setting inside a section; rows are split by stepped dotted rules. */
export function SettingRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="setup-row flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-display text-lg leading-tight">{label}</p>
        {hint && <p className="setup-hint font-hand text-base leading-snug">{hint}</p>}
      </div>
      <div className="min-w-0 shrink-0">{children}</div>
    </div>
  );
}

/** Radio card body shared by ChoiceCards and trivia's pack cards. */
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
    <div role="radiogroup" aria-label={label} className={cn("grid gap-4", columns === 4 ? "grid-cols-2 md:grid-cols-4" : "sm:grid-cols-2")}>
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
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-3">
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
            className="px-frame setup-key font-score min-h-11 min-w-12 px-3 text-xs tabular-nums"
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
      <span aria-hidden className="setup-switch-state font-score text-xs">{checked ? "ON" : "OFF"}</span>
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
  gameType,
  planTier,
  value,
  onChange,
}: {
  gameType: string;
  planTier: PlanTier;
  value: number;
  onChange: (n: number) => void;
}) {
  const planMax = LIMITS[planTier].maxPlayers;
  const { min, max } = playerRange(GAMES.find((g) => g.gameType === gameType)?.minPlayers ?? 1, planMax);
  const locked = min === max;
  const frac = locked ? 1 : (value - min) / (max - min);
  // knob centre travels from one radius in to one radius short of the end, so the fill always meets it
  const at = `calc(11px + (100% - 22px) * ${frac})`;
  return (
    <SettingRow
      label="Max players"
      hint={`Your ${PLAN_LABELS[planTier]} plan allows up to ${planMax}. The room closes once it's full.`}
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
