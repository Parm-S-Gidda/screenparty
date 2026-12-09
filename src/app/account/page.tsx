import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SignOutButton } from "@/components/SignOutButton";
import { AccountPlans } from "@/components/AccountPlans";
import { BillingNotice } from "@/components/BillingNotice";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import {
  BRAND_NAME,
  PLAN_LABELS,
  dayPassActive,
  resolveTier,
  tierFromString,
} from "@/lib/constants";

// Account & plan management: what you're on, what's included, upgrade or
// downgrade. Actual payment changes happen in Stripe (checkout / portal).
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account");
  const { billing } = await searchParams;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("plan_tier, day_pass_expires_at")
    .eq("id", user.id)
    .single();
  const { data: sub } = await admin
    .from("subscriptions")
    .select("status, current_period_end")
    .eq("user_id", user.id)
    .maybeSingle();

  const subscribedTier = tierFromString(profile?.plan_tier);
  const effectiveTier = resolveTier(profile);
  const hasDayPass = dayPassActive(profile) && subscribedTier === "free";

  const planName = hasDayPass ? "Party Pass" : PLAN_LABELS[effectiveTier];
  const status =
    hasDayPass && profile?.day_pass_expires_at
      ? `Active until ${new Date(profile.day_pass_expires_at).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}`
      : subscribedTier !== "free" && sub?.current_period_end
        ? `${sub.status === "past_due" ? "Payment retrying, next try" : "Renews"} ${new Date(sub.current_period_end).toLocaleDateString(undefined, { month: "long", day: "numeric" })}`
        : "Free forever. Upgrade any time.";

  return (
    <div className="pixel site-page site-night flex flex-1 flex-col">
      <header className="dash-bar">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-2 md:px-8">
          <Link href="/" className="site-logo font-display flex items-center gap-2 leading-none" aria-label={`${BRAND_NAME} home`}>
            <PixelSprite avatarId="party" size={32} paused className="px-fixed-size" />
            <span>
              <span style={{ color: "var(--p-mustard-2)" }}>{BRAND_NAME.slice(0, 6)}</span>
              <span style={{ color: "var(--p-coral-2)" }}>{BRAND_NAME.slice(6)}</span>
            </span>
          </Link>
          <nav aria-label="Account" className="dash-nav flex flex-wrap items-center">
            <Link href="/dashboard" className="site-nav-link font-hand">
              Dashboard
            </Link>
            <Link href="/join" className="site-nav-link font-hand">
              Join a game
            </Link>
            <SignOutButton />
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 md:px-8 md:pt-10">
        {billing === "success" && <BillingNotice kind="success" />}
        {billing === "cancelled" && <BillingNotice kind="cancelled" />}

        <section aria-labelledby="account-heading" className="mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex min-w-0 flex-col gap-3">
            <h1 id="account-heading" className="font-display dash-h1">
              You&apos;re on <span style={{ color: "var(--p-mustard-2)" }}>{planName}</span>
            </h1>
            <p className="font-hand dash-lede">{status}</p>
          </div>
          <dl className="site-tile dash-who flex min-w-0 flex-col gap-2 px-4 py-3">
            <dt className="font-score dash-label" style={{ color: "var(--p-cream-3)" }}>
              Signed in as
            </dt>
            <dd className="font-hand break-all text-lg leading-tight" style={{ color: "var(--p-cream-1)" }}>
              {user.email}
            </dd>
          </dl>
        </section>

        <section aria-labelledby="plans-heading">
          <h2 id="plans-heading" className="font-display dash-h2 mb-6">
            Plans
          </h2>
          <AccountPlans
            subscribedTier={subscribedTier}
            dayPassUntil={profile?.day_pass_expires_at ?? null}
            passActive={hasDayPass}
          />
        </section>
      </main>
    </div>
  );
}
