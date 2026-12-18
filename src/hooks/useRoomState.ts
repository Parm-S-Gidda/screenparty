"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchRoomState } from "@/lib/gameClient";
import type { RoomStateResponse } from "@/lib/game/types";

// Realtime events act as invalidation signals: on any change to this room's
// rows we refetch the consolidated state from the server, so clients always
// render official state (PRD §21: clients only display state).
export function useRoomState(code: string, playerToken?: string) {
  const [state, setState] = useState<RoomStateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false); // 404/410: room missing or expired
  const inflight = useRef(false);
  const queued = useRef(false);
  // unique per hook instance so multiple panels in the same tab don't share
  // the same Supabase channel and trigger "cannot add callbacks after subscribe"
  const instanceId = useId();

  const refresh = useCallback(async function refresh() {
    if (inflight.current) {
      queued.current = true;
      return;
    }
    inflight.current = true;
    try {
      const next = await fetchRoomState(code, playerToken);
      setState(next);
      setError(null);
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 404 || status === 410 || status === 403 || status === 401) {
        setState(null);
        setGone(true);
      }
      setError((err as Error).message);
    } finally {
      inflight.current = false;
      if (queued.current) {
        queued.current = false;
        void refresh();
      }
    }
  }, [code, playerToken]);

  const roomId = state?.room.id;
  useEffect(() => {
    const initial = setTimeout(refresh, 0);
    // polling fallback for missed realtime messages (and before IDs are known)
    const poll = setInterval(() => void refresh(), 5000);
    return () => { clearTimeout(initial); clearInterval(poll); };
  }, [refresh]);

  useEffect(() => {
    if (!roomId) return;
    const supabase = createClient();
    const onChange = () => void refresh();
    const channel = supabase
      .channel(`room:${roomId}:${instanceId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "room_signals", filter: `room_id=eq.${roomId}` },
        onChange
      )
      .subscribe((status) => { if (status === "SUBSCRIBED") onChange(); });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomId, instanceId, refresh]);

  return { state, error, gone, refresh };
}
