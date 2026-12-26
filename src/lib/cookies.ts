/** Cookies are Secure everywhere except local development hosts. */
export function isSecureHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return !(host === "localhost" || host === "127.0.0.1" || host === "::1");
}
