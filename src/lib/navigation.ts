/**
 * Full-page navigation for auth transitions. Signing in, signing up or logging
 * out changes the session cookie, so the root layout must re-render on the
 * server; a client-side transition could reuse the cached session tree.
 */
export function navigateFullPage(destination: string): void {
  window.location.assign(destination);
}
