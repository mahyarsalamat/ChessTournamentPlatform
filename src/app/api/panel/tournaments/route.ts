import type { NextRequest } from "next/server";
import { readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { tournamentInputSchema } from "@/modules/panel/schemas";
import { createTournament } from "@/modules/panel/tournaments";
import { handlePanelError, ok, panelActor } from "../_shared";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const body = (await readJson(request)) as { action?: string; tournament?: unknown } | undefined;
  const action = body?.action === "publish" ? "publish" : "draft";
  const parsed = tournamentInputSchema.safeParse(body?.tournament);
  if (!parsed.success) {
    const { apiError } = await import("@/lib/http");
    return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  }
  try {
    const tournament = await createTournament(auth.actor, parsed.data, action);
    return ok({ tournament }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
