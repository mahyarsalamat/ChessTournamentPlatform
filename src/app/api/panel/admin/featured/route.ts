import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { featuredItemInputSchema } from "@/modules/featured/schemas";
import { createFeaturedItem, listAdminFeaturedItems } from "@/modules/featured/service";
import { handlePanelError, ok, panelActor } from "../../_shared";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  try {
    const data = await listAdminFeaturedItems(auth.actor);
    return ok({ items: data.items, tournaments: data.tournaments });
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const parsed = featuredItemInputSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const item = await createFeaturedItem(auth.actor, parsed.data);
    return ok({ item }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
