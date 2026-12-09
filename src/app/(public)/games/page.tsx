import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME, LIMITS } from "@/lib/constants";
import { AVAILABLE_GAMES, getGameBySlug } from "@/lib/games";
import { PublicGameCard } from "@/components/public/PublicGameCard";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconArrowRight } from "@/components/pixel/icons";
import { gameHostSprite } from "@/components/public/pages/gameSprites";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { ClosingCta, PageHeader, SectionHeading } from "@/components/public/PageParts";

export const metadata: Metadata = {
  title: { absolute: `Online Party Games for Groups | ${BRAND_NAME}` },
  description:
    "Nine browser party games on any TV, laptop, or projector. Everyone joins from their phone with a room code. Trivia, bluffing, voting, guessing, pitching, ranking, and acting. Free to host.",
  openGraph: {
    title: `Online Party Games for Groups | ${BRAND_NAME}`,
    description:
      "Nine browser party games on any TV, laptop, or projector. Everyone joins from their phone with a room code. Free to host.",
  },
};

// Starter picks: the advice that used to sit in the bottom CTA, now pointing at the games.
const STARTERS = [
  { slug: "two-truths-and-a-lie", why: "Best opener when the group doesn't know each other well." },
  { slug: "fact-frenzy", why: "Works for any crowd size, even a solo warm-up." },
  { slug: "most-likely-to", why: "The one that gets the biggest reactions." },
];

export default function GamesPage() {
  const starters = STARTERS.flatMap(({ slug, why }) => {
    const game = getGameBySlug(slug);
    return game ? [{ game, why }] : [];
  });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "ScreenParty Games",
    description: "Online party games playable on any screen with phone controllers",
    numberOfItems: AVAILABLE_GAMES.length,
    itemListElement: AVAILABLE_GAMES.map((game, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: game.name,
      description: game.shortDescription,
      url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/games/${game.slug}`,
    })),
  };

  return (
    <div className="pixel site-page relative">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <PageHeader
        crumbs={[
          { label: BRAND_NAME, href: "/" },
          { label: "Games", href: "/games" },
        ]}
        title={
          <>
            {AVAILABLE_GAMES.length} games, <span style={{ color: "var(--p-mustard-2)" }}>one room code</span>
          </>
        }
        sub={`Trivia, bluffing, acting, voting, pitching and more. Put one on the big screen and everyone plays from their phone. All of them are free for up to ${LIMITS.free.maxPlayers} players.`}
        scene="lobby"
      />

      <section aria-label="All games" className="site-night px-6 py-16 md:py-24">
        <RevealList className="cartoon-island mx-auto grid w-full max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {AVAILABLE_GAMES.map((game) => (
            <RevealItem key={game.slug} className="flex">
              <PublicGameCard game={game} />
            </RevealItem>
          ))}
        </RevealList>
      </section>

      {/* backstage band: where to start */}
      <section aria-labelledby="start-heading" className="site-band site-band--bricks px-6 py-16 md:py-24">
        <div className="mx-auto w-full max-w-5xl">
          <SectionHeading id="start-heading" sub="First game night? Any of these three gets a room going.">
            Not sure where to start?
          </SectionHeading>
          <ol className="panel site-story grid md:grid-cols-3">
            {starters.map(({ game, why }, i) => (
              <li key={game.slug} className="site-story-step relative flex">
                <Link
                  href={`/games/${game.slug}`}
                  className="site-starter flex w-full flex-col items-center gap-3 px-6 py-8 text-center"
                >
                  <span aria-hidden className="site-host-spot">
                    <PixelSprite avatarId={gameHostSprite(game.gameType)} then="idle" size={64} />
                  </span>
                  <h3 className="font-display mt-1 flex flex-col items-center gap-3 text-xl leading-tight" style={{ color: "var(--p-ink-4)" }}>
                    <span aria-hidden className="px-badge font-score site-num" data-hot={i === 0 ? "" : undefined}>
                      {i + 1}
                    </span>
                    {game.name}
                  </h3>
                  <p className="font-hand max-w-[26ch] text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                    {why}
                  </p>
                  <span className="site-starter-go mt-auto inline-flex items-center gap-2" style={{ color: "var(--p-ink-4)" }}>
                    See how it plays
                    <IconArrowRight size={16} className="site-card-arrow" />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="site-night">
        <ClosingCta
          title="Pick a game, press play"
          body="Set up a room in under a minute. Your friends just need their phones."
          cta={{ href: "/signup", label: "Host a free game" }}
          link={{ href: "/how-it-works", label: "How it works" }}
        />
      </div>
    </div>
  );
}
