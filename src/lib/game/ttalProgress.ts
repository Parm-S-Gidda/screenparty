// Question indices count seats, including people who left or missed writing.
export function nextTtalStep(order: string[], index: number, rounds: number, writers: Set<string>) {
  if (order.slice((index % order.length) + 1).some((id) => writers.has(id))) return "player";
  return index < (rounds - 1) * order.length ? "round" : "final";
}

export const TTAL_BEAT_MS = 650;
export const TTAL_REVEAL_MS = 7 * TTAL_BEAT_MS;
