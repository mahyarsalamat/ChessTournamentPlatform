import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { tournamentInputSchema } from "@/modules/panel/schemas";
import { updateTournament } from "@/modules/panel/tournaments";
import { handlePanelError, ok, panelActor } from "../../_shared";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: RouteContext<"/api/panel/tournaments/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const body = (await readJson(request)) as { action?: string; tournament?: unknown } | undefined;
  const action = body?.action === "publish" ? "publish" : "draft";
  const parsed = tournamentInputSchema.safeParse(body?.tournament);
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const tournament = await updateTournament(auth.actor, id, parsed.data, action);
    return ok({ tournament });
  } catch (error) {
    return handlePanelError(error);
  }
}
