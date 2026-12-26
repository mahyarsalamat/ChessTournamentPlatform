import type { NextRequest } from "next/server";
import { jsonNoStore, rejectCrossOrigin } from "@/lib/http";
import { SESSION_COOKIE, clearedSessionCookieOptions, deleteSessionByToken } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  await deleteSessionByToken(request.cookies.get(SESSION_COOKIE)?.value);

  const response = jsonNoStore({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", clearedSessionCookieOptions(request.nextUrl.hostname));
  return response;
}
