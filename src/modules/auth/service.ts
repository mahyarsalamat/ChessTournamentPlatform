import { hash, verify } from "@node-rs/argon2";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import type { SignupContact } from "./schemas";
import { normalizeUsername } from "./username";

const ARGON2_OPTIONS = {
  // Algorithm.Argon2id (2); numeric because the package exports an ambient const enum.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

// Verified when the username does not exist so both branches cost roughly the same.
const DUMMY_HASH = "$argon2id$v=19$m=19456,t=2,p=1$zyZ268HunaQTIyLuhmdBqQ$Ik1BetZ+AZ/LzmQ8OvtCi0gFVY2qia68KYL0zHAZbfc";

export class UsernameTakenError extends Error {
  constructor() {
    super("Username is already taken");
    this.name = "UsernameTakenError";
  }
}

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

function isUsernameConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return false;
  const target = error.meta?.target;
  if (Array.isArray(target)) return target.includes("username");
  if (typeof target === "string") return target.includes("username");
  return true;
}

export async function createAccount(input: {
  contact: SignupContact;
  username: string;
  password: string;
}): Promise<SessionUser> {
  const username = normalizeUsername(input.username);
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({
      data: {
        username,
        passwordHash,
        phone: input.contact.method === "phone" ? input.contact.value : null,
        email: input.contact.method === "email" ? input.contact.value : null,
        profile: { create: {} },
      },
      select: { id: true, username: true, role: true },
    });
    return user;
  } catch (error) {
    if (isUsernameConflict(error)) throw new UsernameTakenError();
    throw error;
  }
}

/** Returns the public session user for valid credentials, otherwise null. */
export async function authenticateUser(username: string, password: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({
    where: { username: normalizeUsername(username) },
    select: { id: true, username: true, role: true, passwordHash: true },
  });
  if (!user) {
    await verifyPassword(DUMMY_HASH, password);
    return null;
  }
  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) return null;
  return { id: user.id, username: user.username, role: user.role };
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const existing = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  return existing === null;
}
