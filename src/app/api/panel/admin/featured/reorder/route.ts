import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { featuredReorderSchema } from "@/modules/featured/schemas";
import { reorderFeaturedItems } from "@/modules/featured/service";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const parsed = featuredReorderSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const result = await reorderFeaturedItems(auth.actor, parsed.data.ids);
    return ok({ result });
  } catch (error) {
    return handlePanelError(error);
  }
}
