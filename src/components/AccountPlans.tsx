"use client";

import { useState } from "react";
import { LIMITS, type PlanTier } from "@/lib/constants";
import type { PurchasePlan } from "@/lib/billing/stripe";
import { IconCheck } from "@/components/pixel/icons";

// Plan comparison + upgrade/downgrade actions for the account page.
// Subscribers change or cancel plans through the Stripe customer portal;
// free hosts start a checkout.

function features(tier: Exclude<PlanTier, "free"> | "free"): string[] {
  const l = LIMITS[tier];
  return [
    `Up to ${l.maxPlayers} players per room`,
    `${l.maxQuestions} questions per game`,
    `${l.roomTtlHours}-hour rooms`,
    `${l.maxRoomsPerDay} rooms per day`,
    `${l.aiHostGamesPerMonth} AI-hosted games / month`,
    `${l.elevenLabsCharsPerMonth.toLocaleString()} AI voice characters / month`,
  ];
}

type CardDef = {
  key: "free" | PurchasePlan;
  title: string;
  price: string;
  cadence: string;
  blurb: string;
  features: string[];
};

const CARDS: CardDef[] = [
  {
    key: "free",
    title: "Free",
    price: "$0",
    cadence: "forever",
    blurb: "Everything you need for a casual game night.",
    features: features("free"),
  },
  {
    key: "party_pass",
    title: "Party Pass",
    price: "$5.99",
    cadence: "one-time · 24 hours",
    blurb: "All of Party+ for a day. No subscription.",
    features: features("party_plus"),
  },
  {
    key: "party_plus",
    title: "Party+",
    price: "$10",
    cadence: "per month",
    blurb: "For regular hosts who want the full show.",
    features: features("party_plus"),
  },
  {
    key: "pro_host",
    title: "Pro Host",
    price: "$30",
    cadence: "per month",
    blurb: "Big rooms, long sessions, top AI limits.",
    features: features("pro_host"),
  },
];

export function AccountPlans({
  subscribedTier,
  dayPassUntil,
  passActive,
}: {
  subscribedTier: PlanTier; // subscription only, day pass is passed separately
  dayPassUntil: string | null;
  passActive: boolean; // computed server-side (render must stay pure)
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const subscribed = subscribedTier !== "free";

  async function go(endpoint: "checkout" | "portal", plan?: PurchasePlan) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/billing/${endpoint}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: plan ? JSON.stringify({ plan }) : undefined,
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Billing request failed");
      window.location.assign(body.url);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function actionFor(card: CardDef): { label: string; onClick?: () => void; disabled?: boolean } {
    switch (card.key) {
      case "free":
        if (subscribed)
          return { label: "Downgrade", onClick: () => go("portal") };
        return { label: passActive ? "Back here after your pass" : "Current plan", disabled: true };
      case "party_pass":
        if (subscribed) return { label: "Covered by your plan", disabled: true };
        if (passActive)
          return {
            label: `Active until ${new Date(dayPassUntil!).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
            disabled: true,
          };
        return { label: "Buy Party Pass", onClick: () => go("checkout", "party_pass") };
      case "party_plus":
        if (subscribedTier === "party_plus") return { label: "Current plan", disabled: true };
        if (subscribedTier === "pro_host")
          return { label: "Downgrade", onClick: () => go("portal") };
        return { label: "Subscribe", onClick: () => go("checkout", "party_plus") };
      case "pro_host":
        if (subscribedTier === "pro_host") return { label: "Current plan", disabled: true };
        if (subscribedTier === "party_plus")
          return { label: "Upgrade", onClick: () => go("portal") };
        return { label: "Subscribe", onClick: () => go("checkout", "pro_host") };
    }
  }

  const currentKey: CardDef["key"] = subscribed
    ? (subscribedTier as CardDef["key"])
    : passActive
      ? "party_pass"
      : "free";

  // one mustard action per view: the next plan up that the host can buy (never a downgrade)
  const currentIndex = CARDS.findIndex((c) => c.key === currentKey);
  const goKey = CARDS.find((c, i) => i > currentIndex && !actionFor(c).disabled)?.key;

  return (
    <div className="flex flex-col gap-8">
      <ul className="grid gap-x-6 gap-y-10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {CARDS.map((card) => {
          const action = actionFor(card);
          const isCurrent = card.key === currentKey;
          return (
            <li
              key={card.key}
              className="panel site-plan relative flex flex-col gap-4 p-5 pt-7"
              data-current={isCurrent || undefined}
            >
              {isCurrent && <span className="px-badge font-score site-plan-badge">Your plan</span>}
              <div>
                <h3 className="font-display text-2xl" style={{ color: "var(--p-ink-4)" }}>
                  {card.title}
                </h3>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-score site-price">{card.price}</span>
                  <span className="font-hand text-lg" style={{ color: "var(--p-cream-5)" }}>
                    {card.cadence}
                  </span>
                </p>
                <p className="font-hand mt-2 text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                  {card.blurb}
                </p>
              </div>
              <ul className="site-dots flex flex-1 flex-col gap-2" style={{ ["--dots" as string]: "var(--p-cream-4)" }}>
                {card.features.map((f) => (
                  <li key={f} className="font-hand flex items-start gap-2.5 text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                    <IconCheck size={16} className="mt-1 shrink-0" style={{ color: "var(--p-leaf-4)" }} />
                    {f}
                  </li>
                ))}
              </ul>
              {action.disabled ? (
                <p className="dash-plan-state font-hand min-h-11 content-center text-center text-lg">
                  {action.label}
                </p>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={action.onClick}
                  className={`px-btn site-btn w-full ${card.key === goKey ? "" : "site-btn--ink"}`}
                >
                  {busy ? "One moment…" : action.label}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {error && (
        <p role="alert" className="px-frame dash-error font-hand px-3 py-2 text-center text-lg">
          {error}
        </p>
      )}

      {subscribed && (
        <div className="panel flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-xl" style={{ color: "var(--p-ink-4)" }}>Billing</p>
            <p className="font-hand text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
              Payment method, invoices and cancelling all live in the Stripe billing portal.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => go("portal")}
            className="px-btn site-btn site-btn--ink shrink-0 max-sm:w-full"
          >
            Open billing portal
          </button>
        </div>
      )}
    </div>
  );
}
