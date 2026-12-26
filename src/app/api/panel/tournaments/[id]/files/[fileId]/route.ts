import type { NextRequest } from "next/server";
import { removeTournamentFile } from "@/modules/panel/files";
import { handlePanelError, ok, panelActor } from "../../../../_shared";

export const runtime = "nodejs";

export async function DELETE(
  request: NextRequest,
  { params }: RouteContext<"/api/panel/tournaments/[id]/files/[fileId]">,
) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id, fileId } = await params;
  try {
    const removed = await removeTournamentFile(auth.actor, id, fileId);
    return ok({ removed });
  } catch (error) {
    return handlePanelError(error);
  }
}
