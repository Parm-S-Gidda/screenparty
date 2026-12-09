import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/constants";
import { OCCASIONS } from "@/lib/occasions";
import { getGamesBySlugs } from "@/lib/games";
import { IconArrowRight } from "@/components/pixel/icons";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { ClosingCta, PageHeader } from "@/components/public/PageParts";

export const metadata: Metadata = {
  title: { absolute: `Party Games for Every Occasion | ${BRAND_NAME}` },
  description:
    "House parties, birthdays, family game nights, team building, office parties, university events, and virtual parties. Find the right games and run-of-show for your gathering.",
  openGraph: {
    title: `Party Games for Every Occasion | ${BRAND_NAME}`,
    description:
      "Find the right ScreenParty games for your gathering. Curated run-of-show guides for every occasion.",
  },
};

export default function OccasionsPage() {
  return (
    <div className="pixel site-page relative">
      <PageHeader
        crumbs={[
          { label: BRAND_NAME, href: "/" },
          { label: "Occasions", href: "/occasions" },
        ]}
        title={
          <>
            A game night for <span style={{ color: "var(--p-mustard-2)" }}>every occasion</span>
          </>
        }
        sub="Each guide picks the right games, lays out a run of show with timings, and tells you how to set up the room for that kind of crowd."
        scene="podium"
      />

      <section aria-label="Occasion guides" className="site-night px-6 py-16 md:py-24">
        <RevealList as="ul" className="mx-auto grid w-full max-w-5xl gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {OCCASIONS.map((occasion) => {
            const games = getGamesBySlugs(occasion.recommendedGameSlugs).slice(0, 3);
            return (
              <RevealItem as="li" key={occasion.slug} className="flex">
                <Link
                  href={`/occasions/${occasion.slug}`}
                  className="game-card panel-paper site-occasion flex w-full flex-col gap-4 p-6"
                >
                  <div className="flex flex-col items-start gap-3">
                    <span className="chip">{occasion.runOfShowDuration}</span>
                    <h2 className="font-display text-2xl leading-tight" style={{ color: "var(--p-ink-4)" }}>
                      {occasion.name}
                    </h2>
                  </div>
                  <p className="font-hand flex-1 text-pretty text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                    {occasion.tagline}
                  </p>
                  {/* setlist preview: the first games on the run of show */}
                  <ul aria-label="Recommended games" className="site-dots flex flex-col gap-2">
                    {games.map((g) => (
                      <li key={g.slug} className="font-hand flex items-center gap-3 text-lg leading-tight" style={{ color: "var(--p-ink-4)" }}>
                        <span aria-hidden className="site-swatch" style={{ background: g.color }} />
                        {g.name}
                      </li>
                    ))}
                  </ul>
                  <span className="site-occasion-go inline-flex items-center gap-2" style={{ color: "var(--p-ink-4)" }}>
                    Read the guide
                    <IconArrowRight size={16} className="site-card-arrow" />
                  </span>
                </Link>
              </RevealItem>
            );
          })}
        </RevealList>
      </section>

      <div className="site-night">
        <ClosingCta
          title="Got the guests? Get the game."
          body="Set up a room in under a minute. Your friends just need their phones."
          cta={{ href: "/signup", label: "Host a free game" }}
          link={{ href: "/games", label: "Browse all games" }}
        />
      </div>
    </div>
  );
}
