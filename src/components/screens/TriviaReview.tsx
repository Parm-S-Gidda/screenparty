"use client";

import { useRef, useState } from "react";
import type { RoomStateResponse } from "@/lib/game/types";
import { RoughButton } from "@/components/cartoon/RoughButton";

type Question = {
  question_index: number;
  question_text: string;
  correct_answer: string;
  answers: {
    player_id: string;
    submitted_answer: string | null;
    is_correct: boolean;
    judged_by: string;
    created_at: string;
  }[];
};

const methods: Record<string, string> = {
  manual_host: "Phone host",
  local_exact: "Exact check",
  local_accepted_answer: "Accepted variant",
  local_fuzzy: "Spelling check",
  llm: "AI judge",
};

export function TriviaReview({ state }: { state: RoomStateResponse }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [questions, setQuestions] = useState<Question[]>();
  const [failed, setFailed] = useState(false);
  const players = state.session?.payload.finalStandings;

  async function open() {
    dialog.current?.showModal();
    if (questions) return;
    setFailed(false);
    try {
      const res = await fetch(`/api/rooms/${state.room.code}/state?review=1`, {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error();
      setQuestions(await res.json());
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <RoughButton onClick={open} className="px-3 py-2 text-base">
        Review answers
      </RoughButton>
      <dialog
        ref={dialog}
        aria-labelledby="review-title"
        className="px-frame px-light m-auto max-h-[80vh] w-[92vw] max-w-3xl overflow-y-auto bg-[var(--cream)] px-6 text-[var(--ink)] backdrop:bg-black/80"
      >
        <div className="sticky top-0 flex items-center justify-between gap-2 bg-[var(--cream)] py-4">
          <h2 id="review-title" className="font-display text-2xl">
            Answer review
          </h2>
          <RoughButton onClick={() => dialog.current?.close()} className="px-4 py-2">
            Close
          </RoughButton>
        </div>
        {failed ? (
          <p role="alert">Couldn’t load answers. Close and try again.</p>
        ) : (
          !questions && <p role="status">Loading answers…</p>
        )}
        {questions?.map((q) => (
          <section
            key={q.question_index}
            className="border-t-4 border-[var(--ink)] py-4 text-left [overflow-wrap:anywhere]"
          >
            <h3 className="font-display text-xl">
              {q.question_index + 1}. {q.question_text}
            </h3>
            <p className="font-score my-3 text-lg">Answer · {q.correct_answer}</p>
            {!q.answers.length && <p className="font-hand">No answer judged</p>}
            {q.answers
              .slice()
              .sort((a, b) => a.created_at.localeCompare(b.created_at))
              .map((a) => (
                <p key={a.player_id} className="font-hand my-1 text-lg">
                  {players?.find((p) => p.playerId === a.player_id)?.username ?? "Former player"}
                  {a.submitted_answer && ` · “${a.submitted_answer}”`}
                  <strong> · {a.is_correct ? "Correct" : "Miss"}</strong> · {methods[a.judged_by]}
                </p>
              ))}
          </section>
        ))}
      </dialog>
    </>
  );
}
