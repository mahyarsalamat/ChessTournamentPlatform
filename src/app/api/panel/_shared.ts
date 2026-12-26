import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { apiError, jsonNoStore, rejectCrossOrigin } from "@/lib/http";
import { PanelError } from "@/modules/panel/errors";
import { UploadValidationError } from "@/lib/uploads";
import { zodIssues } from "@/lib/validation";
import type { ZodError } from "zod";

export async function panelActor(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return { error: crossOrigin } as const;
  const user = await getCurrentUser();
  if (!user) return { error: apiError(401, "unauthorized") } as const;
  return { actor: user } as const;
}

export function handlePanelError(error: unknown) {
  if (error instanceof PanelError) {
    return apiError(
      error.httpStatus,
      error.code,
      error.issues.length > 0
        ? { issues: error.issues.map((issue) => ({ path: issue.path.split(".").filter(Boolean), code: issue.code })) }
        : undefined,
    );
  }
  if (error instanceof UploadValidationError) {
    return apiError(400, "validation", { issues: [{ path: "file", code: error.code }] });
  }
  if (error instanceof Error && error.name === "ZodError") {
    return apiError(400, "validation", { issues: zodIssues(error as ZodError) });
  }
  throw error;
}

export function ok(body: unknown, status = 200) {
  return jsonNoStore({ ok: true, ...(typeof body === "object" && body !== null ? body : { value: body }) }, status);
}
