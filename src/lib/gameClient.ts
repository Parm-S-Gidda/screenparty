import type { GameAction, RoomStateResponse } from "@/lib/game/types";

async function parseError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    return body.error ?? `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

export async function fetchRoomState(
  code: string,
  playerToken?: string
): Promise<RoomStateResponse> {
  const res = await fetch(`/api/rooms/${code}/state`, {
    headers: playerToken ? { "x-player-token": playerToken } : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const err = new Error(await parseError(res)) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function sendAction(
  code: string,
  action: GameAction,
  playerToken?: string,
  phaseId?: string
): Promise<void> {
  const res = await fetch(`/api/rooms/${code}/action`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(playerToken ? { "x-player-token": playerToken } : {}),
    },
    body: JSON.stringify({ action, phaseId }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export type HostLine = { text: string | null; audioUrl: string | null; key: string; skipped?: boolean };

export async function fetchHostLine(
  code: string,
  moment: string,
  params: { phaseId: string; statementId?: string; beat?: number; voice?: boolean },
  signal?: AbortSignal
): Promise<HostLine> {
  const res = await fetch(`/api/rooms/${code}/host-line`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ moment, ...params }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(18000)]) : AbortSignal.timeout(18000),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

/** Tell the server a line's caption was actually shown (memory counts delivered lines). */
export function ackHostLine(code: string, key: string): void {
  void fetch(`/api/rooms/${code}/host-line`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ delivered: key }),
    keepalive: true,
  }).catch(() => {});
}

export async function setHostPrefs(
  code: string,
  prefs: { hostStyle: string } | { teaseOptOut: boolean },
  playerToken?: string
): Promise<void> {
  const res = await fetch(`/api/rooms/${code}/host-prefs`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(playerToken ? { "x-player-token": playerToken } : {}) },
    body: JSON.stringify(prefs),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function fetchPreview(code: string, playerToken?: string) {
  const res = await fetch(`/api/rooms/${code}/preview`, {
    headers: playerToken ? { "x-player-token": playerToken } : undefined,
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json() as Promise<{
    index: number;
    total: number;
    text: string;
    answer: string;
    difficulty: string;
  }>;
}
