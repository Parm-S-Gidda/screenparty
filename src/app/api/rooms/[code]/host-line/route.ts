import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { GameError } from "@/lib/game/engine";
import { errorResponse } from "@/lib/game/roomService";
import { serveHostLine, type HostLineBody } from "@/lib/ai/hostLineService";

// POST /api/rooms/[code]/host-line: a host line (+ voice) for one moment of
// the phase on screen, or { delivered: key } once its caption was shown.
// Only the room owner's main screen calls this. Context is built server-side
// from official state, see src/lib/ai/hostLineService.ts.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new GameError(401, "Sign in first");
    const body = (await request.json().catch(() => ({}))) as HostLineBody;
    return Response.json(await serveHostLine(createAdminClient(), user.id, code, body));
  } catch (err) {
    return errorResponse(err);
  }
}
