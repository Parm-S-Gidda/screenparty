import Link from "next/link";
import { LIMITS, AI_HOST_FREE_BETA } from "@/lib/constants";
import { AVAILABLE_GAMES } from "@/lib/games";
import { RevealItem, RevealList } from "@/components/public/Reveal";
import { IconCheck } from "@/components/pixel/icons";

const GAME_COUNT = AVAILABLE_GAMES.length;

const PLANS = [
  {
    name: "Free",
    price: "$0",
    cadence: "forever",
    features: [
      `Up to ${LIMITS.free.maxPlayers} players per room`,
      `All ${GAME_COUNT} games`,
      `${LIMITS.free.roomTtlHours}-hour rooms`,
      `${LIMITS.free.aiHostGamesPerMonth} Virtual Host games a month${AI_HOST_FREE_BETA ? " (beta)" : ""}`,
      `Up to ${LIMITS.free.maxQuestions} questions per game`,
    ],
    cta: { label: "Host free", href: "/signup" },
  },
  {
    name: "Party Pass",
    price: "$5.99",
    cadence: "once · 24 hours",
    features: [
      `Up to ${LIMITS.party_plus.maxPlayers} players per room`,
      `All ${GAME_COUNT} games`,
      `${LIMITS.party_plus.roomTtlHours}-hour rooms`,
      "Virtual Host at Party+ limits",
      `Up to ${LIMITS.party_plus.maxQuestions} questions per game`,
      "Buy again to add 24 more hours",
      "No subscription",
    ],
    cta: { label: "Get a Party Pass", href: "/signup" },
    featured: "Best for one night",
  },
  {
    name: "Party+",
    price: "$10",
    cadence: "per month",
    features: [
      `Up to ${LIMITS.party_plus.maxPlayers} players per room`,
      `All ${GAME_COUNT} games`,
      `${LIMITS.party_plus.roomTtlHours}-hour rooms`,
      `${LIMITS.party_plus.aiHostGamesPerMonth} Virtual Host games a month`,
      `Up to ${LIMITS.party_plus.maxQuestions} questions per game`,
      "Cancel any time",
    ],
    cta: { label: "Start Party+", href: "/signup" },
  },
  {
    name: "Pro Host",
    price: "$30",
    cadence: "per month",
    features: [
      `Up to ${LIMITS.pro_host.maxPlayers} players per room`,
      `All ${GAME_COUNT} games`,
      `${LIMITS.pro_host.roomTtlHours}-hour rooms`,
      `${LIMITS.pro_host.aiHostGamesPerMonth} Virtual Host games a month`,
      `Up to ${LIMITS.pro_host.maxQuestions} questions per game`,
      `Up to ${LIMITS.pro_host.maxRoomsPerDay} rooms a day`,
      "Cancel any time",
    ],
    cta: { label: "Choose Pro Host", href: "/signup" },
  },
] as const;

export function PricingSection() {
  return (
    <RevealList className="grid gap-x-6 gap-y-10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
      {PLANS.map((plan) => {
        const featured = "featured" in plan;
        return (
          <RevealItem
            key={plan.name}
            className="panel site-plan relative flex flex-col gap-4 p-6 pt-7"
            style={featured ? { ["--frame" as string]: "var(--p-mustard-3)" } : undefined}
          >
            {featured && <span className="px-badge font-score site-plan-badge">{plan.featured}</span>}
            <div>
              <h3 className="font-display text-2xl" style={{ color: "var(--p-ink-4)" }}>
                {plan.name}
              </h3>
              <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-score site-price">{plan.price}</span>
                <span className="font-hand text-lg" style={{ color: "var(--p-cream-5)" }}>
                  {plan.cadence}
                </span>
              </p>
            </div>
            <ul className="site-plan-list flex flex-1 flex-col gap-2 pt-4">
              {plan.features.map((f) => (
                <li key={f} className="font-hand flex items-start gap-2.5 text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                  <IconCheck size={16} className="mt-1 shrink-0" style={{ color: "var(--p-leaf-4)" }} />
                  {f}
                </li>
              ))}
            </ul>
            <Link href={plan.cta.href} className={`px-btn site-btn mt-1 w-full ${featured ? "" : "site-btn--ink"}`}>
              {plan.cta.label}
            </Link>
          </RevealItem>
        );
      })}
    </RevealList>
  );
}
