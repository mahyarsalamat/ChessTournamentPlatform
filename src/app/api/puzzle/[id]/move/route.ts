import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { apiError, jsonNoStore, readJson, rejectCrossOrigin } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { puzzleMoveInputSchema } from "@/modules/puzzles/schemas";
import { submitPuzzleMove } from "@/modules/puzzles/service";
import {
  PUZZLE_VISITOR_COOKIE,
  puzzleVisitorCookieOptions,
  requestHostname,
  resolveRequestVisitorId,
} from "@/modules/puzzles/visitor";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: RouteContext<"/api/puzzle/[id]/move">) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  const { id } = await params;
  const parsed = puzzleMoveInputSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  }

  const user = await getCurrentUser();
  const visitor = resolveRequestVisitorId(request);
  const result = await submitPuzzleMove({
    puzzleId: id,
    visitorId: visitor.visitorId,
    userId: user?.id ?? null,
    move: parsed.data.move,
  });

  if (result.status === "notFound") return apiError(404, "notFound");
  if (result.status === "illegalMove") return apiError(400, "illegalMove");
  if (result.status === "alreadySolved") return apiError(409, "alreadySolved");

  const response = jsonNoStore({
    ok: true,
    correct: result.correct,
    ...(result.status === "correct" ? { opponentReply: result.opponentReply } : {}),
    solved: result.solved,
    mistakes: result.mistakes,
    hints: result.hints,
    hintFrom: result.hintFrom,
    fen: result.fen,
    sideToMove: result.sideToMove,
    solvedCount: result.solvedCount,
  });
  if (visitor.isNew) {
    response.cookies.set(
      PUZZLE_VISITOR_COOKIE,
      visitor.visitorId,
      puzzleVisitorCookieOptions(requestHostname(request)),
    );
  }
  return response;
}
