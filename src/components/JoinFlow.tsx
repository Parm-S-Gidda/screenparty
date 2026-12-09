"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AVATARS, BRAND_NAME, LIMITS } from "@/lib/constants";
import { savePlayerSession } from "@/lib/playerSession";
import { checkRoomCode } from "@/lib/checkRoom";
import { Mascot } from "@/components/cartoon/Mascot";
import { PixelBackdrop } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { IconX } from "@/components/pixel/icons";

const label = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

// Two steps: (1) enter + validate a room code, (2) pick a name and character.
// The code is locked once validated, changing it means going back a step.
export function JoinFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduce = useReducedMotion();
  const initialCode = searchParams.get("code")?.toUpperCase() ?? "";

  const [step, setStep] = useState<"code" | "profile">("code");
  const [codeInput, setCodeInput] = useState(initialCode);
  const [roomCode, setRoomCode] = useState<string | null>(null); // validated
  const [checking, setChecking] = useState(Boolean(initialCode));
  const [username, setUsername] = useState("");
  const [avatarId, setAvatarId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // arriving from the landing page (or a link) with a code: validate it once
  useEffect(() => {
    if (!initialCode) return;
    let cancelled = false;
    void checkRoomCode(initialCode).then((result) => {
      if (cancelled) return;
      setChecking(false);
      if (result.ok) {
        setRoomCode(result.code);
        setStep("profile");
      } else {
        setError(result.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialCode]);

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (checking) return;
    if (!codeInput) {
      setError("Type the code from the big screen.");
      return;
    }
    setChecking(true);
    setError(null);
    const result = await checkRoomCode(codeInput);
    setChecking(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRoomCode(result.code);
    setStep("profile");
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!roomCode) return;
    if (!username.trim()) {
      setError("Add your name so everyone knows who you are.");
      return;
    }
    if (!avatarId) {
      setError("Pick a character!");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: roomCode, username, avatarId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not join");
      savePlayerSession({
        playerId: body.playerId,
        token: body.token,
        roomCode: body.roomCode,
        username,
        avatarId,
      });
      router.push(`/play/${body.roomCode}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const forward = step === "profile" ? 1 : -1;
  const stepMotion = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15 } }
    : {
        initial: { opacity: 0, x: 48 * forward },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -48 * forward },
        transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
      };

  const errorLine = error && (
    <p id="join-error" role="alert" className="auth-error font-hand">
      <IconX size={16} className="auth-error-icon" />
      {error}
    </p>
  );

  return (
    <main className="pixel join-page relative flex w-full flex-1 flex-col px-4 sm:px-5">
      {/* the rooftop world, full strength: this is the game's title screen */}
      <PixelBackdrop scene="lobby" />

      <header className="join-head relative z-10 mx-auto flex w-full items-center justify-between gap-3">
        <Link href="/" className="auth-home font-display flex items-center gap-2 leading-none" aria-label={`${BRAND_NAME} home`}>
          <PixelSprite avatarId="party" size={32} paused className="px-fixed-size" />
          <span>
            <span style={{ color: "var(--p-mustard-2)" }}>{BRAND_NAME.slice(0, 6)}</span>
            <span style={{ color: "var(--p-coral-2)" }}>{BRAND_NAME.slice(6)}</span>
          </span>
        </Link>
        <span className="join-pips" aria-label={`Step ${step === "code" ? 1 : 2} of 2`}>
          <i data-on="" />
          <i data-on={step === "profile" ? "" : undefined} />
        </span>
      </header>

      <div className="relative z-10 flex flex-1 flex-col">
        <AnimatePresence mode="wait" initial={false}>
          {step === "code" ? (
            <motion.form
              key="code"
              {...stepMotion}
              onSubmit={submitCode}
              noValidate
              className="join-code-step mx-auto my-auto flex w-full flex-col items-center py-8"
            >
              <div className="auth-card w-full">
                <div className="auth-form flex flex-col gap-5">
                  <div className="flex flex-col gap-1.5">
                    <h1 className="auth-title font-display">Join the show</h1>
                    <p className="auth-body font-hand">Type the room code from the big screen.</p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="room-code" className="auth-label font-hand">
                      Room code
                    </label>
                    <input
                      id="room-code"
                      value={codeInput}
                      onChange={(e) => {
                        // room codes are letters and digits only
                        setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
                        setError(null);
                      }}
                      placeholder="ABCD"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={6}
                      autoFocus
                      disabled={checking && Boolean(initialCode)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? "join-error" : undefined}
                      className="auth-field join-code font-score"
                    />
                  </div>
                  {errorLine}
                  <button type="submit" className="px-btn site-btn auth-submit" disabled={checking}>
                    {checking ? "Checking…" : "Next"}
                  </button>
                </div>
              </div>
              <p className="auth-foot font-hand">
                Hosting tonight? <Link href="/login">Sign in</Link>
              </p>
            </motion.form>
          ) : (
            <motion.form key="profile" {...stepMotion} onSubmit={join} noValidate className="join-select mx-auto my-auto w-full py-6">
              <div className="auth-card join-card">
                {/* left: you, on stage */}
                <div className="join-you">
                  <div className="join-room font-hand">
                    <span>
                      Room <b className="font-score">{roomCode}</b>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStep("code");
                        setRoomCode(null);
                        setError(null);
                      }}
                      className="join-change"
                    >
                      Change room
                    </button>
                  </div>

                  <div className="join-stage" aria-hidden>
                    <AnimatePresence mode="popLayout" initial={false}>
                      {avatarId ? (
                        <motion.div key={avatarId} className="px-pop">
                          <Mascot avatarId={avatarId} size={128} expression="correct" />
                        </motion.div>
                      ) : (
                        <span key="none" className="join-stage-empty font-hand">
                          Pick a character
                        </span>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="player-name" className="auth-label font-hand">
                      Your name
                    </label>
                    <input
                      id="player-name"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        setError(null);
                      }}
                      placeholder="Sam"
                      autoComplete="off"
                      maxLength={LIMITS.usernameMaxLength}
                      required
                      autoFocus
                      aria-describedby={error ? "join-error" : undefined}
                      className="auth-field font-hand"
                    />
                  </div>

                  {/* primary action: in the left column on wide screens, pinned to the thumb on phones */}
                  <div className="join-go flex flex-col gap-3">
                    {errorLine}
                    <button type="submit" className="px-btn site-btn auth-submit" disabled={busy}>
                      {busy ? "Joining…" : "Let's go!"}
                    </button>
                  </div>
                </div>

                {/* right: the roster */}
                <fieldset className="join-roster">
                  <legend className="auth-label font-hand">Choose your character</legend>
                  <div className="join-grid">
                    {AVATARS.map((avatar) => {
                      const selected = avatarId === avatar.id;
                      return (
                        <button
                          key={avatar.id}
                          type="button"
                          data-sfx-hover
                          onClick={() => {
                            setAvatarId(avatar.id);
                            setError(null);
                          }}
                          className="join-tile"
                          data-selected={selected ? "" : undefined}
                          aria-label={label(avatar.id)}
                          aria-pressed={selected}
                        >
                          <Mascot avatarId={avatar.id} size={64} animate={selected} expression={selected ? "buzzed" : "idle"} />
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}
