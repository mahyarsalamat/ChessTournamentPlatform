import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { featuredItemInputSchema } from "@/modules/featured/schemas";
import { deleteFeaturedItem, updateFeaturedItem } from "@/modules/featured/service";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: RouteContext<"/api/panel/admin/featured/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = featuredItemInputSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const item = await updateFeaturedItem(auth.actor, id, parsed.data);
    return ok({ item });
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext<"/api/panel/admin/featured/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  try {
    const result = await deleteFeaturedItem(auth.actor, id);
    return ok({ result });
  } catch (error) {
    return handlePanelError(error);
  }
}
