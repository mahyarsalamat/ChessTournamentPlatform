import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { resetDemoDataAsAdmin } from "@/modules/admin/reset-demo";
import { handlePanelError, ok, panelActor } from "../../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resetSchema = z.object({ confirm: z.literal("RESET") });

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const parsed = resetSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const result = await resetDemoDataAsAdmin(auth.actor);
    return ok({ reset: result });
  } catch (error) {
    return handlePanelError(error);
  }
}
