import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { changeUserRole } from "@/modules/panel/admin";
import { roleChangeSchema } from "@/modules/panel/schemas";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: RouteContext<"/api/panel/admin/users/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = roleChangeSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const user = await changeUserRole(auth.actor, id, parsed.data.role);
    return ok({ user });
  } catch (error) {
    return handlePanelError(error);
  }
}
