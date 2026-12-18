import { ATTEMPT_POINTS } from "../constants";

// A leader can lose the first try and a challenger can steal in the same round.
export function triviaLeadLocked(gap: number, remaining: number, retries: boolean) {
  return gap > remaining * (ATTEMPT_POINTS[0] + (retries ? ATTEMPT_POINTS[1] : 0));
}

// Match the podium and phone rankings. Equal scores share a place.
export function rankChange(score: number, delta: number, others: { score: number }[]) {
  const rank = (value: number) => 1 + others.filter(p => p.score > value).length;
  return { curRank: rank(score), prevRank: rank(score - delta) };
}
