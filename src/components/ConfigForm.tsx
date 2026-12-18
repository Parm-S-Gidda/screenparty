"use client";

import { useEffect, useState } from "react";
import type { HostStyle } from "@/lib/ai/hostRules";
import type { OwnedPackOption } from "@/lib/store";
import { AUTO_SKIP_OPTIONS, LIMITS, QUESTION_COUNT_OPTIONS, type PlanTier } from "@/lib/constants";
import { GENERATED_ART, GenerateRow, GenProgress, PackCarousel, type PackItem, ChoiceCards, HOST_MODES, HostStyleRow, OptionChips, SettingRow, SetupSection, SetupShell, PlayerCapRow, Toggle, TutorialRow, createRoom } from "@/components/setup/SetupParts";

type Pack = {
  id: string;
  title: string;
  topic: string;
  description: string;
  isPremium: boolean;
  questionCount: number;
};

type CustomPack = { id: string; title: string; description: string | null; questionCount: number };


// box art for the base trivia packs, keyed by their topic
const BASE_ART: Record<string, { art: string; color: string; accent: string }> = {
  General: { art: "bulb", color: "#f0b429", accent: "#fff2a8" },
  Entertainment: { art: "film", color: "#ee7c8e", accent: "#fde2e7" },
  Science: { art: "rocket", color: "#60a5fa", accent: "#dbeafe" },
  Sports: { art: "ball", color: "#34d399", accent: "#d1fae5" },
};
const FALLBACK_ART = [
  { art: "crown", color: "#fb923c", accent: "#ffedd5" },
  { art: "music", color: "#2fa8a0", accent: "#ccfbf1" },
];
const baseArt = (topic: string, i: number) => BASE_ART[topic] ?? FALLBACK_ART[i % FALLBACK_ART.length];

export function ConfigForm({
  packs,
  planTier,
  canAiGenerate,
  ownedPacks,
}: {
  packs: Pack[];
  planTier: PlanTier;
  canAiGenerate?: boolean;
  ownedPacks: OwnedPackOption[];
}) {
  const [packId, setPackId] = useState(packs.find(p => p.questionCount && (!p.isPremium || planTier !== "free"))?.id ?? "");
  const [packSource, setPackSource] = useState<"builtin" | "custom" | "store">("builtin");
  const [customPacks, setCustomPacks] = useState<CustomPack[] | null>(null);
  const [loadingCustom, setLoadingCustom] = useState(true);
  const [genTopic, setGenTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [desiredCount, setQuestionCount] = useState(10);
  const [hostMode, setHostMode] = useState<"self" | "virtual">("self");
  const [hostStyle, setHostStyle] = useState<HostStyle>("friendly");
  const [tutorial, setTutorial] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState<number>(LIMITS[planTier].maxPlayers);
  const [autoSkip, setAutoSkip] = useState(false);
  const [autoSkipSeconds, setAutoSkipSeconds] = useState(30);
  const [retriesEnabled, setRetriesEnabled] = useState(true);
  const [maxRetries, setMaxRetries] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const available = packs.find(p => p.id === packId)?.questionCount
    ?? customPacks?.find(p => p.id === packId)?.questionCount
    ?? ownedPacks.find(p => p.id === packId)?.count ?? 0;
  const questionCount = Math.min(desiredCount, available);
  const minutes = Math.ceil(questionCount * (hostMode === "virtual" ? 0.75 : 0.6));

  // the host's own packs sit next to the base packs in My packs
  async function loadCustomPacks() {
    const res = await fetch("/api/packs");
    if (res.ok) setCustomPacks(await res.json());
    setLoadingCustom(false);
  }
  useEffect(() => {
    fetch("/api/packs")
      .then((res) => (res.ok ? res.json() : []))
      .then(setCustomPacks)
      .finally(() => setLoadingCustom(false));
  }, []);

  async function generateAndSelect() {
    if (!genTopic.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/packs/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // writes as many questions as Game rules asks for
        body: JSON.stringify({ topic: genTopic.trim(), count: desiredCount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      // Select the new pack immediately and play all of it
      setPackId(data.packId);
      setPackSource("custom");
      void loadCustomPacks();
      setGenTopic("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function launch() {
    setBusy(true);
    setError(null);
    try {
      const code = await createRoom({
          maxPlayers: hostMode === "self" ? Math.max(2, maxPlayers) : maxPlayers,
          tutorial,
          packId,
          packSource,
          questionCount,
          hostMode,
          hostStyle,
          autoSkip,
          autoSkipSeconds,
          retriesEnabled,
          maxRetries,
        });
      return code;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const max = LIMITS[planTier].maxQuestions;

  // generated packs sit in their own slot under Generate (the server keeps only the latest)
  const isGenerated = (p: { description?: string | null }) => p.description?.startsWith("AI-generated:");
  const written = (customPacks ?? []).filter((p) => !isGenerated(p));
  const generatedPack = (customPacks ?? []).find(isGenerated);

  // every playable pack in one carousel: base packs, the host's own, store packs
  const packItems: PackItem[] = [
    ...packs.map((p, i) => ({ id: p.id, title: p.title, ...baseArt(p.topic, i), locked: p.isPremium && planTier === "free" })),
    ...written.map((p) => ({ id: p.id, title: p.title, art: "star", color: "#c084fc", accent: "#f5d0fe" })),
    ...ownedPacks.map((p) => ({ id: p.id, title: p.title, art: p.art, color: p.color, accent: p.accent })),
  ];
  const sourceOf = new Map<string, "builtin" | "custom" | "store">([
    ...packs.map((p) => [p.id, "builtin"] as const),
    ...(customPacks ?? []).map((p) => [p.id, "custom"] as const),
    ...ownedPacks.map((p) => [p.id, "store"] as const),
  ]);
  return (
    <SetupShell
      gameType="buzz_trivia"
      title="Fact Frenzy"
      desc="Buzz-in trivia: the fastest thumb gets to answer. Pick a question pack, set the rules, and start."
      error={error}
      busy={busy}
      disabled={!packId || !questionCount || generating}
      onLaunch={launch}
    >
      <SetupSection title="Question pack">
        <PackCarousel
          items={packItems}
          value={packId}
          onChange={(id) => {
            setPackId(id);
            setPackSource(sourceOf.get(id) ?? "builtin");
          }}
        />
        {packId && !loadingCustom && <p className="setup-hint font-hand mt-2 text-base">
          {available ? `${available} question${available === 1 ? "" : "s"} available` : "This pack is empty. Add questions or pick another pack."}
        </p>}
        {loadingCustom && <p className="setup-hint font-hand mt-2 text-base">Loading your packs…</p>}
      </SetupSection>

      <GenerateRow
        locked={!canAiGenerate}
        topic={genTopic}
        onTopic={setGenTopic}
        placeholder="A topic, like 90s movies"
        onGenerate={generateAndSelect}
        busy={generating}
        progress={generating && <GenProgress label={`Writing ${desiredCount} questions…`} />}
        generated={generatedPack && { ...GENERATED_ART, id: generatedPack.id, title: generatedPack.description!.slice("AI-generated:".length).trim() }}
        selected={generatedPack?.id === packId}
        onSelect={() => {
          if (!generatedPack) return;
          setPackId(generatedPack.id);
          setPackSource("custom");
        }}
      />


      <SetupSection title="Who runs the show?">
        <ChoiceCards label="Host mode" value={hostMode} onChange={setHostMode} options={[{ ...HOST_MODES[0], desc: "Pick one phone to show answers and judge. Everyone else plays." }, HOST_MODES[1]]} />
        {hostMode === "virtual" && <HostStyleRow value={hostStyle} onChange={setHostStyle} />}
      </SetupSection>

      <SetupSection title="Game rules">
        <SettingRow label="Questions" hint={questionCount ? `About ${minutes} min, plus the tutorial if enabled.` : "Choose a pack with questions."}>
          <OptionChips
            label="Questions"
            value={questionCount}
            onChange={setQuestionCount}
            options={Array.from(new Set<number>([...QUESTION_COUNT_OPTIONS, ...(available && available < max ? [available] : [])])).sort((a,b) => a-b).map(n => ({
              value: n, label: String(n), disabled: n > max || n > available,
              title: n > max ? "Paid plans" : n > available ? "Not enough questions in this pack" : undefined,
            }))}
          />
        </SettingRow>
        <SettingRow label="Auto skip" hint={hostMode === "virtual" ? "Buzz before time runs out. Typing gets 15 extra seconds." : "Move on if nobody buzzes in time."}>
          <div className="setup-control-row">
            {(autoSkip || hostMode === "virtual") && (
              <OptionChips label="Auto skip after" value={autoSkipSeconds} onChange={setAutoSkipSeconds} options={AUTO_SKIP_OPTIONS.map((s) => ({ value: s, label: `${s}s` }))} />
            )}
            <Toggle label="Auto skip" checked={hostMode === "virtual" ? true : autoSkip} disabled={hostMode === "virtual"} onChange={setAutoSkip} />
          </div>
        </SettingRow>
        <SettingRow label="Buzz retries" hint={retriesEnabled ? `${maxRetries} total tries. A miss passes to the next buzzer.` : "One try per question. No steals."}>
          <div className="setup-control-row">
            {retriesEnabled && (
              <OptionChips label="Tries" value={maxRetries} onChange={setMaxRetries} options={[2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} />
            )}
            <Toggle label="Buzz retries" checked={retriesEnabled} onChange={setRetriesEnabled} />
          </div>
        </SettingRow>
        <TutorialRow gameType="buzz_trivia" value={tutorial} onChange={setTutorial} />
        <PlayerCapRow gameType="buzz_trivia" planTier={planTier} minimum={hostMode === "self" ? 2 : 1} value={hostMode === "self" ? Math.max(2, maxPlayers) : maxPlayers} onChange={setMaxPlayers} />
      </SetupSection>
    </SetupShell>
  );
}
