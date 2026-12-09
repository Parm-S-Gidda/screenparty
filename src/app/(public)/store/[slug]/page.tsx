import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BackLink } from "@/components/cartoon/BackLink";
import { PackArt } from "@/components/store/PackArt";
import { PackCard, PriceTag } from "@/components/store/PackCard";
import { PACK_GAMES, PACK_GAME_LABELS, isNew, itemTotal, onSale, percentOff, loadPacks, type PackGame } from "@/lib/store";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [pack] = await loadPacks(createAdminClient(), null, slug);
  return pack
    ? { title: { absolute: `${pack.title} Pack | ScreenParty Store` }, description: `${pack.tagline} ${pack.description}` }
    : { title: { absolute: "Pack not found | ScreenParty Store" } };
}

// A peek at what's inside, without spoilers: no trivia answers, and charades
// shows its categories, never the secret words.
function sampleLines(game: PackGame, rows: Record<string, string | number>[]): string[] {
  if (game === "charades") return [`Categories: ${[...new Set(rows.map((r) => r.category))].join(", ")}`];
  const line = (r: Record<string, string | number>) => {
    switch (game) {
      case "buzz_trivia": return String(r.question_text);
      case "wyr": return `${r.option_a}, or ${String(r.option_b).charAt(0).toLowerCase()}${String(r.option_b).slice(1)}?`;
      case "mlt": return `Who's most likely to ${r.text}?`;
      case "hol": return String(r.label);
      case "gtp": return String(r.text);
      case "tank": return `${r.name}: ${r.tagline}`;
      case "num": return `Rate ${String(r.theme).toLowerCase()}, from "${r.scale_low}" to "${r.scale_high}"`;
    }
  };
  return rows.slice(0, 2).map(line);
}

export default async function PackPage({ params }: Props) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();
  const all = await loadPacks(admin, user?.id ?? null);
  const pack = all.find((p) => p.slug === slug);
  if (!pack) notFound();

  const { data: items } = await admin.from("store_pack_items").select("game_type, data").eq("pack_id", pack.id);
  const games = PACK_GAMES.filter((g) => (pack.counts[g] ?? 0) > 0);
  const related = all.filter((p) => p.id !== pack.id && p.tags.some((t) => pack.tags.includes(t))).slice(0, 4);

  return (
    <div className="pixel site-page site-night">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-5 pb-24 pt-6 md:px-8">
        <BackLink href="/store" label="Pack store" className="site-back" />

        <section className="panel site-feature grid overflow-hidden md:grid-cols-[1fr_1fr]">
          <div className="site-feature-art relative">
            <div className="cartoon-island h-full">
              <PackArt art={pack.art} color={pack.color} accent={pack.accent} className="anim-pop h-64 md:h-full md:min-h-96" />
            </div>
            {onSale(pack) && !pack.owned && (
              <span className="stamp absolute right-4 top-4 text-2xl" style={{ color: "var(--p-tomato-4)" }}>
                Sale -{percentOff(pack)}%
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-4 p-6 md:p-10">
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {isNew(pack) && <li className="px-badge font-score site-store-note site-store-note--new">New</li>}
              {pack.tags.map((t) => (
                <li key={t} className="font-hand site-tag">{t}</li>
              ))}
            </ul>
            <h1 className="font-display site-feature-title site-feature-title--lg">{pack.title}</h1>
            <p className="font-hand text-2xl leading-snug" style={{ color: "var(--p-ink-4)" }}>{pack.tagline}</p>
            <p className="font-hand text-lg leading-relaxed" style={{ color: "var(--p-ink-2)" }}>{pack.description}</p>

            <div className="site-buy mt-auto flex flex-col gap-4 pt-6">
              {pack.owned ? (
                <>
                  <p className="font-display text-2xl" style={{ color: "var(--p-ink-4)" }}>It&apos;s in your library</p>
                  <p className="font-hand text-lg" style={{ color: "var(--p-ink-2)" }}>
                    Choose it when you set up any game: it&apos;s under Themed pack (or Store packs in Fact Frenzy).
                  </p>
                  <Link href="/dashboard" className="px-btn site-btn self-start">Host a game</Link>
                </>
              ) : pack.isDemo ? (
                <>
                  <PriceTag pack={pack} size="lg" />
                  <button type="button" disabled className="px-btn site-btn self-start">Coming soon</button>
                  <p className="font-hand text-base" style={{ color: "var(--p-cream-5)" }}>
                    Demo pack: it shows how the store looks, its content isn&apos;t written yet.
                  </p>
                </>
              ) : (
                <>
                  <PriceTag pack={pack} size="lg" />
                  <Link href={user ? `/store/${pack.slug}/checkout` : `/login?next=/store/${pack.slug}/checkout`} className="px-btn site-btn site-btn--big self-start">
                    Buy pack
                  </Link>
                  <p className="font-hand text-lg" style={{ color: "var(--p-cream-5)" }}>
                    One-time purchase. {itemTotal(pack)} items, works in {games.length} games.
                  </p>
                </>
              )}
            </div>
          </div>
        </section>

        {games.length > 0 && (
          <section aria-labelledby="inside-heading" className="flex flex-col gap-6">
            <h2 id="inside-heading" className="font-display site-store-h2">What&apos;s inside</h2>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {games.map((g) => {
                const rows = (items ?? []).filter((i) => i.game_type === g).map((i) => i.data);
                return (
                  <li key={g} className="panel flex flex-col gap-3 p-5">
                    <div className="flex flex-col items-start gap-2">
                      <h3 className="font-display text-xl leading-tight" style={{ color: "var(--p-ink-4)" }}>{PACK_GAME_LABELS[g].name}</h3>
                      <span className="font-hand site-tag site-tag--dark">{pack.counts[g]} {PACK_GAME_LABELS[g].unit}</span>
                    </div>
                    <ul className="flex flex-col gap-2">
                      {sampleLines(g, rows).map((line) => (
                        <li key={line} className="font-hand site-sample">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
            <p className="font-hand text-lg" style={{ color: "var(--p-cream-3)" }}>
              Two Truths and a Lie doesn&apos;t need a pack: players write their own statements.
            </p>
          </section>
        )}

        {related.length > 0 && (
          <section aria-labelledby="related-heading" className="flex flex-col gap-6">
            <h2 id="related-heading" className="font-display site-store-h2">You might also like</h2>
            <ul className="cartoon-island grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((p) => (
                <li key={p.id}><PackCard pack={p} /></li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
