import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

import {
  SESSION_TTL_MS,
  createSession,
  generateSessionToken,
  hashSessionToken,
  resolveSession,
  type SessionDeps,
} from "./session";

type StoredSession = { userId: string; tokenHash: string; expiresAt: Date };

function createFakeDeps() {
  const sessions = new Map<string, StoredSession>();
  const calls = { deletedExpired: [] as Date[], deletedHashes: [] as string[] };
  const user = { id: "user_1", username: "ali", role: "PLAYER" as const };
  const deps: SessionDeps = {
    async insertSession(data) {
      sessions.set(data.tokenHash, { ...data, userId: data.userId });
    },
    async findSession(tokenHash) {
      const row = sessions.get(tokenHash);
      return row ? { expiresAt: row.expiresAt, user } : null;
    },
    async deleteSession(tokenHash) {
      calls.deletedHashes.push(tokenHash);
      sessions.delete(tokenHash);
    },
    async deleteExpiredSessions(now) {
      calls.deletedExpired.push(now);
      for (const [hash, row] of sessions) {
        if (row.expiresAt.getTime() <= now.getTime()) sessions.delete(hash);
      }
    },
  };
  return { deps, sessions, calls, user };
}

describe("session tokens", () => {
  it("generates a 32-byte URL-safe random token", () => {
    const token = generateSessionToken();
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(generateSessionToken()).not.toBe(token);
  });

  it("hashes tokens with SHA-256 before storage", () => {
    const token = "example-token";
    expect(hashSessionToken(token)).toBe(createHash("sha256").update(token, "utf8").digest("hex"));
    expect(hashSessionToken(token)).not.toContain(token);
  });
});

describe("createSession", () => {
  let fake: ReturnType<typeof createFakeDeps>;
  beforeAll(() => {
    fake = createFakeDeps();
  });

  it("stores only the hash with a 30-day expiry and cleans expired rows", async () => {
    const now = new Date("2026-12-26T12:00:00.000Z");
    const { token, expiresAt } = await createSession("user_1", { now, deps: fake.deps });

    expect(expiresAt.getTime()).toBe(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    expect(SESSION_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
    expect(fake.calls.deletedExpired[0]).toBe(now);

    const stored = fake.sessions.get(hashSessionToken(token));
    expect(stored).toEqual({ userId: "user_1", tokenHash: hashSessionToken(token), expiresAt });
    expect(fake.sessions.has(token)).toBe(false);
  });
});

describe("resolveSession", () => {
  const now = new Date("2026-12-26T12:00:00.000Z");

  it("returns the user for a valid unexpired session", async () => {
    const fake = createFakeDeps();
    const { token } = await createSession("user_1", { now, deps: fake.deps });
    await expect(resolveSession(token, { now: new Date(now.getTime() + 1000), deps: fake.deps })).resolves.toEqual(
      fake.user,
    );
  });

  it("returns null and deletes an expired session", async () => {
    const fake = createFakeDeps();
    const { token } = await createSession("user_1", { now, deps: fake.deps });
    const later = new Date(now.getTime() + SESSION_TTL_MS + 1);

    await expect(resolveSession(token, { now: later, deps: fake.deps })).resolves.toBeNull();
    expect(fake.calls.deletedHashes).toContain(hashSessionToken(token));
    expect(fake.sessions.size).toBe(0);
  });

  it("returns null for missing or unknown tokens without touching the store", async () => {
    const fake = createFakeDeps();
    await expect(resolveSession(null, { now, deps: fake.deps })).resolves.toBeNull();
    await expect(resolveSession("", { now, deps: fake.deps })).resolves.toBeNull();
    await expect(resolveSession("unknown-token", { now, deps: fake.deps })).resolves.toBeNull();
    expect(fake.calls.deletedHashes).toHaveLength(0);
  });
});
