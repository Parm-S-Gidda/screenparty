"use client";

// Live demo for the Number Crunch tutorial: a scripted fake round drawn with
// the same props the real game uses (NumScale, RevealRow, mascots, stamps).

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mascot } from "@/components/cartoon/Mascot";
import { Stamp } from "@/components/cartoon/Stamp";
import { NumScale, RevealRow } from "@/components/screens/NumViews";
import { Cast, Phone, cheer, pop, type SceneProps } from "./demo";

const THEME = { theme: "Spicy foods", low: "basically milk", high: "call an ambulance" };
const GUESSER = { avatarId: "detective", username: "Sam" };
// each writer's secret number, what they wrote, and what Sam guessed
const CAST = [
  { avatarId: "chef", username: "Priya", number: 2, example: "Ketchup", guess: 2 },
  { avatarId: "pirate", username: "Marcus", number: 9, example: "Ghost pepper", guess: 5 },
  { avatarId: "wizard", username: "Jules", number: 10, example: "The surface of the sun", guess: 10 },
];
const points = (diff: number) => (diff === 0 ? 200 : diff <= 1 ? 100 : diff <= 2 ? 50 : 0);
// same formula as revealRound in src/lib/game/num.ts
const GUESSER_BONUS = Math.round(100 * Math.max(0, 1 - CAST.reduce((s, c) => s + Math.abs(c.number - c.guess), 0) / CAST.length / 9));

export function NumTutorialScene({ scene, hostMode }: SceneProps) {
  switch (scene) {
    case "welcome":
      return (
        <div className="flex flex-col items-center gap-8 text-center">
          <h2 className="font-display text-[clamp(3.5rem,9vw,6.5rem)] uppercase leading-[0.9]" style={{ color: "var(--mustard)" }}>
            Number
            <span className="block" style={{ color: "var(--cream)" }}>Crunch</span>
          </h2>
          <Cast members={[GUESSER, ...CAST]} />
        </div>
      );

    case "theme":
      return <NumScale theme={THEME.theme} low={`1 = ${THEME.low}`} high={`10 = ${THEME.high}`} />;

    case "guesser":
      return (
        <div className="flex w-full flex-col items-center gap-8">
          <div className="flex flex-wrap items-center justify-center gap-6">
            <Mascot avatarId={GUESSER.avatarId} size={128} expression="buzzed" />
            <motion.div initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...cheer, delay: 0.25 }}>
              <Stamp color="mustard" size="lg">The guesser</Stamp>
            </motion.div>
          </div>
          <NumScale theme={THEME.theme} low="1 = ?" high="10 = ?" size="md" markers={[{ n: 5, label: "no numbers for you", tone: "ink" }]} />
        </div>
      );

    case "numbers":
      return (
        <div className="flex flex-wrap items-end justify-center gap-6">
          {CAST.map((c, i) => (
            <motion.div key={c.username} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...pop, delay: i * 0.12 }}>
              <Phone owner={c}>
                <span className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--cream-muted)" }}>secret number</span>
                <span className="font-score text-[64px] leading-none tabular-nums" style={{ color: "var(--mustard)" }}>{c.number}</span>
                <span className="font-hand text-base" style={{ color: "var(--cream-muted)" }}>shh</span>
              </Phone>
            </motion.div>
          ))}
        </div>
      );

    case "examples":
      return (
        <div className="flex flex-wrap items-end justify-center gap-6">
          {CAST.map((c, i) => (
            <motion.div key={c.username} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...pop, delay: i * 0.12 }}>
              {/* number in a top chip, the hint filling a cream card: no dead space */}
              <Phone owner={c} className="w-[15.5rem] justify-start p-3">
                <span className="chip self-start text-base tabular-nums" style={{ color: "var(--mustard)" }}>secret {c.number}</span>
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.6 + i * 0.5, duration: 0 }}
                  className="panel-paper font-hand flex min-h-28 w-full items-center justify-center px-3 py-3 text-center text-2xl leading-tight"
                  style={{ background: "var(--card-white)", color: "var(--ink)" }}
                >
                  {c.example}
                </motion.span>
              </Phone>
            </motion.div>
          ))}
        </div>
      );

    case "guessing":
      return (
        <div className="flex w-full flex-col items-center gap-6">
          <div className="flex items-center gap-3">
            <Mascot avatarId={GUESSER.avatarId} size={64} animate={false} className="px-tv3" />
            <p className="px-plate font-hand text-2xl">Sam places them one at a time…</p>
          </div>
          <SlidingScale />
        </div>
      );

    case "reveal":
      return (
        <div className="flex w-full max-w-4xl flex-col gap-3">
          {CAST.map((c, i) => (
            <RevealRow key={c.username} index={i} ex={{ exampleText: c.example, actualNumber: c.number, guessedNumber: c.guess, points: points(Math.abs(c.number - c.guess)) }} author={c} />
          ))}
        </div>
      );

    case "guesserScore":
      return (
        <div className="flex flex-col items-center gap-6">
          <Mascot avatarId={GUESSER.avatarId} size={128} expression="correct" />
          <Stamp color="green" size="xl">+{GUESSER_BONUS} accuracy</Stamp>
          <p className="px-plate font-hand text-2xl">Two bullseyes, one ghost pepper incident.</p>
        </div>
      );

    case "finale":
      return (
        <div className="flex flex-col items-center gap-8 text-center">
          <Cast members={[...CAST, GUESSER]} crown={hostMode === "virtual" ? 2 : undefined} />
          <p className="font-display text-4xl uppercase leading-tight md:text-5xl" style={{ color: "var(--cream)" }}>
            Everyone guesses once.
            <span className="block" style={{ color: "var(--mustard)" }}>Most points wins.</span>
          </p>
          {hostMode === "self" && (
            // a picture of the real control, not a working button
            <span aria-hidden className="btn-rough pointer-events-none px-10 py-3 text-2xl">
              Next round
            </span>
          )}
        </div>
      );

    default:
      return null;
  }
}

/** Sam places one example at a time: the pick wobbles, settles, then the real number flips. */
const BEATS = 5; // start, wobble, settle, flip, hold
const SLIDE_PATH = CAST.flatMap((c) => [5, c.guess > 5 ? c.guess - 2 : c.guess + 2, c.guess, c.guess, c.guess]);

function SlidingScale() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, SLIDE_PATH.length - 1)), 650);
    return () => clearInterval(id);
  }, []);
  const index = Math.floor(step / BEATS);
  const current = CAST[index];
  const flipped = step % BEATS >= 3;
  const diff = Math.abs(current.number - current.guess);
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <NumScale
        theme={THEME.theme}
        low={`1 = ${THEME.low}`}
        high={`10 = ${THEME.high}`}
        size="md"
        pointer={flipped ? undefined : { n: SLIDE_PATH[step], avatarId: GUESSER.avatarId }}
        flip={flipped ? { guess: current.guess, actual: current.number } : undefined}
      />
      <p className="px-plate font-score text-xs uppercase tracking-[0.2em]">Answer {index + 1} of {CAST.length}</p>
      <AnimatePresence mode="wait">
        <motion.div key={current.example} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={pop} className="panel-paper flex flex-col items-center gap-3 px-8 py-4 text-center">
          <p className="font-hand text-3xl leading-tight" style={{ color: "var(--ink)" }}>&ldquo;{current.example}&rdquo;</p>
          {flipped && (
            <p className="font-score text-base tabular-nums" style={{ color: "var(--ink-body)" }}>
              guess {current.guess} · really {current.number} · {diff === 0 ? "Exact!" : `off by ${diff}`}
            </p>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
