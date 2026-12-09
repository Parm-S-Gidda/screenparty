"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconStar, IconX } from "@/components/pixel/icons";
import { PixelSprite } from "@/components/pixel/PixelSprite";

type Pack = {
  id: string;
  title: string;
  description: string | null;
  created_at: string;
  questionCount: number;
};

type Props = {
  packs: Pack[];
  canCreate: boolean;
  canAiGenerate: boolean;
};

export function PacksClient({ packs: initial, canCreate, canAiGenerate }: Props) {
  const router = useRouter();
  const [packs, setPacks] = useState(initial);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genTopic, setGenTopic] = useState("");
  const [genCount, setGenCount] = useState(10);
  const [genDiff, setGenDiff] = useState("mixed");
  const [showGen, setShowGen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function createPack() {
    if (!newTitle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/packs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: newTitle.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCreating(false);
      setNewTitle("");
      router.push(`/dashboard/packs/${data.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function deletePack(id: string) {
    if (!confirm("Delete this pack and all its questions?")) return;
    const res = await fetch(`/api/packs/${id}`, { method: "DELETE" });
    if (res.ok) setPacks((p) => p.filter((x) => x.id !== id));
  }

  async function generatePack() {
    if (!genTopic.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/packs/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic: genTopic.trim(), count: genCount, difficulty: genDiff }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setShowGen(false);
      setGenTopic("");
      router.push(`/dashboard/packs/${data.packId}`);
    } catch (e) {
      setError((e as Error).message);
      setGenerating(false);
    }
  }

  return (
    <div>
      {error && (
        <div role="alert" className="px-frame dash-error font-hand mb-6 p-3 text-lg">
          {error}
        </div>
      )}

      {/* AI Generate modal */}
      {showGen && (
        <div className="panel mb-8">
          <div className="dash-panel-head p-4">
            <p className="font-display text-xl" style={{ color: "var(--p-ink-4)" }}>AI generate a pack</p>
            <p className="font-hand mt-1 text-lg" style={{ color: "var(--p-ink-2)" }}>Enter a topic and we&apos;ll write the questions.</p>
          </div>
          <div className="flex flex-col gap-4 p-4">
            <input
              aria-label="Topic"
              className="px-input w-full px-3 py-2 text-lg"
              placeholder="Topic (e.g. 90s movies, world capitals, science…)"
              value={genTopic}
              onChange={(e) => setGenTopic(e.target.value)}
              maxLength={100}
            />
            <div className="flex flex-col gap-4 sm:flex-row">
              <select
                aria-label="Number of questions"
                className="px-input flex-1 px-3 py-2 text-lg"
                value={genCount}
                onChange={(e) => setGenCount(Number(e.target.value))}
              >
                {[5, 10, 15, 25].map((n) => (
                  <option key={n} value={n}>{n} questions</option>
                ))}
              </select>
              <select
                aria-label="Difficulty"
                className="px-input flex-1 px-3 py-2 text-lg"
                value={genDiff}
                onChange={(e) => setGenDiff(e.target.value)}
              >
                <option value="mixed">Mixed difficulty</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-4">
              <button
                onClick={generatePack}
                disabled={generating || !genTopic.trim()}
                className="px-btn site-btn flex-1"
              >
                {generating ? "Generating…" : "Generate"}
              </button>
              <button
                onClick={() => setShowGen(false)}
                className="px-btn site-btn site-btn--cream"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create new pack inline form */}
      {creating && (
        <div className="panel mb-8">
          <div className="flex flex-wrap gap-4 p-4">
            <input
              autoFocus
              aria-label="Pack title"
              className="px-input min-w-0 flex-1 basis-48 px-3 py-2 text-lg"
              placeholder="Pack title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && createPack()}
              maxLength={60}
            />
            <div className="flex gap-4">
              <button
                onClick={createPack}
                disabled={busy || !newTitle.trim()}
                className="px-btn site-btn"
              >
                {busy ? "Creating…" : "Create"}
              </button>
              <button
                aria-label="Cancel"
                onClick={() => { setCreating(false); setNewTitle(""); }}
                className="px-btn site-btn site-btn--cream dash-icon-btn"
              >
                <IconX size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action row */}
      {!creating && !showGen && (
        <div className="mb-8 flex flex-wrap gap-4">
          {canCreate && (
            <button
              onClick={() => setCreating(true)}
              className="px-btn site-btn max-sm:flex-1"
            >
              + Write questions
            </button>
          )}
          {canAiGenerate && (
            <button
              onClick={() => setShowGen(true)}
              className="px-btn site-btn site-btn--ink max-sm:flex-1"
            >
              <IconStar size={16} /> AI generate
            </button>
          )}
          {!canCreate && !canAiGenerate && (
            <p className="font-hand text-lg" style={{ color: "var(--p-cream-3)" }}>Upgrade your plan to create more packs.</p>
          )}
        </div>
      )}

      {/* Pack list */}
      {packs.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 px-6 py-12 text-center">
          <PixelSprite avatarId="nerd" size={64} paused className="px-fixed-size" />
          <p className="font-display text-2xl" style={{ color: "var(--p-ink-4)" }}>No custom packs yet</p>
          <p className="font-hand text-lg" style={{ color: "var(--p-ink-2)" }}>Write your own questions or let AI generate a pack.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-5">
          {packs.map((p) => (
            <li key={p.id} className="panel flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-display truncate text-xl" style={{ color: "var(--p-ink-4)" }}>{p.title}</p>
                <p className="font-hand text-lg" style={{ color: "var(--p-cream-5)" }}>{p.questionCount} question{p.questionCount !== 1 ? "s" : ""}</p>
              </div>
              <div className="flex shrink-0 gap-4">
                <a
                  href={`/dashboard/packs/${p.id}`}
                  className="px-btn site-btn site-btn--sm"
                >
                  Edit
                </a>
                <button
                  onClick={() => deletePack(p.id)}
                  className="px-btn site-btn site-btn--cream site-btn--sm dash-danger"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
