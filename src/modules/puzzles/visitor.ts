import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { isSecureHost } from "@/lib/cookies";

export const PUZZLE_VISITOR_COOKIE = "puzzle_visitor";
export const PUZZLE_VISITOR_COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** 24 random bytes as URL-safe base64 (32 characters). */
export function generatePuzzleVisitorId(): string {
  return randomBytes(24).toString("base64url");
}

export function isValidPuzzleVisitorId(value: string | null | undefined): value is string {
  return typeof value === "string" && VISITOR_ID_PATTERN.test(value);
}

export function puzzleVisitorCookieOptions(hostname: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureHost(hostname),
    path: "/",
    maxAge: PUZZLE_VISITOR_COOKIE_MAX_AGE_SECONDS,
  };
}

/** The hostname the browser used (forwarded headers first, like `rejectCrossOrigin`). */
export function requestHostname(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || request.nextUrl.hostname;
  try {
    return new URL(`http://${host}`).hostname;
  } catch {
    return request.nextUrl.hostname;
  }
}

/** Reads the visitor cookie from a route request or creates a fresh id. */
export function resolveRequestVisitorId(request: NextRequest): { visitorId: string; isNew: boolean } {
  const existing = request.cookies.get(PUZZLE_VISITOR_COOKIE)?.value;
  if (isValidPuzzleVisitorId(existing)) return { visitorId: existing, isNew: false };
  return { visitorId: generatePuzzleVisitorId(), isNew: true };
}

/** Reads the visitor cookie in a server component (never sets cookies). */
export async function readPuzzleVisitorId(): Promise<string | null> {
  const value = (await cookies()).get(PUZZLE_VISITOR_COOKIE)?.value;
  return isValidPuzzleVisitorId(value) ? value : null;
}
