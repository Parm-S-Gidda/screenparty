import Link from "next/link";
import { GamePreview } from "@/components/public/GamePreview";
import { PackArt } from "@/components/store/PackArt";
import type { PublicGame } from "@/lib/games";

type PublicGameCardProps = {
  game: PublicGame;
};

// The whole card is one link to the game's page (DESIGN.md: one action per card).
// Drawn like the store's PackCard and kept cartoon on .pixel pages (.cartoon-island).
export function PublicGameCard({ game }: PublicGameCardProps) {
  const players = game.minPlayers <= 1 ? "Any group size" : `${game.minPlayers}+ players`;
  return (
    <Link
      href={`/games/${game.slug}`}
      className="cartoon-island game-card panel-paper panel-grain group relative flex h-full w-full flex-col overflow-hidden"
    >
      <div className="relative border-b-[3px]" style={{ borderColor: "var(--ink)" }}>
        <PackArt color={game.color} accent="#221f30" className="h-40">
          <div className="game-card-art relative">
            <GamePreview slug={game.slug} />
          </div>
        </PackArt>
        <span className="chip absolute left-2 top-2">{game.category}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="font-display text-xl leading-tight" style={{ color: "var(--ink)" }}>
          {game.name}
        </h3>
        <p className="font-hand flex-1 text-pretty text-lg leading-snug" style={{ color: "var(--ink-body)" }}>
          {game.tagline}
        </p>
        <div className="mt-2 flex items-end justify-between gap-2">
          <span className="font-score text-xs uppercase tracking-[0.12em]" style={{ color: "var(--ink-label)" }}>
            {players}
          </span>
          <span className="font-score text-sm uppercase tracking-[0.1em]" style={{ color: "var(--ink)" }}>
            See how it plays <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
