import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadPacks } from "@/lib/store";
import { PackCard } from "@/components/store/PackCard";
import { StoreAwning } from "@/components/store/StoreClient";
import { RevealItem, RevealList } from "@/components/public/Reveal";

export const metadata: Metadata = { title: { absolute: "My Packs | ScreenParty" }, robots: { index: false, follow: false } };

export default async function LibraryPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/store/library");
  const owned = (await loadPacks(createAdminClient(), user.id)).filter((p) => p.owned);

  return (
    <div className="pixel site-page site-night">
      <StoreAwning />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 pb-24 pt-8 md:px-8">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className="font-display site-store-h1">
              My <span style={{ color: "var(--p-mustard-2)" }}>Packs</span>
            </h1>
            <p className="font-hand site-store-lede mt-3 max-w-[50ch]">
              Every pack you own works in every game. Choose one under Themed pack when you set up a game (Store packs in Fact Frenzy).
            </p>
          </div>
          <div className="flex flex-wrap gap-5">
            <Link href="/dashboard" className="px-btn site-btn">Host a game</Link>
            <Link href="/store" className="px-btn site-btn site-btn--teal">Pack store</Link>
          </div>
        </header>

        {owned.length === 0 ? (
          <div className="panel flex flex-col items-center gap-4 px-6 py-14 text-center">
            <p className="font-display text-3xl" style={{ color: "var(--p-ink-4)" }}>No packs yet</p>
            <p className="font-hand max-w-md text-xl leading-snug" style={{ color: "var(--p-ink-2)" }}>
              Grab a themed pack and it brings new trivia, dilemmas, prompts and charades to every game.
            </p>
            <Link href="/store" className="px-btn site-btn mt-2">Browse the store</Link>
          </div>
        ) : (
          <RevealList as="ul" className="cartoon-island grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {owned.map((p) => (
              <RevealItem key={p.id} as="li">
                <PackCard pack={p} />
              </RevealItem>
            ))}
          </RevealList>
        )}
      </div>
    </div>
  );
}
