import type { UploadMime } from "./uploads";

/** Only these stored types may be rendered inline by the file route. */
export const INLINE_MIME_TYPES: ReadonlySet<string> = new Set<UploadMime>([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
]);

export const CACHE_CONTROL_IMMUTABLE = "public, max-age=31536000, immutable";

export type FileDisposition = "inline" | "attachment";

function asciiFallback(filename: string): string {
  const cleaned = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_").trim();
  return cleaned.length > 0 && cleaned !== "_" ? cleaned.slice(0, 120) : "file";
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function safeFileMime(mime: string): string {
  return INLINE_MIME_TYPES.has(mime) ? mime : "application/octet-stream";
}

/**
 * Content-Disposition with an ASCII fallback and an RFC 5987 UTF-8 filename
 * for Persian names. Header-breaking characters are stripped.
 */
export function buildContentDisposition(disposition: FileDisposition, filename: string): string {
  const name = filename.replace(/[\r\n\u0000]/g, "").slice(0, 200) || "file";
  return `${disposition}; filename="${asciiFallback(name)}"; filename*=UTF-8''${encodeRfc5987(name)}`;
}

/** Returns a normalized http(s) URL, or null for anything else. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Builds a `https://t.me/...` URL from a Telegram username or URL. */
export function telegramUrl(contact: string | null | undefined): string | null {
  if (!contact) return null;
  const trimmed = contact.trim();
  if (!trimmed) return null;
  const direct = safeHttpUrl(trimmed);
  if (direct) return /^https:\/\/(t\.me|telegram\.me)\//i.test(direct) ? direct : null;
  const username = trimmed.replace(/^@/, "");
  return /^[A-Za-z0-9_]{3,64}$/.test(username) ? `https://t.me/${username}` : null;
}
