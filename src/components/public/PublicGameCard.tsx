import Link from "next/link";
import { GamePreview } from "@/components/public/GamePreview";
import { PixelBackdrop, type BackdropScene } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconArrowRight } from "@/components/pixel/icons";
import { LazyThumb } from "@/components/public/LazyThumb";
import type { PublicGame } from "@/lib/games";

type PublicGameCardProps = {
  game: PublicGame;
};

// who stands in each game's world on the pixel card
const HOST_SPRITE: Record<string, string> = {
  buzz_trivia: "nerd",
  ttal: "detective",
  wyr: "cowboy",
  mlt: "party",
  hol: "viking",
  gtp: "chef",
  tank: "pirate",
  charades: "artist",
  num: "robot",
};

// The whole card is one link to the game's page (DESIGN.md: one action per card).
// Twins: inside `.pixel` the art shows the game's pixel world (still until
// hover/focus, see site.css); elsewhere the cartoon preview.
export function PublicGameCard({ game }: PublicGameCardProps) {
  const players = game.minPlayers <= 1 ? "Any group size" : `${game.minPlayers}+ players`;
  return (
    <Link
      href={`/games/${game.slug}`}
      className="game-card panel-paper panel-grain group relative flex w-full flex-col overflow-hidden"
    >
      <div
        className="cartoon-only relative flex h-36 items-center justify-center overflow-hidden border-b-[3px]"
        style={{ background: game.color, borderColor: "var(--ink)" }}
        aria-hidden
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{ backgroundImage: "radial-gradient(var(--ink) 1px, transparent 1.6px)", backgroundSize: "10px 10px" }}
        />
        <div className="game-card-art relative">
          <GamePreview slug={game.slug} />
        </div>
      </div>
      <LazyThumb className="px-only site-thumb relative h-36 overflow-hidden">
        <PixelBackdrop scene={game.gameType as BackdropScene} contained />
        <PixelSprite
          avatarId={HOST_SPRITE[game.gameType] ?? "party"}
          // then= loops idle without PixelSprite's random-blink timer
          then="idle"
          size={64}
          className="site-thumb-sprite px-fixed-size"
        />
      </LazyThumb>
      {game.virtualHostSupported && (
        <span
          // every game has it, so the pixel cards leave it to the host band
          className="cartoon-only font-score site-card-vh absolute right-2 top-2 rounded px-2 py-0.5 text-xs uppercase tracking-[0.12em] lg:text-xs"
          style={{ background: "var(--ink)", color: "var(--mustard)" }}
        >
          Virtual Host
        </span>
      )}

      <div className="flex flex-1 flex-col gap-2 p-4">
        <span
          className="font-score px-badge self-start rounded px-2 text-xs uppercase tracking-[0.15em] lg:text-xs"
          style={{ background: "var(--ink)", color: "var(--cream)" }}
        >
          {game.category}
        </span>
        <h3 className="font-display text-xl leading-tight" style={{ color: "var(--ink)" }}>
          {game.name}
        </h3>
        <p className="font-hand flex-1 text-pretty text-lg leading-snug" style={{ color: "var(--ink-body)" }}>
          {game.tagline}
        </p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="font-score text-xs uppercase tracking-[0.12em] lg:text-xs" style={{ color: "var(--ink-label)" }}>
            {players}
          </span>
          <span className="font-score site-card-go text-sm uppercase tracking-[0.1em] lg:text-sm" style={{ color: "var(--ink)" }}>
            See how it plays{" "}
            <span aria-hidden className="cartoon-only inline-block transition-transform group-hover:translate-x-1">→</span>
            <IconArrowRight size={16} className="px-only site-card-arrow" />
          </span>
        </div>
      </div>
    </Link>
  );
}
