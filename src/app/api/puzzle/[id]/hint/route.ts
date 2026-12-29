import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { apiError, jsonNoStore, rejectCrossOrigin } from "@/lib/http";
import { submitPuzzleHint } from "@/modules/puzzles/service";
import {
  PUZZLE_VISITOR_COOKIE,
  puzzleVisitorCookieOptions,
  requestHostname,
  resolveRequestVisitorId,
} from "@/modules/puzzles/visitor";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: RouteContext<"/api/puzzle/[id]/hint">) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  const { id } = await params;
  const user = await getCurrentUser();
  const visitor = resolveRequestVisitorId(request);
  const result = await submitPuzzleHint({
    puzzleId: id,
    visitorId: visitor.visitorId,
    userId: user?.id ?? null,
  });

  if (result.status === "notFound") return apiError(404, "notFound");
  if (result.status === "alreadySolved") return apiError(409, "alreadySolved");

  const response = jsonNoStore({
    ok: true,
    from: result.from,
    hints: result.hints,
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
