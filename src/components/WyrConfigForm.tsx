"use client";

import { useState } from "react";
import type { HostStyle } from "@/lib/ai/hostRules";
import type { OwnedPackOption } from "@/lib/store";
import { AUTO_SKIP_OPTIONS, LIMITS, QUESTION_COUNT_OPTIONS, type PlanTier } from "@/lib/constants";
import {
  ChoiceCards,
  HOST_MODES, HostStyleRow,
  OptionChips,
  PackSourceSection,
  SettingRow,
  SetupSection,
  SetupShell,
  PlayerCapRow,
  TutorialRow,
  createRoom,
  type PackSource,
} from "@/components/setup/SetupParts";

export function WyrConfigForm({
  planTier,
  ownedPacks,
}: {
  planTier: PlanTier;
  ownedPacks: OwnedPackOption[];
}) {
  const [requested, setQuestionCount] = useState(10);
  const [hostMode, setHostMode] = useState<"self" | "virtual">("self");
  const [hostStyle, setHostStyle] = useState<HostStyle>("friendly");
  const [tutorial, setTutorial] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState<number>(LIMITS[planTier].maxPlayers);
  const [autoSkipSeconds, setAutoSkipSeconds] = useState(30);
  const [aiTopic, setAiTopic] = useState("");
  const [storePackId, setStorePackId] = useState("");
  const [source, setSource] = useState<PackSource>("standard");
  const aiLocked = LIMITS[planTier].aiPackGenPerMonth === 0;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const max = LIMITS[planTier].maxQuestions;

  const available = source === "store" ? (ownedPacks.find((p) => p.id === storePackId)?.count ?? 0) : max;
  const questionCount = Math.min(requested, available);
  const lengths = Array.from(
    new Set<number>([...QUESTION_COUNT_OPTIONS, ...(available > 0 && available < max ? [available] : [])]),
  ).sort((a, b) => a - b);
  const minutes = Math.ceil((questionCount * (hostMode === "virtual" ? autoSkipSeconds + 12 : 35)) / 60);

  async function launch() {
    setBusy(true);
    setError(null);
    try {
      const code = await createRoom({
        maxPlayers,
        tutorial,
        gameType: "wyr",
        questionCount,
        hostMode,
        hostStyle,
        autoSkipSeconds,
        storePackId: (source === "store" && storePackId) || undefined,
        aiTopic: (source === "ai" && !aiLocked && aiTopic.trim()) || undefined,
      });
      return code;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <SetupShell
      gameType="wyr"
      title="Would You Rather"
      desc="Pick your side, then predict the majority. A correct prediction earns 100 points, even if you picked the other side. Ties score zero. Bring at least 3 players."
      error={error}
      disabled={!questionCount}
      busy={busy}
      busyLabel={source === "ai" && aiTopic.trim() && !aiLocked ? "AI is writing…" : undefined}
      onLaunch={launch}
    >
      <PackSourceSection
        source={source}
        onSource={setSource}
        ownedPacks={ownedPacks}
        storePackId={storePackId}
        onStorePack={setStorePackId}
        ai={{
          locked: aiLocked,
          topic: aiTopic,
          onTopic: setAiTopic,
          placeholder: "A theme, like superpowers",
        }}
      />

      <SetupSection title="Who runs the show?">
        <ChoiceCards
          label="Host mode"
          value={hostMode}
          onChange={setHostMode}
          options={[
            { ...HOST_MODES[0], desc: "Play on your phone. Reveal early or advance from the big screen." },
            HOST_MODES[1],
          ]}
        />
        {hostMode === "virtual" && <HostStyleRow value={hostStyle} onChange={setHostStyle} />}
      </SetupSection>

      <SetupSection title="Game rules">
        <SettingRow
          label="Rounds"
          hint={`${source === "store" ? available + " dilemmas in this pack. " : ""}About ${minutes} min${tutorial ? " plus the tutorial" : ""}.`}
        >
          <OptionChips
            label="Rounds"
            value={questionCount}
            onChange={setQuestionCount}
            options={lengths.map((n) => ({
              value: n,
              label: String(n),
              disabled: n > max || n > available,
              title: n > max ? "Paid plans" : n > available ? "Not enough dilemmas in this pack" : undefined,
            }))}
          />
        </SettingRow>
        {hostMode === "virtual" && (
          <SettingRow label="Answer time" hint="One timer covers both your pick and prediction.">
            <OptionChips
              label="Answer time"
              value={autoSkipSeconds}
              onChange={setAutoSkipSeconds}
              options={AUTO_SKIP_OPTIONS.map((s) => ({ value: s, label: `${s}s` }))}
            />
          </SettingRow>
        )}
        <TutorialRow gameType="wyr" value={tutorial} onChange={setTutorial} />
        <PlayerCapRow gameType="wyr" planTier={planTier} value={maxPlayers} onChange={setMaxPlayers} />
      </SetupSection>
    </SetupShell>
  );
}
