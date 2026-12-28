/**
 * SMS/email verification is disabled by default. Future verification work
 * must be gated behind this flag and must never block simple sign-up.
 */
export function isVerificationRequired(env: Record<string, string | undefined> = process.env): boolean {
  return env.REQUIRE_VERIFICATION === "true";
}
