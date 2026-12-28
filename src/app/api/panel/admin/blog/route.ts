import type { NextRequest } from "next/server";
import { apiError, readJson } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { createBlogPost, listAdminBlogPosts } from "@/modules/blog/admin";
import { blogPostInputSchema } from "@/modules/blog/schemas";
import { handlePanelError, ok, panelActor } from "../../_shared";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const pageText = request.nextUrl.searchParams.get("page") ?? "";
  const page = /^\d+$/.test(pageText) ? Number(pageText) : 1;
  try {
    const data = await listAdminBlogPosts(auth.actor, page);
    return ok(data);
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const parsed = blogPostInputSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  try {
    const post = await createBlogPost(auth.actor, parsed.data);
    return ok({ post }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
