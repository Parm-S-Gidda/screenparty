import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/constants";
import { OCCASIONS, getOccasionBySlug } from "@/lib/occasions";
import { GAMES, getGamesBySlugs } from "@/lib/games";
import { PublicGameCard } from "@/components/public/PublicGameCard";
import { IconCheck, IconStar, IconUsers } from "@/components/pixel/icons";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { ClosingCta, PageHeader, SectionHeading, TextLink } from "@/components/public/PageParts";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return OCCASIONS.map((o) => ({ slug: o.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const occasion = getOccasionBySlug(slug);
  if (!occasion) return {};
  return {
    title: { absolute: occasion.seoTitle },
    description: occasion.seoDescription,
    openGraph: {
      title: occasion.seoTitle,
      description: occasion.seoDescription,
    },
  };
}

export default async function OccasionPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const occasion = getOccasionBySlug(slug);
  if (!occasion) notFound();

  const recommendedGames = getGamesBySlugs(occasion.recommendedGameSlugs);
  // run-of-show entries name games by display name; colour the dot when it matches one
  const colorFor = (name: string) => GAMES.find((g) => g.name === name)?.color ?? "var(--p-cream-3)";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Occasions", item: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/occasions` },
      { "@type": "ListItem", position: 2, name: occasion.name },
    ],
  };

  return (
    <div className="pixel site-page relative">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <PageHeader
        crumbs={[
          { label: BRAND_NAME, href: "/" },
          { label: "Occasions", href: "/occasions" },
          { label: occasion.name, href: `/occasions/${occasion.slug}` },
        ]}
        title={occasion.name}
        sub={
          <>
            <strong>{occasion.tagline}</strong> {occasion.intro}
          </>
        }
        actions={
          <>
            <Link href="/signup" className="px-btn site-btn">
              Host a free game
            </Link>
            <TextLink href="#show-heading">See the run of show</TextLink>
          </>
        }
        scene="lobby"
      />

      {/* stage-floor band: the run of show as a cue sheet */}
      <section aria-labelledby="show-heading" className="site-band site-band--planks scroll-mt-6 px-6 py-16 md:py-24">
        <div className="mx-auto grid w-full max-w-5xl gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-start">
          <div className="px-frame site-tile p-6">
            <h2 id="show-heading" className="font-display text-balance text-3xl leading-[1.05] md:text-4xl" style={{ color: "var(--p-cream-1)" }}>
              A {occasion.runOfShowDuration} run of show
            </h2>
            <p className="font-hand mt-4 text-xl leading-snug" style={{ color: "var(--p-cream-3)" }}>
              This order works for most groups. Swap games as the room warms up.
            </p>
            <p className="site-dots mt-6 flex flex-col gap-2">
              <span className="font-hand flex items-center gap-2 text-lg" style={{ color: "var(--p-mustard-2)" }}>
                <IconUsers size={16} />
                Group size
              </span>
              <span className="font-hand text-xl leading-snug" style={{ color: "var(--p-cream-1)" }}>
                {occasion.groupSizeGuidance}
              </span>
            </p>
          </div>
          <ol className="panel flex flex-col px-5 py-2 md:px-7">
            {occasion.suggestedRunOfShow.map((item, i) => (
              <li
                key={item.game}
                className={`site-cue grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-2 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] ${i > 0 ? "site-dots" : ""}`}
              >
                <span aria-hidden className="px-badge font-score site-num" data-hot={i === 0 ? "" : undefined}>
                  {i + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="font-display flex items-center gap-3 text-xl leading-tight" style={{ color: "var(--p-ink-4)" }}>
                    <span aria-hidden className="site-swatch" style={{ background: colorFor(item.game) }} />
                    {item.game}
                  </h3>
                  {item.note && (
                    <p className="font-hand text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                      {item.note}
                    </p>
                  )}
                </div>
                <span className="font-score site-cue-time col-start-2 whitespace-nowrap sm:col-start-3 sm:row-start-1">
                  {item.duration}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="setup-heading" className="site-night px-6 py-16 md:py-24">
        <div className="mx-auto grid w-full max-w-5xl gap-12 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <SectionHeading id="setup-heading" align="left">
              Setup tips
            </SectionHeading>
            <RevealList as="ul" className="flex flex-col gap-5">
              {occasion.setupTips.map((tip) => (
                <RevealItem as="li" key={tip} className="font-hand flex items-start gap-4 text-xl leading-snug" style={{ color: "var(--p-cream-3)" }}>
                  <IconCheck size={16} className="site-tick" style={{ color: "var(--p-mustard-2)" }} />
                  <span className="max-w-[56ch]">{tip}</span>
                </RevealItem>
              ))}
            </RevealList>
          </div>
          <aside aria-labelledby="content-heading" className="panel-paper h-fit p-6">
            <h2 id="content-heading" className="font-display flex items-center gap-3 text-xl" style={{ color: "var(--p-ink-4)" }}>
              <IconStar size={16} style={{ color: "var(--p-tomato-3)" }} />
              Content notes
            </h2>
            <p className="font-hand mt-3 text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
              {occasion.contentNotes}
            </p>
          </aside>
        </div>
      </section>

      {recommendedGames.length > 0 && (
        <section aria-labelledby="games-heading" className="site-night px-6 pb-16 md:pb-24">
          <div className="mx-auto w-full max-w-5xl">
            <SectionHeading id="games-heading">Games for this crowd</SectionHeading>
            <RevealList className="cartoon-island grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {recommendedGames.map((game) => (
                <RevealItem key={game.slug} className="flex">
                  <PublicGameCard game={game} />
                </RevealItem>
              ))}
            </RevealList>
          </div>
        </section>
      )}

      <div className="site-night">
        <ClosingCta
          title="Ready to host?"
          body="Free to start. Players join in seconds with a room code."
          cta={{ href: "/signup", label: "Host a free game" }}
          link={{ href: "/occasions", label: "Other occasions" }}
        />
      </div>
    </div>
  );
}
