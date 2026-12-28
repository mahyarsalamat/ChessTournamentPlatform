import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonNoStore, readJson, rejectCrossOrigin } from "@/lib/http";
import { zodIssues } from "@/lib/validation";
import { allowSignupStart } from "@/modules/auth/rate-limits";
import { signupStartSchema } from "@/modules/auth/schemas";
import { isContactAvailable } from "@/modules/auth/service";
import { SIGNUP_COOKIE, createSignupCookieToken, signupCookieOptions } from "@/modules/auth/signup-cookie";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  if (!(await allowSignupStart(getClientIp(request.headers)))) {
    return apiError(429, "rate_limited");
  }

  const parsed = signupStartSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return apiError(400, "validation", { issues: zodIssues(parsed.error) });
  }

  if (!(await isContactAvailable(parsed.data))) {
    return apiError(400, "validation", {
      issues: [{
        path: ["value"],
        code: parsed.data.method === "phone" ? "phoneTaken" : "emailTaken",
      }],
    });
  }

  const response = jsonNoStore({ ok: true, method: parsed.data.method, value: parsed.data.value });
  response.cookies.set(
    SIGNUP_COOKIE,
    createSignupCookieToken(parsed.data),
    signupCookieOptions(request.nextUrl.hostname),
  );
  return response;
}
