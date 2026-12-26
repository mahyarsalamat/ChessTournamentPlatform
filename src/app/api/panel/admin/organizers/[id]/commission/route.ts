import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { setOrganizerDefaultCommission } from "@/modules/panel/admin";
import { commissionSchema } from "@/modules/panel/schemas";
import { handlePanelError, ok, panelActor } from "../../../../_shared";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: RouteContext<"/api/panel/admin/organizers/[id]/commission">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = commissionSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const organizer = await setOrganizerDefaultCommission(auth.actor, id, parsed.data.percent);
    return ok({ organizer });
  } catch (error) {
    return handlePanelError(error);
  }
}
