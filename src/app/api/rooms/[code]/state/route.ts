import { nextTtalStep } from "@/lib/game/ttalProgress";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorResponse, getRoomByCode, getSessionForRoom, resolveActor } from "@/lib/game/roomService";
import type { GameType, RoomStateResponse } from "@/lib/game/types";

const ALL_GAME_TYPES: GameType[] = ["buzz_trivia", "ttal", "wyr", "mlt", "hol", "gtp", "tank", "charades", "num"];

// GET /api/rooms/[code]/state, owner and player game state.
// Clients call this on load and re-call whenever a realtime event fires,
// so everything they render always comes from official server state.
// Answers appear only at reveal and in the owner’s post-game review.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const ip = request.headers.get("x-forwarded-for") ?? "local";
    if (request.nextUrl.searchParams.has("check") && !await rateLimit(`check:${ip}`, 120, 60_000))
      return Response.json({ error: "Too many room checks" }, { status: 429 });
    const admin = createAdminClient();
    const room = await getRoomByCode(admin, code);
    const session = await getSessionForRoom(admin, room.id);

    if (request.nextUrl.searchParams.has("check")) {
      return Response.json({ room: { status: room.status }, session: { state: session.current_state } });
    }
    const token = request.headers.get("x-player-token");
    const actor = token ? await resolveActor(admin, room, { playerToken: token }) : null;
    if (!token) {
      const { data: { user } } = await (await createClient()).auth.getUser();
      if (user?.id !== room.host_user_id)
        return Response.json({ error: "Join the room or sign in as its host" }, { status: 403 });
    }

    if (request.nextUrl.searchParams.has("review")) {
      if (token || session.game_type !== "buzz_trivia" || session.current_state !== "GAME_OVER" ||
          !session.public_payload.finalStandings)
        return Response.json({ error: "Only the owner can review a completed game" }, { status: 403 });
      const { data, error } = await admin.from("game_questions")
        .select("question_index, question_text, correct_answer, answers(player_id, submitted_answer, is_correct, judged_by, created_at)")
        .eq("session_id", session.id)
        .order("question_index");
      if (error) return Response.json({ error: "Could not load answers" }, { status: 500 });
      return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
    }

    const { data: players } = await admin
      .from("room_players")
      .select("id, username, avatar_id, is_host, is_kicked, team, tease_opt_out")
      .eq("room_id", room.id)
      .order("joined_at", { ascending: true });

    const { data: scores } = await admin
      .from("scores")
      .select("player_id, score")
      .eq("session_id", session.id);

    // buzzes for the current question only (trivia)
    let buzzes: { playerId: string; buzzOrder: number; usedAttempt: boolean }[] = [];
    if (session.game_type === "buzz_trivia") {
      const { data: question } = await admin
        .from("game_questions")
        .select("id")
        .eq("session_id", session.id)
        .eq("question_index", session.current_question_index)
        .maybeSingle();
      if (question) {
        const { data } = await admin
          .from("buzzes")
          .select("player_id, buzz_order, used_attempt")
          .eq("question_id", question.id)
          .order("buzz_order", { ascending: true });
        buzzes = (data ?? []).map((b) => ({
          playerId: b.player_id,
          buzzOrder: b.buzz_order,
          usedAttempt: b.used_attempt,
        }));
      }
    }

    // New-game progress fields
    let mlt: RoomStateResponse["mlt"] = null;
    let hol: RoomStateResponse["hol"] = null;
    let gtp: RoomStateResponse["gtp"] = null;
    let tank: RoomStateResponse["tank"] = null;
    const charades: RoomStateResponse["charades"] = null;
    let num: RoomStateResponse["num"] = null;

    if (session.game_type === "mlt") {
      const { data: votes } = await admin
        .from("mlt_votes")
        .select("voter_id")
        .eq("session_id", session.id)
        .eq("prompt_index", session.current_question_index);
      mlt = { submittedVoterIds: (votes ?? []).map((v) => v.voter_id) };
    }
    if (session.game_type === "hol") {
      const { data: votes } = await admin
        .from("hol_votes")
        .select("player_id")
        .eq("session_id", session.id)
        .eq("question_index", session.current_question_index);
      hol = { submittedVoterIds: (votes ?? []).map((v) => v.player_id) };
    }
    if (session.game_type === "gtp") {
      const promptIndex = session.current_question_index;
      const { data: answers } = await admin
        .from("gtp_answers")
        .select("player_id")
        .eq("session_id", session.id)
        .eq("prompt_index", promptIndex);
      const submittedPlayerIds = (answers ?? []).map((a) => a.player_id);

      const answerOrder = session.settings?.gtpAnswerOrder?.[promptIndex] ?? [];
      const answerIndex = session.public_payload?.gtpRound?.answerIndex ?? -1;
      const authorId = answerIndex >= 0 ? answerOrder[answerIndex] : null;
      let guessesIn = 0;
      let guessersNeeded = 0;
      if (authorId && (session.current_state === "GTP_GUESSING" || session.current_state === "REVEAL")) {
        const activePls = (players ?? []).filter((p) => !p.is_kicked);
        guessersNeeded = activePls.filter((p) => p.id !== authorId).length;
        const { count } = await admin
          .from("gtp_guesses")
          .select("id", { count: "exact", head: true })
          .eq("session_id", session.id)
          .eq("prompt_index", promptIndex)
          .eq("answer_player_id", authorId);
        guessesIn = count ?? 0;
      }
      gtp = { submittedPlayerIds, guessesIn, guessersNeeded };
    }
    if (session.game_type === "tank") {
      const products = session.settings?.tankProducts ?? [];
      const pitcher = products[session.current_question_index];
      const activePls = (players ?? []).filter((p) => !p.is_kicked);
      const investorsNeeded = pitcher ? activePls.filter((p) => p.id !== pitcher.pitcherId).length : 0;
      const { count } = await admin
        .from("tank_investments")
        .select("id", { count: "exact", head: true })
        .eq("session_id", session.id)
        .eq("round_index", session.current_question_index);
      tank = { investmentsIn: count ?? 0, investorsNeeded };
    }
    if (session.game_type === "num") {
      const { data: examples } = await admin
        .from("num_examples")
        .select("player_id")
        .eq("session_id", session.id)
        .eq("round_index", session.current_question_index);
      num = { submittedExampleIds: (examples ?? []).map((e) => e.player_id) };
    }

    // WYR progress: who has answered this round, ids only, choices stay hidden
    let wyr: RoomStateResponse["wyr"] = null;
    let wyrSubmittedIds = new Set<string>();
    let wyrBallot: NonNullable<RoomStateResponse["me"]>["wyrBallot"];
    if (session.game_type === "wyr") {
      const { data: answered, error } = await admin
        .from("wyr_answers")
        .select("player_id, choice, prediction")
        .eq("session_id", session.id)
        .eq("question_index", session.current_question_index);
      if (error) throw new Error("Could not read the votes");
      const active = new Set(players?.filter(p => !p.is_kicked).map(p => p.id));
      wyrSubmittedIds = new Set((answered ?? []).map(a => a.player_id).filter(id => active.has(id)));
      if (actor?.kind === "player") {
        const mine = answered?.find(a => a.player_id === actor.playerId);
        if (mine) wyrBallot = { choice: mine.choice, prediction: mine.prediction };
      }
      wyr = { submittedPlayerIds: [...wyrSubmittedIds] };
    }

    // TTAL progress: who has submitted, how many votes are in, counts and
    // ids only, never statement content or vote targets before reveal
    let ttal: RoomStateResponse["ttal"] = null;
    let ttalSubmittedIds = new Set<string>();
    let ttalMyVote: string | null = null;
    // one round = one full pass through subjectOrder; statements/votes are
    // per-round, so progress queries must be scoped to the current round
    const ttalOrderLen = (session.settings?.subjectOrder ?? []).length;
    const ttalRoundNumber =
      ttalOrderLen > 0 ? Math.floor(session.current_question_index / ttalOrderLen) : 0;
    if (session.game_type === "ttal") {
      const { data: submitted } = await admin
        .from("ttal_statements")
        .select("player_id")
        .eq("session_id", session.id)
        .eq("round_number", ttalRoundNumber);
      const active = new Set((players ?? []).filter(p => !p.is_kicked).map(p => p.id));
      ttalSubmittedIds = new Set((submitted ?? []).map(s => s.player_id).filter(id => active.has(id)));
      const subjectId = session.public_payload?.ttalRound?.subjectId;
      const voters = new Set<string>();
      if (subjectId) {
        const { data: votes } = await admin
          .from("ttal_votes")
          .select("voter_player_id, statement_id")
          .eq("session_id", session.id)
          .eq("subject_player_id", subjectId)
          .eq("round_number", ttalRoundNumber);
        for (const vote of votes ?? []) {
          if (!active.has(vote.voter_player_id)) continue;
          voters.add(vote.voter_player_id);
          if (actor?.kind === "player" && vote.voter_player_id === actor.playerId) ttalMyVote = vote.statement_id;
        }
      }
      const eligible = [...active].filter(id => id !== subjectId);
      ttal = {
        submittedPlayerIds: [...ttalSubmittedIds],
        votesIn: voters.size,
        votersNeeded: subjectId ? eligible.length : 0,
        waitingIds: eligible.filter(id => !(subjectId ? voters : ttalSubmittedIds).has(id)),
        next: nextTtalStep(session.settings.subjectOrder ?? [], session.current_question_index,
          session.settings.rounds ?? 1, ttalSubmittedIds),
      };
    }

    // optional player identity (token via header so it never lands in logs/URLs)
    let me: RoomStateResponse["me"] = null;
    if (actor?.kind === "player") {
      const player = { id: actor.playerId, is_host: actor.isHost, is_kicked: false };
      // Charades: deliver the word only to the current actor
      let charadesWord: string | null = null;
      if (
        session.game_type === "charades" &&
        session.current_state === "CHARADES_ACTING" &&
        player.id === session.current_player_id
      ) {
        const words = session.settings?.charadesWords ?? [];
        const current = words[session.current_question_index];
        charadesWord = current?.word ?? null;
      }

      // Num: deliver the player's assigned number during NUM_SUBMITTING
      let myNumAssignment: number | null = null;
      if (session.game_type === "num" && session.current_state === "NUM_SUBMITTING") {
        const assignments = session.settings?.numNumberAssignments?.[session.current_question_index] ?? [];
        const assignment = assignments.find((a: { playerId: string; number: number }) => a.playerId === player.id);
        myNumAssignment = assignment?.number ?? null;
      }

      // MLT: who this player voted for
      let myMltVoteTarget: string | null = null;
      if (session.game_type === "mlt") {
        const { data: myVote } = await admin
          .from("mlt_votes")
          .select("target_player_id")
          .eq("session_id", session.id)
          .eq("prompt_index", session.current_question_index)
          .eq("voter_id", player.id)
          .maybeSingle();
        myMltVoteTarget = myVote?.target_player_id ?? null;
      }

      // HOL: which way this player voted
      let myHolVote: "higher" | "lower" | null = null;
      if (session.game_type === "hol") {
        const { data: myVote } = await admin
          .from("hol_votes")
          .select("vote")
          .eq("session_id", session.id)
          .eq("question_index", session.current_question_index)
          .eq("player_id", player.id)
          .maybeSingle();
        myHolVote = (myVote?.vote as "higher" | "lower") ?? null;
      }

      // GTP: who this player guessed for the current answer
      let isGtpAuthor = false;
      let myGtpGuess: string | null = null;
      if (session.game_type === "gtp" && session.current_state === "GTP_GUESSING") {
        const answerOrder = session.settings?.gtpAnswerOrder?.[session.current_question_index] ?? [];
        const answerIndex = session.public_payload?.gtpRound?.answerIndex ?? 0;
        const authorId = answerOrder[answerIndex];
        isGtpAuthor = authorId === player.id;
        if (authorId) {
          const { data: myGuess } = await admin
            .from("gtp_guesses")
            .select("guessed_player_id")
            .eq("session_id", session.id)
            .eq("prompt_index", session.current_question_index)
            .eq("answer_player_id", authorId)
            .eq("guesser_id", player.id)
            .maybeSingle();
          myGtpGuess = myGuess?.guessed_player_id ?? null;
        }
      }

      // Tank: how this player voted this round
      let myTankInvestment: boolean | null = null;
      if (session.game_type === "tank") {
        const { data: myInv } = await admin
          .from("tank_investments")
          .select("invested")
          .eq("session_id", session.id)
          .eq("round_index", session.current_question_index)
          .eq("investor_id", player.id)
          .maybeSingle();
        myTankInvestment = myInv?.invested ?? null;
      }

      me = {
        playerId: player.id,
        isHost: player.is_host,
        kicked: player.is_kicked,
        buzzOrder: buzzes.find((b) => b.playerId === player.id)?.buzzOrder ?? null,
        hasSubmitted:
          session.game_type === "ttal"
            ? ttalSubmittedIds.has(player.id)
            : session.game_type === "wyr"
              ? wyrSubmittedIds.has(player.id)
              : session.game_type === "gtp" && session.current_state === "GTP_ANSWERING"
                ? (gtp?.submittedPlayerIds ?? []).includes(player.id)
                : session.game_type === "num" && session.current_state === "NUM_SUBMITTING"
                  ? (num?.submittedExampleIds ?? []).includes(player.id)
                  : undefined,
        wyrBallot,
        myVoteStatementId: session.game_type === "ttal" ? ttalMyVote : undefined,
        myMltVoteTarget,
        myHolVote,
        isGtpAuthor,
        myGtpGuess,
        myTankInvestment,
        charadesWord,
        myNumAssignment,
        teaseOptOut: players?.find((p) => p.id === player.id)?.tease_opt_out ?? false,
      };
    }

    // During placement only the writer can associate an example with their
    // own avatar. Other clients use its position, including for live drafts.
    const payload = session.public_payload ?? {};
    const guessing = payload.numGuessing;
    if (guessing) {
      const ids = new Map<string, string>();
      guessing.examples.forEach((ex: { playerId: string }, i: number) => {
        ids.set(ex.playerId, ex.playerId === me?.playerId ? ex.playerId : `example-${i}`);
        ex.playerId = ids.get(ex.playerId)!;
      });
      if (guessing.shown) guessing.shown.playerId = ids.get(guessing.shown.playerId);
      for (const item of guessing.placed ?? []) item.playerId = ids.get(item.playerId);
      if (guessing.live) {
        const key = guessing.live.activeId;
        const alias = ids.get(key);
        guessing.live = alias ? { activeId: alias, guesses: { [alias]: guessing.live.guesses[key] } } : undefined;
      }
    }
    const response: RoomStateResponse = {
      room: {
        id: room.id,
        code: room.room_code,
        status: room.status,
        expiresAt: room.expires_at,
      },
      players: (players ?? [])
        .filter((p) => !p.is_kicked && !(session.game_type === "buzz_trivia" &&
          session.current_state !== "LOBBY" && p.is_host))
        .map((p) => ({
          id: p.id,
          username: p.username,
          avatarId: p.avatar_id,
          isHost: p.is_host,
          team: p.team ?? null,
        })),
      session: {
        id: session.id,
        phaseId: session.phase_id,
        gameType: (ALL_GAME_TYPES.includes(session.game_type as GameType) ? session.game_type : "buzz_trivia") as GameType,
        state: session.current_state,
        hostMode: session.host_mode,
        hostStyle: session.host_style ?? "friendly",
        questionIndex: session.current_question_index,
        questionCount: session.question_count,
        currentPlayerId: session.current_player_id,
        payload,
        settings: {
          autoSkip: session.settings?.autoSkip ?? false,
          autoSkipSeconds: session.settings?.autoSkipSeconds ?? 30,
          retriesEnabled: session.settings?.retriesEnabled ?? true,
          maxRetries: session.settings?.maxRetries ?? 3,
          questionCount: session.settings?.questionCount ?? 0,
          variation: session.settings?.variation,
          rounds: session.settings?.rounds,
          teamsEnabled: session.settings?.teamsEnabled ?? false,
          tankPitchSeconds: session.settings?.tankPitchSeconds,
          collectingSeconds: session.settings?.collectingSeconds,
          tutorial: session.settings?.tutorial ?? true,
        },
      },
      scores: (scores ?? []).map((s) => ({ playerId: s.player_id, score: s.score })),
      buzzes,
      ttal,
      wyr,
      mlt,
      hol,
      gtp,
      tank,
      charades,
      num,
      me,
    };

    return Response.json(response);
  } catch (err) {
    return errorResponse(err);
  }
}
