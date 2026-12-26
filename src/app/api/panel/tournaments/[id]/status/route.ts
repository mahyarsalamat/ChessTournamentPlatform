import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { tournamentStatusSchema } from "@/modules/panel/schemas";
import { setTournamentStatus } from "@/modules/panel/tournaments";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: RouteContext<"/api/panel/tournaments/[id]/status">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = tournamentStatusSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const tournament = await setTournamentStatus(auth.actor, id, parsed.data.action);
    return ok({ tournament });
  } catch (error) {
    return handlePanelError(error);
  }
}
