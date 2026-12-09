import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { BRAND_NAME, LIMITS } from "@/lib/constants";
import { GAMES, getGameBySlug, getGamesBySlugs } from "@/lib/games";
import { getOccasionsBySlugs } from "@/lib/occasions";
import { PublicFAQ } from "@/components/public/PublicFAQ";
import { PublicGameCard } from "@/components/public/PublicGameCard";
import { type BackdropScene } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { PixelIcon } from "@/components/pixel/icons";
import { gameHostSprite } from "@/components/public/pages/gameSprites";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { ClosingCta, PageHeader, SectionHeading, TextLink } from "@/components/public/PageParts";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return GAMES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const game = getGameBySlug(slug);
  if (!game) return {};
  return {
    title: { absolute: game.seoTitle },
    description: game.seoDescription,
    openGraph: {
      title: game.seoTitle,
      description: game.seoDescription,
    },
  };
}

export default async function GamePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const game = getGameBySlug(slug);
  if (!game) notFound();

  const relatedGames = getGamesBySlugs(game.relatedGameSlugs).slice(0, 3);
  const relatedOccasions = getOccasionsBySlugs(game.recommendedOccasionSlugs).slice(0, 3);
  const players = game.minPlayers <= 1 ? "Any group size" : `${game.minPlayers}+ players`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: `${game.name}, ${BRAND_NAME}`,
        applicationCategory: "GameApplication",
        operatingSystem: "Web browser",
        description: game.longDescription,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Games", item: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/games` },
          { "@type": "ListItem", position: 2, name: game.name },
        ],
      },
    ],
  };

  const needs = [
    { label: "A big screen", detail: "Any TV, laptop, monitor or projector with a browser." },
    { label: "Everyone's phones", detail: `Any phone or tablet with a browser. ${players}.` },
    { label: "A room code", detail: "Made when you open the room. Players type it in, no accounts." },
  ];

  const needIcons = [
    { icon: "play", tone: "mustard" },
    { icon: "users", tone: "teal" },
    { icon: "lock", tone: "coral" },
  ] as const;

  return (
    <div className="pixel site-page relative">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <PageHeader
        crumbs={[
          { label: BRAND_NAME, href: "/" },
          { label: "Games", href: "/games" },
          { label: game.name, href: `/games/${game.slug}` },
        ]}
        title={game.name}
        sub={
          <>
            <strong>{game.tagline}</strong> {game.longDescription}
          </>
        }
        actions={
          <>
            <Link href={`/host/new?game=${game.gameType}`} className="px-btn site-btn">
              Play {game.name} free
            </Link>
            <TextLink href="/how-it-works">How it works</TextLink>
          </>
        }
        aside={
          <div className="flex justify-center">
            {/* the game's host, waiting on its plinth, with the game's details */}
            <div className="px-frame site-game-cabinet flex flex-col items-center gap-6 px-6 pb-6 pt-8">
              <span aria-hidden className="site-host-spot">
                <PixelSprite avatarId={gameHostSprite(game.gameType)} then="idle" size={128} />
              </span>
              <ul className="flex flex-wrap justify-center gap-3" aria-label="Game details">
                <li className="chip">{game.category}</li>
                <li className="chip">{players}</li>
                {game.virtualHostSupported && (
                  <li className="chip" data-accent="">
                    Virtual Host
                  </li>
                )}
              </ul>
            </div>
          </div>
        }
        scene={game.gameType as BackdropScene}
      />

      {/* backstage band: the rules, one strip */}
      <section aria-labelledby="rules-heading" className="site-band site-band--bricks px-6 py-16 md:py-24">
        <div className="mx-auto w-full max-w-5xl">
          <SectionHeading id="rules-heading">How a round plays</SectionHeading>
          <div className="panel site-story site-rules grid md:grid-cols-2">
            {[
              { title: "The round", body: game.howItWorks, icon: "timer" as const },
              { title: "The points", body: game.scoring, icon: "trophy" as const },
            ].map((block) => (
              <div key={block.title} className="site-story-step relative flex flex-col gap-3 p-6 md:p-8">
                <h3 className="font-display flex items-center gap-3 text-2xl" style={{ color: "var(--p-ink-4)" }}>
                  <PixelIcon name={block.icon} size={32} style={{ color: "var(--p-tomato-3)" }} />
                  {block.title}
                </h3>
                <p className="font-hand max-w-[60ch] text-xl leading-snug" style={{ color: "var(--p-ink-2)" }}>
                  {block.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="needs-heading" className="site-night px-6 py-16 md:py-24">
        <div className="mx-auto w-full max-w-5xl">
          <SectionHeading
            id="needs-heading"
            sub={`Free for up to ${LIMITS.free.maxPlayers} players. Nobody installs anything.`}
          >
            What you need
          </SectionHeading>
          <RevealList as="ol" className="grid gap-6 sm:grid-cols-3">
            {needs.map((n, i) => (
              <RevealItem as="li" key={n.label} className="px-frame site-tile flex flex-col gap-3 p-5">
                <span aria-hidden className="px-frame site-tile-icon" data-tone={needIcons[i].tone}>
                  <PixelIcon name={needIcons[i].icon} size={32} />
                </span>
                <h3 className="font-display text-xl" style={{ color: "var(--p-cream-1)" }}>
                  {n.label}
                </h3>
                <p className="font-hand text-lg leading-snug" style={{ color: "var(--p-cream-3)" }}>
                  {n.detail}
                </p>
              </RevealItem>
            ))}
          </RevealList>
          {relatedOccasions.length > 0 && (
            <p className="font-hand mt-12 text-center text-xl" style={{ color: "var(--p-cream-3)" }}>
              Great for{" "}
              {relatedOccasions.map((o, i) => (
                <span key={o.slug}>
                  <Link href={`/occasions/${o.slug}`} className="site-inline-link">
                    {o.name.toLowerCase()}
                  </Link>
                  {i < relatedOccasions.length - 2 ? ", " : i === relatedOccasions.length - 2 ? " and " : "."}
                </span>
              ))}
            </p>
          )}
        </div>
      </section>

      {game.gameFaq.length > 0 && (
        <section aria-labelledby="faq-heading" className="site-night px-6 pb-16 md:pb-24">
          <div className="mx-auto w-full max-w-3xl">
            <SectionHeading id="faq-heading">Questions about {game.name}</SectionHeading>
            <PublicFAQ items={game.gameFaq} />
          </div>
        </section>
      )}

      {relatedGames.length > 0 && (
        <section aria-labelledby="related-heading" className="site-night px-6 pb-16 md:pb-24">
          <div className="mx-auto w-full max-w-5xl">
            <SectionHeading id="related-heading">If your room liked this</SectionHeading>
            <RevealList className="cartoon-island grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedGames.map((g) => (
                <RevealItem key={g.slug} className="flex">
                  <PublicGameCard game={g} />
                </RevealItem>
              ))}
            </RevealList>
          </div>
        </section>
      )}

      <div className="site-night">
        <ClosingCta
          title={`Ready to play ${game.name}?`}
          body="Free to host. Players join in seconds with a room code."
          cta={{ href: `/host/new?game=${game.gameType}`, label: `Play ${game.name} free` }}
          link={{ href: "/games", label: "All games" }}
        />
      </div>
    </div>
  );
}
