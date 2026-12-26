import type { NextRequest } from "next/server";
import { apiError } from "@/lib/http";
import { addTournamentFile } from "@/modules/panel/files";
import { tournamentFileRoleSchema } from "@/modules/panel/schemas";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: RouteContext<"/api/panel/tournaments/[id]/files">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const roleRaw = form?.get("role");
  const role = tournamentFileRoleSchema.safeParse(typeof roleRaw === "string" ? roleRaw : "OTHER");
  if (!form || !(file instanceof File) || !role.success) {
    return apiError(400, "validation", { issues: [{ path: ["file"], code: "required" }] });
  }
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const uploaded = await addTournamentFile(auth.actor, id, role.data, {
      data,
      originalName: file.name,
      declaredMime: file.type || null,
    });
    return ok({ file: uploaded }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
