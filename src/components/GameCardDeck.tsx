"use client";

// Dashboard game picker: a bookcase of cartridges, one per shelf slot, the
// cartridge is the action. A short press plays before navigating (skipped under reduced
// motion). Cartridge looks: Cartridge.tsx + site-dashboard.css (.cart-*).

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Cartridge } from "@/components/Cartridge";
import { IconUsers } from "@/components/pixel/icons";
import { AVAILABLE_GAMES } from "@/lib/games";

export function GameCardDeck() {
  return (
    <ul className="cart-deck grid sm:grid-cols-2 xl:grid-cols-3">
      {AVAILABLE_GAMES.map((game, i) => (
        <GameCard key={game.slug} game={game} index={i} />
      ))}
    </ul>
  );
}

function GameCard({ game, index }: { game: (typeof AVAILABLE_GAMES)[number]; index: number }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const href = `/host/new?game=${game.gameType}`;
  const players = game.minPlayers <= 1 ? "Any size" : `${game.minPlayers}+ players`;
  // the label band is narrow: an icon and the number, the full phrase is for screen readers
  const band = (
    <>
      <IconUsers size={16} />
      <span aria-hidden>{game.minPlayers <= 1 ? "Any" : `${game.minPlayers}+`}</span>
    </>
  );

  useEffect(() => {
    router.prefetch(href);
  }, [router, href]);

  function open() {
    if (opening) return;
    setOpening(true);
    setTimeout(() => router.push(href), reduce ? 0 : 220);
  }

  return (
    <li className="flex flex-col items-center">
      {/* only the cartridge drops in: the shelf under it stays put */}
      <motion.button
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 420, damping: 26, delay: Math.min(index, 8) * 0.05 }}
        type="button"
        data-sfx-hover
        onClick={open}
        aria-label={`Host ${game.name}, ${players}: ${game.tagline}`}
        aria-busy={opening || undefined}
        data-pressed={opening || undefined}
        className="cart flex w-full flex-1 flex-col items-center justify-between gap-5 px-3"
      >
        <span aria-hidden className="cart-plaque font-hand text-center">
          {game.tagline}
        </span>
        <Cartridge game={game} band={band} />
      </motion.button>
      <span aria-hidden className="cart-plank" />
    </li>
  );
}
