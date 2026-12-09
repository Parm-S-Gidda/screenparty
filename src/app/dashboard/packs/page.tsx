import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";

export const metadata: Metadata = {
  title: "My Question Packs",
  robots: { index: false, follow: false },
};

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BackLink } from "@/components/cartoon/BackLink";
import { PacksClient } from "@/components/PacksClient";
import { LIMITS, resolveTier } from "@/lib/constants";

export default async function PacksPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/packs");

  const admin = createAdminClient();
  const [{ data: profile }, { data: packs }, { data: counts }] = await Promise.all([
    admin.from("profiles").select("plan_tier, day_pass_expires_at").eq("id", user.id).single(),
    admin.from("custom_packs")
      .select("id, title, description, created_at")
      .eq("host_user_id", user.id)
      .order("created_at", { ascending: false }),
    admin.from("custom_pack_counts").select("pack_id, question_count"),
  ]);

  const tier = resolveTier(profile);
  const tierLimits = LIMITS[tier];
  const countOf = new Map((counts ?? []).map((c) => [c.pack_id, c.question_count]));
  const packsWithCounts = (packs ?? []).map((p) => ({
    ...p,
    questionCount: countOf.get(p.id) ?? 0,
  }));

  const used = packsWithCounts.length;
  const max = tierLimits.customPacksMax;
  const lit = max > 0 ? Math.min(10, Math.round((used / max) * 10)) : 0;

  return (
    <div className="pixel site-page site-night flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-6 md:pt-10">
        <BackLink href="/dashboard" label="dashboard" className="dash-back mb-6" />
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-4 gap-y-5">
          <div className="flex min-w-0 flex-col gap-3">
            <h1 className="font-display dash-h1">
              My <span style={{ color: "var(--p-mustard-2)" }}>Packs</span>
            </h1>
            <div className="flex items-center gap-3">
              <div aria-hidden className="px-bar dash-mini-bar" data-tone={used >= max ? "low" : "ok"}>
                {Array.from({ length: 10 }, (_, s) => (
                  <span key={s} className="px-bar-seg" data-on={s < lit || undefined} />
                ))}
              </div>
              <p className="font-score dash-count" style={{ color: "var(--p-cream-2)" }}>
                {used} / {max} packs
              </p>
            </div>
          </div>
          <Link href="/dashboard/packs/new" className="px-btn site-btn site-btn--teal max-sm:w-full">
            + New Pack
          </Link>
        </div>

        <PacksClient
          packs={packsWithCounts}
          canCreate={packsWithCounts.length < tierLimits.customPacksMax}
          canAiGenerate={tierLimits.aiPackGenPerMonth > 0}
        />
      </main>
    </div>
  );
}
