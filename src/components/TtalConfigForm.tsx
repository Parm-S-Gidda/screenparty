"use client";

import { useState } from "react";
import type { HostStyle } from "@/lib/ai/hostRules";
import {
  AUTO_SKIP_OPTIONS,
  LIMITS,
  TTAL_COLLECT_SECOND_OPTIONS,
  TTAL_DEFAULT_COLLECT_SECONDS,
  TTAL_DEFAULT_ROUNDS,
  TTAL_ROUND_OPTIONS,
  type PlanTier,
} from "@/lib/constants";
import {
  ChoiceCards,
  HostStyleRow,
  OptionChips,
  SettingRow,
  SetupSection,
  SetupShell,
  PlayerCapRow,
  TutorialRow,
  createRoom,
} from "@/components/setup/SetupParts";

export function TtalConfigForm({ planTier }: { planTier: PlanTier }) {
  const [variation, setVariation] = useState<"two_truths" | "two_lies">("two_truths");
  const [rounds, setRounds] = useState(TTAL_DEFAULT_ROUNDS);
  const [hostMode, setHostMode] = useState<"self" | "virtual">("self");
  const [hostStyle, setHostStyle] = useState<HostStyle>("friendly");
  const [tutorial, setTutorial] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState<number>(LIMITS[planTier].maxPlayers);
  const [collectingSeconds, setCollectingSeconds] = useState(TTAL_DEFAULT_COLLECT_SECONDS);
  const [autoSkipSeconds, setAutoSkipSeconds] = useState(45);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const examplePlayers = Math.min(maxPlayers, 6);
  const secondsPerTurn = hostMode === "virtual" ? autoSkipSeconds + 15 : 40;
  const minutes = Math.ceil((rounds * (collectingSeconds + examplePlayers * secondsPerTurn)) / 60);

  async function launch() {
    setBusy(true);
    setError(null);
    try {
      const code = await createRoom({
        maxPlayers,
        tutorial,
        gameType: "ttal",
        variation,
        rounds,
        hostMode,
        hostStyle,
        collectingSeconds,
        autoSkipSeconds,
      });
      return code;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <SetupShell
      gameType="ttal"
      title="Two Truths and a Lie"
      desc="3+ players. Spot the odd statement for 100 points. Earn 50 for each player you fool."
      error={error}
      busy={busy}
      onLaunch={launch}
    >
      <SetupSection title="Pick the twist">
        <ChoiceCards
          label="Variation"
          value={variation}
          onChange={setVariation}
          options={[
            { value: "two_truths", label: "2 truths, 1 lie", desc: "Spot the lie among three statements." },
            { value: "two_lies", label: "2 lies, 1 truth", desc: "Find the one thing that's true." },
          ]}
        />
      </SetupSection>

      <SetupSection title="Who runs the show?">
        <ChoiceCards
          label="Host mode"
          value={hostMode}
          onChange={setHostMode}
          options={[
            {
              value: "self",
              label: "You host",
              desc: "Pick a player in the lobby. They play and pace turns from their phone.",
            },
            {
              value: "virtual",
              label: "Virtual Host",
              desc: "The host reads the statements, runs the vote and reveals the scores.",
            },
          ]}
        />
        {hostMode === "virtual" && <HostStyleRow value={hostStyle} onChange={setHostStyle} />}
      </SetupSection>

      <SetupSection title="Game rules">
        <SettingRow
          label="Rounds"
          hint={`Everyone writes once and takes one turn per round. With ${examplePlayers} players, that’s ${examplePlayers * rounds} turns in about ${minutes} min${tutorial ? " plus the tutorial" : ""}.`}
        >
          <OptionChips
            label="Rounds"
            value={rounds}
            onChange={setRounds}
            options={TTAL_ROUND_OPTIONS.map((r) => ({ value: r, label: String(r) }))}
          />
        </SettingRow>
        <SettingRow
          label="Writing time"
          hint={`${collectingSeconds === 30 ? "Speed round! " : ""}Late writers miss their turn but can still vote.`}
        >
          <OptionChips
            label="Writing time"
            value={collectingSeconds}
            onChange={setCollectingSeconds}
            options={TTAL_COLLECT_SECOND_OPTIONS.map((s) => ({ value: s, label: `${s}s` }))}
          />
        </SettingRow>
        {hostMode === "virtual" && (
          <SettingRow label="Voting time" hint="Per player in the hot seat, including the read-aloud.">
            <OptionChips
              label="Voting time"
              value={autoSkipSeconds}
              onChange={setAutoSkipSeconds}
              options={AUTO_SKIP_OPTIONS.map((s) => ({ value: s, label: `${s}s` }))}
            />
          </SettingRow>
        )}
        <TutorialRow gameType="ttal" value={tutorial} onChange={setTutorial} />
        <PlayerCapRow gameType="ttal" planTier={planTier} value={maxPlayers} onChange={setMaxPlayers} />
      </SetupSection>
    </SetupShell>
  );
}
