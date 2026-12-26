import { NextResponse, type NextRequest } from "next/server";

export function jsonNoStore(body: unknown, status = 200): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function apiError(status: number, code: string, extra?: Record<string, unknown>): NextResponse {
  return jsonNoStore({ error: code, ...extra }, status);
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/**
 * The public origin the browser used for this request. `request.nextUrl` is
 * built from Next.js's configured hostname (often `localhost`) rather than the
 * Host header, so compare against forwarded/host headers first.
 */
function requestOrigin(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host");
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || request.nextUrl.protocol.replace(/:$/, "");
  return host ? `${proto}://${host}` : request.nextUrl.origin;
}

/**
 * Browsers send an Origin header on cross-site state-changing requests.
 * Reject a present-but-different origin; non-browser clients without Origin are allowed.
 */
export function rejectCrossOrigin(request: NextRequest): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  try {
    if (new URL(origin).origin === new URL(requestOrigin(request)).origin) return null;
  } catch {
    // Fall through to rejection for malformed origins.
  }
  return apiError(403, "forbidden");
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || headers.get("x-real-ip")?.trim() || "local";
  return candidate.replace(/[^0-9a-fA-F:._-]/g, "").slice(0, 64) || "local";
}
