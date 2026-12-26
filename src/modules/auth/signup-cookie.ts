import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isSecureHost } from "@/lib/cookies";
import { emailInputSchema } from "./schemas";

export const SIGNUP_COOKIE = "signup_step1";
export const SIGNUP_COOKIE_MAX_AGE = 15 * 60; // seconds
const SIGNUP_COOKIE_MAX_AGE_MS = SIGNUP_COOKIE_MAX_AGE * 1000;

export type SignupContactPayload = {
  method: "phone" | "email";
  value: string;
  exp: number;
};

const payloadSchema = z.object({
  v: z.literal(1),
  method: z.enum(["phone", "email"]),
  value: z.string().min(1).max(254),
  exp: z.number().int().positive(),
});

function signingSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  return secret;
}

function signature(encodedPayload: string): string {
  return createHmac("sha256", signingSecret()).update(encodedPayload).digest("base64url");
}

/** Creates a tamper-evident token holding the first sign-up step for 15 minutes. */
export function createSignupCookieToken(
  contact: { method: "phone" | "email"; value: string },
  now: number = Date.now(),
): string {
  const payload: SignupContactPayload = { method: contact.method, value: contact.value, exp: now + SIGNUP_COOKIE_MAX_AGE_MS };
  const encoded = Buffer.from(JSON.stringify({ v: 1, ...payload }), "utf8").toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

/** Returns the signed contact while the token is authentic and unexpired, otherwise null. */
export function verifySignupCookieToken(token: string | undefined | null, now: number = Date.now()): SignupContactPayload | null {
  if (!token) return null;
  const [encoded, provided, extra] = token.split(".");
  if (!encoded || !provided || extra !== undefined) return null;

  const expected = signature(encoded);
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(providedBuffer, expectedBuffer)) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { method, value, exp } = parsed.data;
  if (exp <= now) return null;

  const valueIsValid = method === "phone" ? /^09\d{9}$/.test(value) : emailInputSchema.safeParse(value).data === value;
  if (!valueIsValid) return null;

  return { method, value, exp };
}

export function signupCookieOptions(hostname: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureHost(hostname),
    path: "/",
    maxAge: SIGNUP_COOKIE_MAX_AGE,
  };
}

export function clearedSignupCookieOptions(hostname: string) {
  return { ...signupCookieOptions(hostname), maxAge: 0 };
}
