"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkRoomCode } from "@/lib/checkRoom";

// Landing page join form: validates the code right here and only moves on to
// the character screen if the room is real and joinable.
export function LandingJoinForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!code) {
      setError("Type the code from the big screen.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await checkRoomCode(code);
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    router.push(`/join?code=${encodeURIComponent(result.code)}`);
  }

  return (
    <form onSubmit={submit} noValidate className="panel site-join flex flex-col gap-4 p-5 sm:p-6">
      <label htmlFor="code" className="font-score site-join-label text-center">
        Got a room code?
      </label>
      <input
        id="code"
        value={code}
        onChange={(e) => {
          // room codes are letters and digits only
          setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
          setError(null);
        }}
        placeholder="CODE"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={6}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "code-error" : undefined}
        className="px-input font-score site-join-input h-16 w-full text-center"
      />
      {error && (
        <p id="code-error" role="alert" className="font-hand -my-1 text-center text-lg" style={{ color: "var(--p-tomato-4)" }}>
          {error}
        </p>
      )}
      <button type="submit" className="px-btn site-btn site-btn--mustard site-btn--big" disabled={busy}>
        {busy ? "Checking…" : "Join the game!"}
      </button>
    </form>
  );
}
