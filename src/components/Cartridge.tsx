// A game drawn as a 16-bit cartridge: steel shell, grip ridges, and a label
// in the game's colour carrying its name. Used by the
// dashboard picker and the setup screen's insert-into-console boot animation.
// Looks live in src/styles/pixel/site-dashboard.css (.cart-*).

import type { AVAILABLE_GAMES } from "@/lib/games";

type Game = Pick<(typeof AVAILABLE_GAMES)[number], "name" | "color">;

export function Cartridge({ game, band }: { game: Game; band?: React.ReactNode }) {
  return (
    <span className="cart-shell" style={{ ["--cart" as string]: game.color }}>
      <span className="cart-body">
        <span aria-hidden className="cart-ridges" />
        <span className="cart-label">
          <span className="cart-band font-score">{band}</span>
          {/* label art: the game's colour with a dithered pixel floor */}
          <span aria-hidden className="cart-art" />
          <span className="cart-title font-display">{game.name}</span>
        </span>
        <span aria-hidden className="cart-arrow" />
      </span>
    </span>
  );
}
