import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { setOrganizerLogoFile } from "@/modules/panel/organizer-profile";
import { uploadOrganizerLogo } from "@/modules/panel/files";
import { organizerProfileInputSchema } from "@/modules/panel/schemas";
import { updateMyOrganizerProfile } from "@/modules/panel/organizer-profile";
import { handlePanelError, ok, panelActor } from "../_shared";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const parsed = organizerProfileInputSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const organizer = await updateMyOrganizerProfile(auth.actor, parsed.data);
    return ok({ organizer });
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) {
    return apiError(400, "validation", { issues: [{ path: ["file"], code: "required" }] });
  }
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const uploaded = await uploadOrganizerLogo(auth.actor, {
      data,
      originalName: file.name,
      declaredMime: file.type || null,
    });
    const organizer = await setOrganizerLogoFile(auth.actor, uploaded.id);
    return ok({ logo: uploaded, organizerId: organizer.id }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
