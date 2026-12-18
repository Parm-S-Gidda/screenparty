import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { GameError } from "@/lib/game/engine";
import { errorResponse, getRoomByCode, getSessionForRoom, resolveActor } from "@/lib/game/roomService";
import { hostStyleFrom } from "@/lib/ai/hostRules";

// POST /api/rooms/[code]/host-prefs, Virtual Host controls that apply mid-game.
//   player (x-player-token): { teaseOptOut: boolean }, private to that player
//   room owner (cookie):     { hostStyle: "friendly" | "teasing" | "off" }
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const body = (await request.json().catch(() => ({}))) as { teaseOptOut?: unknown; hostStyle?: unknown };
    const admin = createAdminClient();
    const room = await getRoomByCode(admin, code);
    const token = request.headers.get("x-player-token");

    if (token) {
      const actor = await resolveActor(admin, room, { playerToken: token });
      if (actor.kind !== "player" || typeof body.teaseOptOut !== "boolean") throw new GameError(400, "Nothing to change");
      const { error } = await admin
        .from("room_players")
        .update({ tease_opt_out: body.teaseOptOut })
        .eq("id", actor.playerId)
        .eq("room_id", room.id);
      if (error) throw new GameError(500, error.message);
      return Response.json({ ok: true });
    }

    const { data: { user } } = await (await createClient()).auth.getUser();
    if (!user || user.id !== room.host_user_id) throw new GameError(403, "Owner only");
    if (typeof body.hostStyle !== "string") throw new GameError(400, "Nothing to change");
    const session = await getSessionForRoom(admin, room.id);
    // a style change must not rotate the phase or trip the room signal triggers
    const { error } = await admin
      .from("game_sessions")
      .update({ host_style: hostStyleFrom(body.hostStyle) })
      .eq("id", session.id);
    if (error) throw new GameError(500, error.message);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
