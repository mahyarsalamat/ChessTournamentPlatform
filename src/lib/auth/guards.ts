import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { hasRole, type RoleValue } from "@/modules/auth/roles";
import { getCurrentUser, type SessionUser } from "./session";

export class ForbiddenError extends Error {
  readonly requiredRole: RoleValue;

  constructor(requiredRole: RoleValue) {
    super("Forbidden");
    this.name = "ForbiddenError";
    this.requiredRole = requiredRole;
  }
}

/**
 * For pages and server components: redirects visitors to the localized login
 * page, preserving the page they wanted as a relative `next` path.
 */
export async function requireUser(nextPath?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    const locale = await getLocale();
    const target = nextPath ?? `/${locale}/profile`;
    redirect(`/${locale}/login?next=${encodeURIComponent(target)}`);
  }
  return user;
}

/**
 * Requires the acting user to hold at least `role` (ADMIN > ORGANIZER > PLAYER).
 * Throws ForbiddenError for an authenticated user with a lower role; pages catch
 * it and show a localized access-denied state, route handlers return 403.
 */
export async function requireRole(role: RoleValue, nextPath?: string): Promise<SessionUser> {
  const user = await requireUser(nextPath);
  if (!hasRole(user.role, role)) throw new ForbiddenError(role);
  return user;
}
