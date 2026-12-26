import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonNoStore, readJson, rejectCrossOrigin } from "@/lib/http";
import { setSessionCookie } from "@/lib/auth/session";
import { zodIssues } from "@/lib/validation";
import { allowSignupComplete } from "@/modules/auth/rate-limits";
import { signupAccountSchema } from "@/modules/auth/schemas";
import { UsernameTakenError, createAccount } from "@/modules/auth/service";
import {
  SIGNUP_COOKIE,
  clearedSignupCookieOptions,
  verifySignupCookieToken,
} from "@/modules/auth/signup-cookie";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  if (!(await allowSignupComplete(getClientIp(request.headers)))) {
    return apiError(429, "rate_limited");
  }

  const contact = verifySignupCookieToken(request.cookies.get(SIGNUP_COOKIE)?.value);
  if (!contact) {
    return apiError(401, "signup_expired");
  }

  const parsed = signupAccountSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  }

  let user;
  try {
    user = await createAccount({
      contact: { method: contact.method, value: contact.value },
      username: parsed.data.username,
      password: parsed.data.password,
    });
  } catch (error) {
    if (error instanceof UsernameTakenError) return apiError(409, "username_taken");
    throw error;
  }

  const response = jsonNoStore({ ok: true });
  await setSessionCookie(response.cookies, user.id, request.nextUrl.hostname);
  response.cookies.set(SIGNUP_COOKIE, "", clearedSignupCookieOptions(request.nextUrl.hostname));
  return response;
}
