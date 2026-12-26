import type { NextRequest } from "next/server";
import { apiError, getClientIp, jsonNoStore } from "@/lib/http";
import { allowUsernameCheck } from "@/modules/auth/rate-limits";
import { usernameSchema } from "@/modules/auth/schemas";
import { isUsernameAvailable } from "@/modules/auth/service";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (!(await allowUsernameCheck(getClientIp(request.headers)))) {
    return apiError(429, "rate_limited");
  }

  const parsed = usernameSchema.safeParse(request.nextUrl.searchParams.get("username") ?? "");
  if (!parsed.success) {
    return jsonNoStore({
      valid: false,
      available: false,
      code: parsed.error.issues[0]?.message ?? "usernameChars",
    });
  }

  const available = await isUsernameAvailable(parsed.data);
  return jsonNoStore({
    valid: true,
    available,
    code: available ? null : "usernameTaken",
  });
}
