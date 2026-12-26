import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { apiError, jsonNoStore, readJson, rejectCrossOrigin } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { profilePatchSchema } from "@/modules/profiles/schemas";
import {
  ProfileValidationError,
  updateChess,
  updateIdentity,
  updateLocation,
  updatePreferences,
} from "@/modules/profiles/service";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  const user = await getCurrentUser();
  if (!user) return apiError(401, "unauthorized");

  const parsed = profilePatchSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  }

  try {
    switch (parsed.data.section) {
      case "identity": {
        const values = await updateIdentity(user.id, parsed.data.values);
        return jsonNoStore({ ok: true, section: "identity", values });
      }
      case "chess": {
        const values = await updateChess(user.id, parsed.data.values);
        return jsonNoStore({ ok: true, section: "chess", values });
      }
      case "location": {
        const values = await updateLocation(user.id, parsed.data.values);
        return jsonNoStore({ ok: true, section: "location", values });
      }
      case "preferences": {
        const values = await updatePreferences(user.id, parsed.data.values);
        return jsonNoStore({ ok: true, section: "preferences", values });
      }
    }
  } catch (error) {
    if (error instanceof ProfileValidationError) {
      return apiError(400, "validation", { issues: error.issues });
    }
    throw error;
  }
}
