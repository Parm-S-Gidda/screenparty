"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { BRAND_NAME, LIMITS } from "@/lib/constants";
import { PixelBackdrop } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconPlay, IconX } from "@/components/pixel/icons";
import { TextLink } from "@/components/public/PageParts";

type Mode = "login" | "signup";

const COPY = {
  login: {
    title: "Welcome back",
    body: "Sign in to open a room and pick a game.",
    submit: "Sign in",
    busy: "Signing in…",
  },
  signup: {
    title: "Host your first game",
    body: `Free for up to ${LIMITS.free.maxPlayers} players, no credit card. Players never need an account.`,
    submit: "Create account",
    busy: "Creating account…",
  },
} as const;

const SPRING = { type: "spring", stiffness: 420, damping: 32 } as const;
// stepped like the rest of the pixel chrome: 4 held frames, no tween
const STEPPED = { duration: 0.16, ease: (t: number) => Math.min(1, Math.ceil(t * 4) / 4) };
// the crowd waiting on top of the sign-in panel (32 px frames, 2x at every width)
const CAST = ["ghost", "knight", "party", "wizard", "robot"] as const;

// One card for both modes: the tab pill slides, the copy slides in from the
// side you switched toward, and the card resizes. The URL follows the mode.
export function AuthForm({ mode: initialMode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    searchParams.get("error") === "not_authorized" ? "This app is private." : null
  );
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";
  const dir = signup ? 1 : -1;
  const copy = COPY[mode];

  function switchTo(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setError(null);
    const qs = searchParams.toString();
    window.history.replaceState(null, "", `/${next}${qs ? `?${qs}` : ""}`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error } = signup
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.push(searchParams.get("next") ?? "/dashboard");
    router.refresh();
  }

  const slide = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15 } }
    : {
        initial: { opacity: 0, x: 32 * dir },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -32 * dir },
        transition: STEPPED,
      };

  return (
    <main className="pixel site-page site-night auth-page relative flex flex-1 flex-col items-center px-5">
      <div className="auth-inner relative z-10 flex w-full max-w-2xl flex-col items-center">
        <Link href="/" className="site-logo font-display flex items-center gap-2 leading-none" aria-label={`${BRAND_NAME} home`}>
          <PixelSprite avatarId="party" size={32} paused className="site-logo-sprite px-fixed-size" />
          <span>
            <span style={{ color: "var(--p-mustard-2)" }}>{BRAND_NAME.slice(0, 6)}</span>
            <span style={{ color: "var(--p-coral-2)" }}>{BRAND_NAME.slice(6)}</span>
          </span>
        </Link>

        <div className="auth-cabinet w-full max-w-md">
          <div aria-hidden className="auth-cast">
            {CAST.map((id) => (
              <PixelSprite key={id} avatarId={id} size={64} className="px-fixed-size" />
            ))}
          </div>

          <motion.div layout={!reduce} transition={SPRING} className="panel auth-panel w-full overflow-hidden p-5 sm:p-6">
            <motion.div layout="position" role="tablist" aria-label="Account" className="auth-tabs">
              {(["login", "signup"] as const).map((m) => {
                const active = m === mode;
                return (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls="auth-panel"
                    onClick={() => switchTo(m)}
                    className="auth-tab font-hand"
                  >
                    {active && (
                      <motion.span layoutId="auth-pill" transition={reduce ? { duration: 0 } : STEPPED} className="auth-tab-pill" />
                    )}
                    <span className="relative">{m === "login" ? "Sign in" : "Create account"}</span>
                  </button>
                );
              })}
            </motion.div>

            <form id="auth-panel" role="tabpanel" onSubmit={submit} className="mt-5 flex flex-col gap-4">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={mode} {...slide} className="flex flex-col gap-2">
                  <h1 className="font-display text-balance text-3xl leading-[1.05]" style={{ color: "var(--p-ink-4)" }}>
                    {copy.title}
                  </h1>
                  <p className="font-hand text-lg leading-snug" style={{ color: "var(--p-ink-2)" }}>
                    {copy.body}
                  </p>
                </motion.div>
              </AnimatePresence>

              <motion.div layout="position" transition={SPRING} className="flex flex-col gap-2">
                <label htmlFor="email" className="font-score site-field-label">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "auth-error" : undefined}
                  className="px-input font-hand site-field auth-field"
                />
              </motion.div>

              <motion.div layout="position" transition={SPRING} className="flex flex-col gap-2">
                <label htmlFor="password" className="font-score site-field-label">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={signup ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={[signup && "password-hint", error && "auth-error"].filter(Boolean).join(" ") || undefined}
                  className="px-input font-hand site-field auth-field"
                />
                <AnimatePresence initial={false}>
                  {signup && (
                    <motion.p
                      id="password-hint"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: reduce ? 0.15 : 0.2 }}
                      className="font-hand overflow-hidden text-base"
                      style={{ color: "var(--p-cream-5)" }}
                    >
                      At least 6 characters.
                    </motion.p>
                  )}
                </AnimatePresence>
              </motion.div>

              {error && (
                <p id="auth-error" role="alert" className="auth-error font-hand text-lg leading-snug">
                  <IconX size={16} className="auth-error-icon" />
                  {error}
                </p>
              )}

              {/* wrapper carries the layout move so framer's inline transform never fights px-btn's press */}
              <motion.div layout="position" transition={SPRING} className="mt-1 flex flex-col">
                <button type="submit" className="px-btn site-btn site-btn--big" disabled={busy}>
                  {!busy && <IconPlay size={16} />}
                  {busy ? copy.busy : copy.submit}
                </button>
              </motion.div>
            </form>
          </motion.div>
        </div>

        <p className="auth-foot font-hand text-center text-lg">
          Just joining a friend&apos;s game?{" "}
          <TextLink href="/join" arrow>
            Enter a room code
          </TextLink>
        </p>
      </div>

      <div aria-hidden className="px-only site-world-strip auth-strip">
        <PixelBackdrop scene="lobby" contained />
      </div>
    </main>
  );
}
