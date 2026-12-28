import { hash, verify } from "@node-rs/argon2";

const ARGON2_OPTIONS = {
  // Algorithm.Argon2id (2); numeric because the package exports an ambient const enum.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

// Verified when the username does not exist so both branches cost roughly the same.
export const DUMMY_HASH = "$argon2id$v=19$m=19456,t=2,p=1$zyZ268HunaQTIyLuhmdBqQ$Ik1BetZ+AZ/LzmQ8OvtCi0gFVY2qia68KYL0zHAZbfc";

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
