import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonNoStore, rejectCrossOrigin } from "@/lib/http";
import { recordFeaturedClick } from "@/modules/featured/service";
import { handlePanelError } from "../../../panel/_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export async function POST(request: NextRequest, { params }: RouteContext<"/api/featured/[id]/click">) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { id } = await params;
  if (!ID_PATTERN.test(id)) return apiError(404, "notFound");
  try {
    const result = await recordFeaturedClick(id, getClientIp(request.headers));
    if (result.status === "notFound") return apiError(404, "notFound");
    if (result.status === "rateLimited") {
      const response = jsonNoStore({ ok: false, error: "rateLimited" }, 429);
      response.headers.set("Retry-After", String(result.retryAfterSeconds));
      return response;
    }
    return jsonNoStore({ ok: true }, 200);
  } catch (error) {
    return handlePanelError(error);
  }
}
