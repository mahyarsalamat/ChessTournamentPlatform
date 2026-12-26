import { z } from "zod";

export const localeSchema = z.enum(["fa", "en"]);

/**
 * Accepts only same-origin relative paths such as `/fa/wallet?tab=1`.
 * Rejects absolute URLs, protocol-relative URLs, backslashes, control characters
 * and API routes so a login link can never bounce to another origin.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  if (candidate.length === 0 || candidate.length > 1024) return null;
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;
  if (candidate.includes("\\") || /[\u0000-\u001f\u007f]/.test(candidate)) return null;

  let url: URL;
  try {
    url = new URL(candidate, "http://local.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "http://local.invalid") return null;
  // URL parsing resolves dot segments; reject anything that collapses to `//host`.
  if (url.pathname.startsWith("//")) return null;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/")) return null;

  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Turns a validated relative `next` path into a locale-prefixed path.
 * `/wallet?tab=1` becomes `/<locale>/wallet?tab=1`; an existing locale prefix stays.
 */
export function resolveNextPath(next: string | null | undefined, locale: string): string {
  const safe = safeNextPath(next);
  const prefix = `/${locale}`;
  if (!safe) return `${prefix}/profile`;
  if (safe === prefix || safe.startsWith(`${prefix}/`) || safe.startsWith(`${prefix}?`)) return safe;
  if (safe === "/") return prefix;
  return `${prefix}${safe}`;
}
