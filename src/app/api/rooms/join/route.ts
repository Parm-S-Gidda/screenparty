import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { GameError } from "@/lib/game/engine";
import { errorResponse, getRoomByCode, getSessionForRoom } from "@/lib/game/roomService";
import { validateUsername } from "@/lib/moderation";
import { AVATARS } from "@/lib/constants";
import { rateLimit } from "@/lib/rateLimit";

// POST /api/rooms/join, anonymous player joins by room code
export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for") ?? "local";
    if (!await rateLimit(`join:${ip}`, 100, 60_000))
      throw new GameError(429, "Too many join attempts, slow down");

    const body = await request.json();
    const admin = createAdminClient();
    const room = await getRoomByCode(admin, String(body.code ?? ""));
    if (room.status === "ended") throw new GameError(410, "This game has ended");

    const session = await getSessionForRoom(admin, room.id);
    if (session.current_state !== "LOBBY")
      throw new GameError(409, "This game has already started");

    const nameCheck = validateUsername(String(body.username ?? ""));
    if (!nameCheck.ok) throw new GameError(400, nameCheck.error);

    const avatarId = String(body.avatarId ?? "");
    if (!AVATARS.some((a) => a.id === avatarId))
      throw new GameError(400, "Pick an avatar");

    const { data, error } = await admin.rpc("join_lobby", {
      sid: session.id, nickname: nameCheck.username, avatar: avatarId,
    });
    if (error || !data) throw new GameError(500, "Join failed");
    if (data.error) throw new GameError(data.error === "This room is full" ? 403 : 409, data.error);

    return Response.json({
      playerId: data.playerId,
      token: data.token,
      roomCode: room.room_code,
      roomId: room.id,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
