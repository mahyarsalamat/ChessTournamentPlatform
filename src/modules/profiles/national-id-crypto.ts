import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = "v1";
const AAD = Buffer.from("chess-arena:national-id:v1", "utf8");

/** Accepts a 32-byte key as 64 hex characters (preferred) or base64. */
export function loadNationalIdKey(raw: string | undefined = process.env.NATIONAL_ID_KEY): Buffer {
  if (!raw) throw new Error("NATIONAL_ID_KEY is not configured");
  const key = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("NATIONAL_ID_KEY must be 32 bytes (64 hex characters)");
  return key;
}

/** AES-256-GCM with a fresh random IV per value. Never log the input or the result. */
export function encryptNationalId(plain: string, key?: Buffer): string {
  const encryptionKey = key ?? loadNationalIdKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, encryptionKey, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}.${Buffer.concat([iv, tag, ciphertext]).toString("base64url")}`;
}

/** Returns null for malformed payloads or when authentication fails. */
export function decryptNationalId(payload: string, key?: Buffer): string | null {
  try {
    const decryptionKey = key ?? loadNationalIdKey();
    const [version, body] = payload.split(".");
    if (version !== VERSION || !body) return null;

    const bytes = Buffer.from(body, "base64url");
    if (bytes.length <= IV_BYTES + TAG_BYTES) return null;

    const iv = bytes.subarray(0, IV_BYTES);
    const tag = bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
    const ciphertext = bytes.subarray(IV_BYTES + TAG_BYTES);
    const decipher = createDecipheriv(ALGORITHM, decryptionKey, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(AAD);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
