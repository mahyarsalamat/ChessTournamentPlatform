import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { deleteBlogPost, getAdminBlogPost, updateBlogPost } from "@/modules/blog/admin";
import { blogPostInputSchema } from "@/modules/blog/schemas";
import { handlePanelError, ok, panelActor } from "../../../_shared";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: RouteContext<"/api/panel/admin/blog/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  try {
    const post = await getAdminBlogPost(auth.actor, id);
    return ok({ post });
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext<"/api/panel/admin/blog/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = blogPostInputSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const post = await updateBlogPost(auth.actor, id, parsed.data);
    return ok({ post });
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext<"/api/panel/admin/blog/[id]">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  try {
    const result = await deleteBlogPost(auth.actor, id);
    return ok({ result });
  } catch (error) {
    return handlePanelError(error);
  }
}
