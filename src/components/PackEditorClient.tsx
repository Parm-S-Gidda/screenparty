"use client";

import { useState } from "react";
import { IconX } from "@/components/pixel/icons";
import { PixelSprite } from "@/components/pixel/PixelSprite";

type Question = {
  id: string;
  question_text: string;
  correct_answer: string;
  accepted_answers: string[];
  difficulty: string;
};

type Pack = { id: string; title: string; description: string };

type Props = {
  pack: Pack;
  initialQuestions: Question[];
  maxQuestions: number;
};

const BLANK_Q = (): Omit<Question, "id"> => ({
  question_text: "",
  correct_answer: "",
  accepted_answers: [],
  difficulty: "medium",
});

export function PackEditorClient({ pack: initial, initialQuestions, maxQuestions }: Props) {
  const [pack, setPack] = useState(initial);
  const [questions, setQuestions] = useState<Question[]>(initialQuestions);
  const [editing, setEditing] = useState<string | null>(null); // question id or "new"
  const [draft, setDraft] = useState<Omit<Question, "id">>(BLANK_Q());
  const [packTitle, setPackTitle] = useState(initial.title);
  const [savingTitle, setSavingTitle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveTitle() {
    if (packTitle.trim() === pack.title) return;
    setSavingTitle(true);
    const res = await fetch(`/api/packs/${pack.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: packTitle.trim(), description: pack.description }),
    });
    if (res.ok) {
      const data = await res.json();
      setPack(data);
    }
    setSavingTitle(false);
  }

  async function saveQuestion() {
    if (!draft.question_text.trim() || !draft.correct_answer.trim()) return;
    setBusy(true);
    setError(null);
    try {
      if (editing === "new") {
        const res = await fetch(`/api/packs/${pack.id}/questions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draft),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setQuestions((q) => [...q, data]);
      } else {
        const res = await fetch(`/api/packs/${pack.id}/questions/${editing}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draft),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setQuestions((q) => q.map((x) => (x.id === editing ? data : x)));
      }
      setEditing(null);
      setDraft(BLANK_Q());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteQuestion(id: string) {
    const res = await fetch(`/api/packs/${pack.id}/questions/${id}`, { method: "DELETE" });
    if (res.ok) setQuestions((q) => q.filter((x) => x.id !== id));
  }

  function startEdit(q: Question) {
    setEditing(q.id);
    setDraft({ ...q });
    setError(null);
  }

  function startNew() {
    setEditing("new");
    setDraft(BLANK_Q());
    setError(null);
  }

  const DIFF_LABEL: Record<string, string> = { easy: "Easy", medium: "Med", hard: "Hard" };

  return (
    <div>
      {/* Pack title */}
      <div className="panel mb-8 p-4">
        <label htmlFor="pack-title" className="font-score dash-label mb-3 block">Pack title</label>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <input
            id="pack-title"
            className="px-input min-w-0 flex-1 px-3 py-2 text-xl"
            value={packTitle}
            onChange={(e) => setPackTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && saveTitle()}
            maxLength={60}
          />
          {savingTitle && <span role="status" className="font-hand text-lg" style={{ color: "var(--p-cream-5)" }}>Saving…</span>}
        </div>
      </div>

      {/* Question editor form */}
      {editing && (
        <div className="panel mb-8">
          <div className="dash-panel-head p-4">
            <p className="font-display text-xl" style={{ color: "var(--p-ink-4)" }}>
              {editing === "new" ? "Add question" : "Edit question"}
            </p>
          </div>
          <div className="flex flex-col gap-4 p-4">
            {error && (
              <p role="alert" className="px-frame dash-error font-hand px-3 py-2 text-lg">
                {error}
              </p>
            )}
            <div>
              <label htmlFor="q-text" className="dash-field-label font-hand mb-2 block">Question</label>
              <textarea
                id="q-text"
                className="px-input w-full resize-none px-3 py-2 text-lg"
                rows={2}
                placeholder="What is…"
                value={draft.question_text}
                onChange={(e) => setDraft((d) => ({ ...d, question_text: e.target.value }))}
                maxLength={300}
              />
            </div>
            <div>
              <label htmlFor="q-answer" className="dash-field-label font-hand mb-2 block">Correct answer</label>
              <input
                id="q-answer"
                className="px-input w-full px-3 py-2 text-lg"
                placeholder="The exact answer"
                value={draft.correct_answer}
                onChange={(e) => setDraft((d) => ({ ...d, correct_answer: e.target.value }))}
                maxLength={120}
              />
            </div>
            <div>
              <label htmlFor="q-alts" className="dash-field-label font-hand mb-2 block">Also accept (one per line, optional)</label>
              <textarea
                id="q-alts"
                className="px-input w-full resize-none px-3 py-2 text-lg"
                rows={2}
                placeholder={"alternate spelling\nshorthand"}
                value={draft.accepted_answers.join("\n")}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    accepted_answers: e.target.value
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .slice(0, 10),
                  }))
                }
              />
            </div>
            <div role="group" aria-labelledby="q-diff">
              <p id="q-diff" className="dash-field-label font-hand mb-2">Difficulty</p>
              <div className="flex gap-3">
                {["easy", "medium", "hard"].map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={draft.difficulty === d}
                    onClick={() => setDraft((x) => ({ ...x, difficulty: d }))}
                    className={`px-btn site-btn site-btn--sm flex-1 capitalize ${draft.difficulty === d ? "site-btn--ink" : "site-btn--cream"}`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <button
                onClick={saveQuestion}
                disabled={busy || !draft.question_text.trim() || !draft.correct_answer.trim()}
                className="px-btn site-btn flex-1"
              >
                {busy ? "Saving…" : "Save question"}
              </button>
              <button
                onClick={() => { setEditing(null); setDraft(BLANK_Q()); setError(null); }}
                className="px-btn site-btn site-btn--cream"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add button */}
      {!editing && questions.length < maxQuestions && (
        <button
          onClick={startNew}
          className="px-btn site-btn mb-8 w-full"
        >
          + Add question
        </button>
      )}
      {!editing && questions.length >= maxQuestions && (
        <p className="font-hand mb-8 text-center text-lg" style={{ color: "var(--p-cream-3)" }}>Pack is full ({maxQuestions} questions max)</p>
      )}

      {/* Question list */}
      <div className="flex flex-col gap-5">
        {questions.length === 0 && !editing && (
          <div className="panel flex flex-col items-center gap-3 px-6 py-10 text-center">
            <PixelSprite avatarId="nerd" size={64} paused className="px-fixed-size" />
            <p className="font-hand text-lg" style={{ color: "var(--p-ink-2)" }}>No questions yet. Add one above.</p>
          </div>
        )}
        {questions.map((q, i) => (
          <div key={q.id} className="panel flex items-start gap-3 p-4">
            <span className="site-num font-score shrink-0">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="font-hand break-words text-lg leading-snug" style={{ color: "var(--p-ink-4)" }}>{q.question_text}</p>
              <p className="font-hand mt-1 break-words text-base" style={{ color: "var(--p-ink-2)" }}>
                <span style={{ color: "var(--p-ink-4)" }}>A:</span> {q.correct_answer}
                {q.accepted_answers.length > 0 && (
                  <span style={{ color: "var(--p-cream-5)" }}> +{q.accepted_answers.length} alt</span>
                )}
                <span className="ml-2" style={{ color: "var(--p-cream-5)" }}>{DIFF_LABEL[q.difficulty]}</span>
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
              <button
                onClick={() => startEdit(q)}
                className="px-btn site-btn site-btn--cream site-btn--sm"
              >
                Edit
              </button>
              <button
                aria-label={`Delete question ${i + 1}`}
                onClick={() => deleteQuestion(q.id)}
                className="px-btn site-btn site-btn--cream site-btn--sm dash-icon-btn dash-danger"
              >
                <IconX size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
