import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { adminDeleteTournament, adminUnpublishTournament, setTournamentCommissionOverride } from "@/modules/panel/admin";
import { commissionOverrideSchema } from "@/modules/panel/schemas";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: RouteContext<"/api/panel/admin/tournaments/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const body = (await readJson(request)) as { action?: string; percent?: unknown } | null;
  try {
    if (body?.action === "unpublish") {
      const tournament = await adminUnpublishTournament(auth.actor, id);
      return ok({ tournament });
    }
    const parsed = commissionOverrideSchema.safeParse({ percent: body?.percent ?? null });
    if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
    const tournament = await setTournamentCommissionOverride(auth.actor, id, parsed.data.percent);
    return ok({ tournament });
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext<"/api/panel/admin/tournaments/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  try {
    const deleted = await adminDeleteTournament(auth.actor, id);
    return ok({ deleted });
  } catch (error) {
    return handlePanelError(error);
  }
}
