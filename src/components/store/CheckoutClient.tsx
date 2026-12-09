"use client";

// Store checkout funnel: review the order, pay, done. Payment is a test step
// for now (no card taken); when Stripe lands, "Pay" redirects to a Stripe
// Checkout Session and the webhook records the purchase instead.

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PackArt } from "./PackArt";
import { Confetti } from "@/components/game/Confetti";
import { PACK_GAME_LABELS, formatPrice, itemTotal, onSale, priceOf, type PackGame, type StorePack } from "@/lib/store";
import { cn } from "@/lib/utils";
import { IconArrowLeft, IconCheck } from "@/components/pixel/icons";

const STEPS = ["Review", "Payment", "Done"] as const;

export function CheckoutClient({ pack, email, testMode }: { pack: StorePack; email: string; testMode: boolean }) {
  const [step, setStepRaw] = useState(0);
  const setStep = (n: number) => {
    setStepRaw(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = priceOf(pack);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/store/purchase", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: pack.slug }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Purchase failed");
      setStep(2);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pixel site-page site-night">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-5 pb-24 pt-6 md:px-8">
        {step < 2 && (
          <Link href={`/store/${pack.slug}`} className="site-back font-hand inline-flex min-h-11 items-center gap-2 self-start text-lg">
            <IconArrowLeft size={16} />
            Back to {pack.title}
          </Link>
        )}

        <ol aria-label="Checkout steps" className="flex items-center gap-2 sm:gap-3">
          {STEPS.map((label, i) => (
            <li key={label} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3" aria-current={i === step ? "step" : undefined}>
              <span className="px-badge font-score site-co-step" data-state={i < step ? "done" : i === step ? "now" : "next"}>
                {i < step ? <IconCheck size={16} /> : i + 1}
              </span>
              <span className="font-hand site-co-step-label" data-on={i <= step || undefined}>
                {label}
              </span>
              {i < STEPS.length - 1 && <span aria-hidden className="site-co-step-rail" data-on={i < step || undefined} />}
            </li>
          ))}
        </ol>

        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_18rem]">
          <AnimatePresence mode="wait">
            <motion.section
              key={step}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0, transition: STEP_MOTION }}
              exit={{ opacity: 0, y: -8, transition: STEP_MOTION }}
              className={cn("panel relative flex min-w-0 flex-col gap-5 p-6 md:p-8", step === 2 && "md:col-span-2")}
            >
              {step === 0 && (
                <>
                  <h1 className="font-display text-3xl md:text-4xl" style={{ color: "var(--p-ink-4)" }}>Review your pack</h1>
                  <div className="flex gap-4">
                    <div className="cartoon-island site-art-frame shrink-0">
                      <PackArt art={pack.art} color={pack.color} accent={pack.accent} className="h-24 w-24" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-display text-2xl leading-tight" style={{ color: "var(--p-ink-4)" }}>{pack.title}</p>
                      <p className="font-hand text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>{pack.tagline}</p>
                    </div>
                  </div>
                  <ul className="flex flex-col">
                    {(Object.keys(pack.counts) as PackGame[]).map((g) => (
                      <li key={g} className="font-hand site-line flex justify-between gap-2 py-1.5 text-lg" style={{ color: "var(--p-ink-4)" }}>
                        <span>{PACK_GAME_LABELS[g].name}</span>
                        <span style={{ color: "var(--p-cream-5)" }}>{pack.counts[g]} {PACK_GAME_LABELS[g].unit}</span>
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={() => setStep(1)} className="px-btn site-btn self-start">
                    Continue to payment
                  </button>
                </>
              )}

              {step === 1 && (
                <>
                  <h1 className="font-display text-3xl md:text-4xl" style={{ color: "var(--p-ink-4)" }}>Payment</h1>
                  {testMode && (
                    <p className="font-hand site-note text-lg leading-snug">
                      Test mode: no card is charged. Secure Stripe checkout goes here.
                    </p>
                  )}
                  <label className="flex flex-col gap-2">
                    <span className="font-score site-field-label">Receipt email</span>
                    <input readOnly value={email} className="px-input font-hand site-field" />
                  </label>
                  <fieldset disabled className="flex flex-col gap-3 opacity-60">
                    <legend className="font-score site-field-label mb-2">Card</legend>
                    <input placeholder="Card number" aria-label="Card number" className="px-input font-hand site-field" />
                    <div className="grid grid-cols-2 gap-3">
                      <input placeholder="MM / YY" aria-label="Expiry date" className="px-input font-hand site-field min-w-0" />
                      <input placeholder="CVC" aria-label="CVC" className="px-input font-hand site-field min-w-0" />
                    </div>
                  </fieldset>
                  {error && (
                    <p role="alert" className="font-hand text-lg" style={{ color: "var(--p-tomato-4)" }}>{error}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                    <button type="button" onClick={pay} disabled={busy} className="px-btn site-btn">
                      {busy ? "Processing…" : testMode ? `Complete test purchase · ${formatPrice(total)}` : `Pay ${formatPrice(total)}`}
                    </button>
                    <button type="button" onClick={() => setStep(0)} className="site-text-btn font-hand text-lg">Back</button>
                  </div>
                </>
              )}

              {step === 2 && (
                <div className="flex flex-col items-center gap-5 py-6 text-center">
                  <Confetti count={60} />
                  <div className="cartoon-island site-art-frame">
                    <PackArt art={pack.art} color={pack.color} accent={pack.accent} className="anim-pop h-40 w-40" />
                  </div>
                  <span className="stamp text-4xl" style={{ color: "var(--p-teal-4)" }}>It&apos;s yours!</span>
                  <h1 className="font-display text-3xl" style={{ color: "var(--p-ink-4)" }}>{pack.title} is in your library</h1>
                  <p className="font-hand max-w-md text-xl leading-snug" style={{ color: "var(--p-ink-2)" }}>
                    Choose it when you set up any game, under Themed pack (or Store packs in Fact Frenzy).
                  </p>
                  <div className="flex flex-wrap justify-center gap-5">
                    <Link href="/dashboard" className="px-btn site-btn">Host a game</Link>
                    <Link href="/store/library" className="px-btn site-btn site-btn--teal">My packs</Link>
                  </div>
                  <Link href="/store" className="site-text-btn font-hand text-lg">Keep shopping</Link>
                </div>
              )}
            </motion.section>
          </AnimatePresence>

          {step < 2 && (
            <aside aria-label="Order summary" className="panel flex h-fit flex-col gap-3 p-5">
              <h2 className="font-display text-2xl" style={{ color: "var(--p-ink-4)" }}>Order summary</h2>
              <Row label={pack.title} value={formatPrice(pack.priceCents)} />
              {onSale(pack) && <Row label="Sale" value={`-${formatPrice(pack.priceCents - total)}`} accent />}
              <Row label="Items" value={String(itemTotal(pack))} />
              <div className="site-total flex items-baseline justify-between gap-3 pt-3">
                <span className="font-display text-xl" style={{ color: "var(--p-ink-4)" }}>Total</span>
                <span className="font-score site-total-val">{formatPrice(total)}</span>
              </div>
              <p className="font-hand text-base leading-snug" style={{ color: "var(--p-cream-5)" }}>
                One-time purchase. Yours to use in every game, forever.
              </p>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

// stepped like the rest of the pixel chrome: 4 held frames, no tween
const STEP_MOTION = { duration: 0.16, ease: (t: number) => Math.min(1, Math.ceil(t * 4) / 4) };

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="font-hand flex items-baseline justify-between gap-3 text-lg" style={{ color: accent ? "var(--p-tomato-4)" : "var(--p-ink-4)" }}>
      <span className="truncate">{label}</span>
      <span className="shrink-0">{value}</span>
    </div>
  );
}
