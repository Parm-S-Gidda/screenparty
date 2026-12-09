import Link from "next/link";
import { BRAND_NAME } from "@/lib/constants";

const GAMES_LINKS = [
  { label: "Fact Frenzy", href: "/games/fact-frenzy" },
  { label: "Two Truths & a Lie", href: "/games/two-truths-and-a-lie" },
  { label: "Would You Rather", href: "/games/would-you-rather" },
  { label: "Most Likely To", href: "/games/most-likely-to" },
  { label: "Higher or Lower", href: "/games/higher-or-lower" },
  { label: "Guess the Player", href: "/games/guess-the-player" },
  { label: "Shark Tank", href: "/games/shark-tank" },
  { label: "Charades", href: "/games/charades" },
  { label: "Number Crunch", href: "/games/number-crunch" },
];

const PRODUCT_LINKS = [
  { label: "How It Works", href: "/how-it-works" },
  { label: "Virtual Host", href: "/virtual-host" },
  { label: "Pricing", href: "/pricing" },
  { label: "Help", href: "/help" },
];

const OCCASIONS_LINKS = [
  { label: "House Parties", href: "/occasions/house-parties" },
  { label: "Birthdays", href: "/occasions/birthday-parties" },
  { label: "Family Game Night", href: "/occasions/family-game-night" },
  { label: "Team Building", href: "/occasions/team-building" },
  { label: "Office Parties", href: "/occasions/office-parties" },
  { label: "University Events", href: "/occasions/university-events" },
  { label: "Virtual Parties", href: "/occasions/virtual-parties" },
];

const LEGAL_LINKS = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
];

export function PublicFooter() {
  return (
    // pixel site chrome: a rooftop ground strip along the top (src/styles/pixel/site.css)
    <footer className="pixel site-footer mt-auto">
      <div className="mx-auto max-w-7xl px-5 py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="flex flex-col gap-4">
            <Link href="/" className="site-logo font-display self-start leading-none">
              <span style={{ color: "var(--p-mustard-2)" }}>{BRAND_NAME.slice(0, 6)}</span>
              <span style={{ color: "var(--p-coral-2)" }}>{BRAND_NAME.slice(6)}</span>
            </Link>
            <p className="font-hand text-xl leading-snug" style={{ color: "var(--p-cream-3)" }}>
              Browser party games for the big screen, controlled from everyone&apos;s phones.
            </p>
            <div className="mt-1 flex flex-col gap-4 sm:max-w-60">
              <Link href="/signup" className="px-btn site-btn site-btn--mustard site-btn--sm">
                Host Free
              </Link>
              <Link href="/join" className="px-btn site-btn site-btn--ink site-btn--sm">
                Join a Game
              </Link>
            </div>
          </div>

          {/* Games */}
          <div>
            <h3
              className="font-score site-footer-h mb-4"
            >
              Games
            </h3>
            <ul className="flex flex-col">
              {GAMES_LINKS.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="site-footer-link font-hand"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Product */}
          <div>
            <h3
              className="font-score site-footer-h mb-4"
            >
              Product
            </h3>
            <ul className="flex flex-col">
              {PRODUCT_LINKS.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="site-footer-link font-hand"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>

            <h3
              className="font-score site-footer-h mb-4 mt-8"
            >
              Occasions
            </h3>
            <ul className="flex flex-col">
              {OCCASIONS_LINKS.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="site-footer-link font-hand"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Account + Legal */}
          <div>
            <h3
              className="font-score site-footer-h mb-4"
            >
              Account
            </h3>
            <ul className="flex flex-col">
              <li>
                <Link
                  href="/login"
                  className="site-footer-link font-hand"
                >
                  Log In
                </Link>
              </li>
              <li>
                <Link
                  href="/signup"
                  className="site-footer-link font-hand"
                >
                  Sign Up
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard"
                  className="site-footer-link font-hand"
                >
                  Dashboard
                </Link>
              </li>
            </ul>

            <h3
              className="font-score site-footer-h mb-4 mt-8"
            >
              Legal
            </h3>
            <ul className="flex flex-col">
              {LEGAL_LINKS.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="site-footer-link font-hand"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="site-footer-base mt-10 flex flex-col items-center gap-3 pt-8 text-center">
          <p className="font-hand text-xl" style={{ color: "var(--p-cream-3)" }}>
            {BRAND_NAME}, bring the game show home.
          </p>
          <p className="font-score site-footer-h site-footer-tag" style={{ color: "var(--p-cream-4)" }}>
            No app · No console · Just browsers
          </p>
        </div>
      </div>
    </footer>
  );
}
