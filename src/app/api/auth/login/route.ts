import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonNoStore, readJson, rejectCrossOrigin } from "@/lib/http";
import { setSessionCookie } from "@/lib/auth/session";
import { resolveNextPath } from "@/lib/redirect";
import { zodIssues } from "@/lib/validation";
import { isLoginRateLimited, recordLoginFailure } from "@/modules/auth/rate-limits";
import { loginSchema } from "@/modules/auth/schemas";
import { authenticateUser } from "@/modules/auth/service";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  const parsed = loginSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  }

  const { username, password, next, locale } = parsed.data;
  const ip = getClientIp(request.headers);

  if (await isLoginRateLimited(username, ip)) {
    return apiError(429, "rate_limited");
  }

  const user = await authenticateUser(username, password);
  if (!user) {
    await recordLoginFailure(username, ip);
    return apiError(401, "invalid_credentials");
  }

  const response = jsonNoStore({ ok: true, redirect: resolveNextPath(next, locale ?? "fa") });
  await setSessionCookie(response.cookies, user.id, request.nextUrl.hostname);
  return response;
}
