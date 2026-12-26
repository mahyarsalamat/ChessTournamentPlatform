import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { isSecureHost } from "@/lib/cookies";
import type { RoleValue } from "@/modules/auth/roles";

export const SESSION_COOKIE = "session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export type SessionUser = {
  id: string;
  username: string;
  role: RoleValue;
};

export type SessionDeps = {
  insertSession(data: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void>;
  findSession(tokenHash: string): Promise<{ expiresAt: Date; user: SessionUser } | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<void>;
};

const prismaSessionDeps: SessionDeps = {
  async insertSession(data) {
    await prisma.session.create({ data });
  },
  async findSession(tokenHash) {
    const row = await prisma.session.findUnique({
      where: { tokenHash },
      select: {
        expiresAt: true,
        user: { select: { id: true, username: true, role: true } },
      },
    });
    return row;
  },
  async deleteSession(tokenHash) {
    await prisma.session.deleteMany({ where: { tokenHash } });
  },
  async deleteExpiredSessions(now) {
    await prisma.session.deleteMany({ where: { expiresAt: { lte: now } } });
  },
};

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** 32 random bytes, URL-safe. Only the SHA-256 hash is ever stored. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sessionExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + SESSION_TTL_MS);
}

export async function createSession(
  userId: string,
  options: { now?: Date; deps?: SessionDeps } = {},
): Promise<{ token: string; expiresAt: Date }> {
  const now = options.now ?? new Date();
  const deps = options.deps ?? prismaSessionDeps;
  const token = generateSessionToken();
  const expiresAt = sessionExpiry(now);
  // Lazy cleanup keeps the session table small without background jobs.
  await deps.deleteExpiredSessions(now);
  await deps.insertSession({ userId, tokenHash: hashSessionToken(token), expiresAt });
  return { token, expiresAt };
}

/** Returns the session's user while the session exists and has not expired. */
export async function resolveSession(
  token: string | null | undefined,
  options: { now?: Date; deps?: SessionDeps } = {},
): Promise<SessionUser | null> {
  if (!token) return null;
  const now = options.now ?? new Date();
  const deps = options.deps ?? prismaSessionDeps;
  const tokenHash = hashSessionToken(token);
  const row = await deps.findSession(tokenHash);
  if (!row) return null;
  if (row.expiresAt.getTime() <= now.getTime()) {
    await deps.deleteSession(tokenHash);
    return null;
  }
  return row.user;
}

/** Reads the session cookie of the current server request. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  return resolveSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export function sessionCookieOptions(hostname: string, expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureHost(hostname),
    path: "/",
    expires: expiresAt,
  };
}

export function clearedSessionCookieOptions(hostname: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureHost(hostname),
    path: "/",
    maxAge: 0,
  };
}

/** Creates a session row and sets the cookie on the outgoing response. */
export async function setSessionCookie(
  cookieStore: { set(name: string, value: string, options: ReturnType<typeof sessionCookieOptions>): unknown },
  userId: string,
  hostname: string,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const session = await createSession(userId, { now });
  cookieStore.set(SESSION_COOKIE, session.token, sessionCookieOptions(hostname, session.expiresAt));
  return session;
}

export async function deleteSessionByToken(token: string | null | undefined): Promise<void> {
  if (!token) return;
  await prismaSessionDeps.deleteSession(hashSessionToken(token));
}
