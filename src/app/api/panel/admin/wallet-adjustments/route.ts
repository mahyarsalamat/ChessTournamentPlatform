import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { walletAdjustmentSchema } from "@/modules/panel/schemas";
import { adjustWallet } from "@/modules/wallet/service";
import { handlePanelError, ok, panelActor } from "../../_shared";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const parsed = walletAdjustmentSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const result = await adjustWallet(auth.actor, parsed.data);
    return ok({ adjustment: result }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
