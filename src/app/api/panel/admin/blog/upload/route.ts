import type { NextRequest } from "next/server";
import { apiError } from "@/lib/http";
import { uploadBlogCover } from "@/modules/blog/admin";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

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
    const uploaded = await uploadBlogCover(auth.actor, {
      data,
      originalName: file.name,
      declaredMime: file.type || null,
    });
    return ok({ file: uploaded }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
