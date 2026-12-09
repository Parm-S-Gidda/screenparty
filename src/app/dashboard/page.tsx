import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  BRAND_NAME,
  LIMITS,
  PLAN_LABELS,
  dayPassActive,
  resolveTier,
  tierFromString,
} from "@/lib/constants";
import { SignOutButton } from "@/components/SignOutButton";
import { BillingNotice } from "@/components/BillingNotice";
import { GameCardDeck } from "@/components/GameCardDeck";
import { PixelSprite } from "@/components/pixel/PixelSprite";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard");
  const { billing } = await searchParams;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("plan_tier, day_pass_expires_at")
    .eq("id", user.id)
    .single();
  const planTier = resolveTier(profile);
  const hasDayPass = dayPassActive(profile) && tierFromString(profile?.plan_tier) === "free";
  const subscribed = tierFromString(profile?.plan_tier) !== "free";

  const monthStart = new Date();
  const period = `${monthStart.getUTCFullYear()}-${String(monthStart.getUTCMonth() + 1).padStart(2, "0")}-01`;
  const { data: usage } = await admin
    .from("usage_limits")
    .select("metric, used")
    .eq("user_id", user.id)
    .eq("period_start", period);
  const usedOf = (metric: string) => usage?.find((u) => u.metric === metric)?.used ?? 0;

  const { data: rooms } = await admin
    .from("rooms")
    .select("id, room_code, status, created_at, expires_at")
    .eq("host_user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  const activeRooms = (rooms ?? []).filter(
    (r) =>
      (r.status === "lobby" || r.status === "in_game") &&
      new Date(r.expires_at) > new Date()
  );

  // same day window the room-limit check uses (PRD §24)
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count: roomsToday } = await admin
    .from("rooms")
    .select("id", { count: "exact", head: true })
    .eq("host_user_id", user.id)
    .gte("created_at", dayStart.toISOString());

  const limits = LIMITS[planTier];
  const planName = hasDayPass ? "Party Pass" : PLAN_LABELS[planTier];
  const meters = [
    { label: "Virtual Host games", used: usedOf("ai_host_games"), max: limits.aiHostGamesPerMonth, when: "this month" },
    { label: "Rooms opened", used: roomsToday ?? 0, max: limits.maxRoomsPerDay, when: "today" },
  ];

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
          <nav aria-label="Dashboard" className="dash-nav flex flex-wrap items-center">
            <Link href="/store" className="site-nav-link font-hand">
              Pack store
            </Link>
            <Link href="/store/library" className="site-nav-link font-hand">
              My packs
            </Link>
            <Link href="/account" className="site-nav-link font-hand">
              Account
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

        {/* a live room is the fastest way back into the party, so it leads */}
        {activeRooms.length > 0 && (
          <section aria-labelledby="live-heading" className="mb-12">
            <h2 id="live-heading" className="font-display dash-h2 mb-5">
              <span aria-hidden className="dash-onair font-score">On air</span>
              {activeRooms.length === 1 ? "Your room is live" : "Your live rooms"}
            </h2>
            <ul className="flex flex-col gap-5">
              {activeRooms.map((room, i) => (
                <li key={room.id} className="panel dash-room flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                    <div className="flex flex-col gap-2">
                      <span className="font-score dash-label">Room code</span>
                      <span className="font-score dash-code">{room.room_code}</span>
                    </div>
                    <span className="px-badge font-score dash-status" data-live={room.status === "lobby" ? "lobby" : "game"}>
                      <span aria-hidden className="dash-status-dot" />
                      {room.status === "lobby" ? "In the lobby" : "Game on"}
                    </span>
                  </div>
                  <Link
                    href={`/screen/${room.room_code}`}
                    className={`px-btn site-btn max-sm:w-full ${i === 0 ? "" : "site-btn--ink"}`}
                  >
                    Open big screen
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mb-8 flex flex-col gap-3">
          <h1 className="font-display dash-h1">
            What are we <span style={{ color: "var(--p-mustard-2)" }}>playing?</span>
          </h1>
          <p className="font-hand dash-lede">
            Pick a game to set up a room. You&apos;ll get a code for everyone to join.
          </p>
        </div>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-12">
          <section aria-label="Games">
            <GameCardDeck />
          </section>

          <aside aria-label="Your plan" className="flex flex-col gap-6 lg:sticky lg:top-6 lg:h-fit">
            <div className="panel dash-plan flex flex-col gap-5 p-5">
              <div className="flex items-center gap-3">
                <PixelSprite avatarId="wizard" size={64} paused className="px-fixed-size shrink-0" />
                <div className="min-w-0">
                  <p className="font-score dash-label">Your plan</p>
                  <p className="font-display mt-1 text-2xl leading-tight" style={{ color: "var(--p-ink-4)" }}>
                    {planName}
                  </p>
                  {hasDayPass && profile?.day_pass_expires_at && (
                    <p className="font-hand text-base" style={{ color: "var(--p-cream-5)" }}>
                      Ends {new Date(profile.day_pass_expires_at).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}
                    </p>
                  )}
                </div>
              </div>

              <dl className="site-dots flex flex-col gap-4" style={{ ["--dots" as string]: "var(--p-cream-4)" }}>
                {meters.map((m) => {
                  const pct = m.max > 0 ? Math.min(100, Math.round((m.used / m.max) * 100)) : 0;
                  const full = m.used >= m.max;
                  const lit = Math.round(pct / 10);
                  return (
                    <div key={m.label} className="flex flex-col gap-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="font-hand text-lg leading-tight" style={{ color: "var(--p-ink-2)" }}>
                          {m.label} <span style={{ color: "var(--p-cream-5)" }}>{m.when}</span>
                        </dt>
                        <dd className="font-score dash-count" style={{ color: full ? "var(--p-tomato-4)" : "var(--p-ink-4)" }}>
                          {m.used}/{m.max}
                        </dd>
                      </div>
                      <div aria-hidden className="px-bar" data-tone={full ? "low" : "ok"}>
                        {Array.from({ length: 10 }, (_, s) => (
                          <span key={s} className="px-bar-seg" data-on={s < lit || undefined} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </dl>

              <Link href="/account" className="px-btn site-btn site-btn--ink dash-plan-btn w-full">
                {subscribed || hasDayPass ? "Manage plan" : "Need a bigger room? Upgrade"}
              </Link>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
