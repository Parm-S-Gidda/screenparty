import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME, LIMITS } from "@/lib/constants";
import { AVAILABLE_GAMES } from "@/lib/games";
import { Mascot } from "@/components/cartoon/Mascot";
import { LandingJoinForm } from "@/components/LandingJoinForm";
import { PixelBackdrop } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconCrown } from "@/components/pixel/icons";
import { PublicGameCard } from "@/components/public/PublicGameCard";
import { PublicFAQ } from "@/components/public/PublicFAQ";
import { HeroStage } from "@/components/public/HeroStage";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { SectionHeading } from "@/components/public/PageParts";

export const metadata: Metadata = {
  // absolute: the root template would append the brand a second time
  title: { absolute: `Free Party Games for the Big Screen | ${BRAND_NAME}` },
  description:
    "Play party games on any screen, on any device. Trivia, bluffing, acting, voting, and more. Everyone joins with a room code. No app required.",
  // openGraph is replaced, not merged, so restate the root's shared fields
  openGraph: {
    type: "website",
    siteName: BRAND_NAME,
    url: "/",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: `${BRAND_NAME}, party games on the big screen, phones are the controllers` }],
    title: `Free Party Games for the Big Screen | ${BRAND_NAME}`,
    description:
      "Play party games on any screen, on any device. Trivia, bluffing, acting, voting, and more. Everyone joins with a room code. No app required.",
  },
};

const FAQS = [
  {
    q: "What do players need to join a game?",
    a: "Just a phone with a browser. Players open the join page, type the room code from the big screen, pick a mascot, and they're in. No app, no account, no download.",
  },
  {
    q: "Is ScreenParty free?",
    a: `Yes. The free plan hosts up to ${LIMITS.free.maxPlayers} players with all ${AVAILABLE_GAMES.length} games, forever. A $5.99 Party Pass unlocks rooms of up to ${LIMITS.party_plus.maxPlayers} for 24 hours, and monthly plans go up to ${LIMITS.pro_host.maxPlayers} players.`,
  },
  {
    q: "What is the Virtual Host?",
    a: "An optional game-show host that runs the whole session: it reads questions and statements out loud, calls out buzzes, reacts to what happens in the room, and keeps the game moving so you can play too. Some voice and reaction functionality is generated using artificial intelligence.",
  },
  {
    q: "What do I need to host?",
    a: "Any screen with a browser: a TV, a laptop or a projector. Open your room on the big screen, and you or the Virtual Host runs the show from there.",
  },
  {
    q: "Can I play with people in different locations?",
    a: "Yes. Share the main screen on a video call and everyone joins from their own phone, wherever they are.",
  },
];

// How-it-works storyboard: each step is drawn as the real (pixel) UI it describes.
const BOARD = [
  { name: "Sam", pts: "1,250", avatar: "pirate" },
  { name: "Alex", pts: "980", avatar: "alien" },
  { name: "Priya", pts: "760", avatar: "artist" },
];

const STEPS = [
  {
    step: "Open a room on the big screen",
    detail: "Any browser on a TV, laptop or projector. A room code appears.",
    visual: (
      <div className="site-tv site-tv--mini">
        <div className="site-tv-screen site-mini-code">
          <span className="font-score site-mini-label">Room code</span>
          <span className="font-score site-mini-value">H4YU</span>
          <i className="site-tv-glass" />
        </div>
        <div className="site-tv-controls">
          <span className="site-tv-grille" />
          <span className="site-tv-knobs">
            <b className="site-tv-led" />
          </span>
        </div>
      </div>
    ),
  },
  {
    step: "Friends join on their phones",
    detail: "They type the code, pick a character, and the phone becomes their controller.",
    visual: (
      <div className="site-phone site-phone--mini">
        <div className="site-phone-screen">
          <span className="site-mini-boxes">
            {"H4YU".split("").map((ch, i) => (
              <span key={ch} className="px-input font-score site-mini-box">
                {ch}
                {i === 3 && <i className="site-caret" />}
              </span>
            ))}
          </span>
          <span className="px-btn site-phone-btn" data-tone="mustard">Join</span>
        </div>
      </div>
    ),
  },
  {
    step: "Play, laugh, crown a winner",
    detail: "Run the show yourself, or let the Virtual Host run it so you can play too.",
    visual: (
      <ol className="site-board">
        {BOARD.map((row, i) => (
          <li key={row.name} className="nameplate site-board-row" data-rank={i + 1}>
            <span className="px-badge font-score site-board-rank">
              {i === 0 ? <IconCrown size={16} /> : i + 1}
            </span>
            <PixelSprite avatarId={row.avatar} size={32} paused className="px-fixed-size" />
            <span className="font-display site-board-name">{row.name}</span>
            <span className="font-score site-board-pts">{row.pts}</span>
          </li>
        ))}
      </ol>
    ),
  },
];

// stepped speech-bubble tail (same 8 x 6 art px shape as the in-game CaptionBar)
const TAIL = ["occcccco", "occcco..", "occco...", "occo....", "oco.....", "oo......"];
const TAIL_RECTS = TAIL.flatMap((row, y) =>
  [...row].flatMap((c, x) => (c === "." ? [] : [{ x, y, fill: c === "o" ? "var(--p-ink-4)" : "var(--p-cream-2)" }]))
);

const PLANS = [
  {
    name: "Free",
    price: "$0",
    cadence: "forever",
    line: `Up to ${LIMITS.free.maxPlayers} players. All ${AVAILABLE_GAMES.length} games.`,
    cta: { label: "Host free", href: "/signup" },
  },
  {
    name: "Party Pass",
    price: "$5.99",
    cadence: "one night (24 hours)",
    line: `Up to ${LIMITS.party_plus.maxPlayers} players. No subscription.`,
    cta: { label: "Get a Party Pass", href: "/pricing" },
    featured: true,
  },
  {
    name: "Party+",
    price: "$10",
    cadence: "per month",
    line: `Up to ${LIMITS.party_plus.maxPlayers} players, every night.`,
    cta: { label: "Start Party+", href: "/pricing" },
  },
];

export default function HomePage() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://screenparty.gg";
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", name: BRAND_NAME, url: siteUrl },
      {
        "@type": "WebSite",
        name: BRAND_NAME,
        url: siteUrl,
      },
      {
        "@type": "WebApplication",
        name: BRAND_NAME,
        applicationCategory: "GameApplication",
        operatingSystem: "Web browser",
        description:
          "Party games on any screen, controlled from any device. Trivia, bluffing, acting, voting, ranking, and more. No app or accounts for players.",
        offers: [
          { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
          { "@type": "Offer", name: "Party Pass (24 hours)", price: "5.99", priceCurrency: "USD" },
          { "@type": "Offer", name: "Party+ (monthly)", price: "10.00", priceCurrency: "USD" },
          { "@type": "Offer", name: "Pro Host (monthly)", price: "30.00", priceCurrency: "USD" },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQS.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
    ],
  };

  return (
    <div className="pixel site-page relative">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── Hero: the rooftop lobby, with a live round on the TV ── */}
      <section className="site-hero relative z-10 overflow-hidden px-6 pb-16 pt-10 md:pt-16 lg:pb-24 lg:pt-28">
        <PixelBackdrop scene="lobby" contained />

        <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
          <div className="flex flex-col items-center gap-6 text-center lg:items-start lg:text-left">
            <h1 className="font-display site-h1 text-balance">
              Party games for the <span style={{ color: "var(--p-mustard-2)" }}>big screen</span>
            </h1>
            <p className="font-hand site-lede max-w-md text-balance">
              Put a game on your TV or laptop. Everyone plays from their own phone with a room code.
              No app, no console. Free for up to {LIMITS.free.maxPlayers} players.
            </p>
            <div className="flex w-full max-w-sm flex-col gap-5">
              <LandingJoinForm />
              <Link href="/signup" className="px-btn site-btn site-btn--teal">
                Host a free game
              </Link>
            </div>
          </div>
          <HeroStage />
        </div>
      </section>

      {/* ── How it works: backstage brick band ── */}
      <section aria-labelledby="how-heading" className="site-band site-band--bricks px-6 py-16 md:py-24">
        <div className="mx-auto w-full max-w-5xl">
          <SectionHeading id="how-heading">On the air in minutes</SectionHeading>
          {/* One storyboard strip, not three cards: the steps read as a sequence */}
          <ol className="panel site-story grid md:grid-cols-3">
            {STEPS.map((item, i) => (
              <li key={item.step} className="site-story-step relative flex flex-col items-center gap-3 px-6 py-8 text-center">
                <div aria-hidden className="flex h-[136px] items-center justify-center">
                  {item.visual}
                </div>
                <h3 className="font-display mt-2 flex flex-col items-center gap-3 text-balance text-xl leading-tight" style={{ color: "var(--p-ink-4)" }}>
                  <span aria-hidden className="px-badge font-score site-step-num">{i + 1}</span>
                  {item.step}
                </h3>
                <p className="font-hand max-w-[26ch] text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                  {item.detail}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Games ── */}
      <section aria-labelledby="games-heading" className="site-night">
        <div className="mx-auto w-full max-w-5xl px-6 py-16 md:py-24">
          <SectionHeading id="games-heading" sub="Trivia, bluffing, acting, voting, pitching and more. Pick one and press play.">
            {AVAILABLE_GAMES.length} games, one room code
          </SectionHeading>
          <RevealList className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {AVAILABLE_GAMES.map((game) => (
              <RevealItem key={game.slug} className="flex">
                <PublicGameCard game={game} />
              </RevealItem>
            ))}
          </RevealList>
        </div>
      </section>

      {/* ── Virtual Host: the wizard's wallpaper band ── */}
      <section aria-labelledby="vh-heading" className="site-band site-band--host px-6 py-16 md:py-24">
        <div className="mx-auto grid w-full max-w-5xl items-center gap-12 md:grid-cols-2">
          <div className="flex flex-col items-start gap-5">
            <h2 id="vh-heading" className="font-display text-balance text-3xl leading-[1.05] md:text-4xl" style={{ color: "var(--p-cream-1)" }}>
              Let the Virtual Host run the show
            </h2>
            <p className="font-hand text-xl leading-snug" style={{ color: "var(--p-cream-2)" }}>
              Turn it on and play along with everyone else. It reads every question out loud, reacts to
              buzzes and answers, announces results and keeps the night moving.
            </p>
            <Link href="/virtual-host" className="px-btn site-btn site-btn--cream mt-1">
              Meet the Virtual Host
            </Link>
          </div>
          <RevealList className="flex justify-center">
            <RevealItem className="site-host">
              <div className="site-bubble">
                <p className="panel site-bubble-body">
                  <span className="font-hand block text-xl leading-snug" style={{ color: "var(--p-ink-4)" }}>
                    &ldquo;Ooh, that was close,
                    <br />
                    but not close enough!&rdquo;
                  </span>
                </p>
                <svg viewBox="0 0 8 6" shapeRendering="crispEdges" className="site-bubble-tail" aria-hidden>
                  {TAIL_RECTS.map((r) => (
                    <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={1} height={1} style={{ fill: r.fill }} />
                  ))}
                </svg>
              </div>
              <div className="site-host-spot">
                <Mascot avatarId="wizard" size={128} expression="winner" />
              </div>
            </RevealItem>
          </RevealList>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section aria-labelledby="pricing-heading" className="site-night" id="pricing">
        <div className="mx-auto w-full max-w-5xl px-6 py-16 md:py-24">
          <SectionHeading id="pricing-heading" sub="Start free. Pay only when the party gets bigger.">
            Free game nights, bigger ones when you want
          </SectionHeading>
          <RevealList className="grid gap-8 md:grid-cols-3">
            {PLANS.map((plan) => (
              <RevealItem
                key={plan.name}
                className="panel site-plan relative flex flex-col gap-3 p-6 pt-7"
                style={plan.featured ? { ["--frame" as string]: "var(--p-mustard-3)" } : undefined}
              >
                {plan.featured && (
                  <span className="px-badge font-score site-plan-badge">Best for one night</span>
                )}
                <h3 className="font-display text-2xl" style={{ color: "var(--p-ink-4)" }}>
                  {plan.name}
                </h3>
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-score site-price">{plan.price}</span>
                  <span className="font-hand text-lg" style={{ color: "var(--p-cream-5)" }}>{plan.cadence}</span>
                </p>
                <p className="font-hand flex-1 text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>{plan.line}</p>
                <Link
                  href={plan.cta.href}
                  className={`px-btn site-btn mt-2 w-full ${plan.featured ? "site-btn--mustard" : "site-btn--ink"}`}
                >
                  {plan.cta.label}
                </Link>
              </RevealItem>
            ))}
          </RevealList>
          <p className="font-hand mt-10 text-center text-lg" style={{ color: "var(--p-cream-3)" }}>
            Running bigger events? Pro Host covers up to {LIMITS.pro_host.maxPlayers} players.{" "}
            <Link href="/pricing" className="site-inline-link">
              Compare all plans
            </Link>
          </p>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section aria-labelledby="faq-heading" className="site-night">
        <div className="mx-auto w-full max-w-3xl px-6 pb-16 md:pb-24">
          <SectionHeading id="faq-heading">Before the buzzer</SectionHeading>
          <PublicFAQ items={FAQS} withSchema={false} />
        </div>
      </section>

      {/* ── Final CTA: an arcade attract screen ── */}
      <section className="site-night">
        <div className="mx-auto w-full max-w-2xl px-6 pb-24 pt-20 text-center">
          <RevealList>
            <RevealItem className="site-arcade">
              <div aria-hidden className="site-arcade-cast">
                {["ghost", "knight", "chef", "zombie", "nerd"].map((id) => (
                  <PixelSprite key={id} avatarId={id} size={32} paused className="px-s2" />
                ))}
              </div>
              <div className="px-frame site-arcade-screen flex flex-col items-center gap-5 px-6 py-10 md:px-12 md:py-12">
                <h2 className="font-display text-4xl md:text-5xl" style={{ color: "var(--p-cream-1)" }}>
                  Ready to play?<i aria-hidden className="site-caret site-caret--big" />
                </h2>
                <p className="font-hand max-w-[34ch] text-xl leading-snug" style={{ color: "var(--p-cream-3)" }}>
                  Set up a room in under a minute. Your friends just need their phones.
                </p>
                <div className="flex w-full flex-col items-center gap-5 sm:w-auto sm:flex-row">
                  <Link href="/signup" className="px-btn site-btn site-btn--mustard w-full sm:w-auto">
                    Host a free game
                  </Link>
                  <Link href="/join" className="px-btn site-btn site-btn--ink w-full sm:w-auto">
                    Join a game
                  </Link>
                </div>
              </div>
            </RevealItem>
          </RevealList>
        </div>
      </section>
    </div>
  );
}
