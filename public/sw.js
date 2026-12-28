/*
 * tchess service worker (hand-written, no build plugin).
 *
 * - Precaches the offline page and core static assets.
 * - Cache-first for fonts, icons and /_next/static (immutable build assets).
 * - Network-first for anonymous public HTML with cached/offline fallback.
 * - Never intercepts or caches /api, panel, auth, payment, wallet, profile or
 *   registration routes, and never caches HTML for signed-in requests.
 * - Cache names are versioned; old tchess-* caches are deleted on activate.
 */
const CACHE_PREFIX = "tchess-";
const CACHE_VERSION = "v1";
const STATIC_CACHE = `${CACHE_PREFIX}static-${CACHE_VERSION}`;
const OFFLINE_URL = "/offline.html";

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

// Public, anonymous HTML pages that may be cached network-first.
const PUBLIC_PAGE_PATTERNS = [
  /^\/(?:fa|en)\/?$/,
  /^\/(?:fa|en)\/tournaments(?:\/.*)?$/,
  /^\/(?:fa|en)\/blog(?:\/.*)?$/,
  /^\/(?:fa|en)\/organizers(?:\/.*)?$/,
];

// Auth, payment, wallet, panel and API routes are never intercepted or cached.
const NEVER_CACHE_PATTERNS = [
  /^\/api(?:\/|$)/,
  /^\/(?:panel|pay|wallet|profile|registrations|login|signup|forgot-password|demo-guide)(?:\/|$)/,
  /^\/(?:fa|en)\/(?:panel|pay|wallet|profile|registrations|login|signup|forgot-password|demo-guide)(?:\/|$)/,
];

const AUTH_COOKIE_PATTERN = /(?:^|;\s*)(?:session|signup_step1)=/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function matchesAny(patterns, pathname) {
  return patterns.some((pattern) => pattern.test(pathname));
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/icon.svg" ||
    pathname === "/manifest.webmanifest" ||
    /\.(?:woff2?|ttf|otf|png|jpe?g|webp|svg|ico)$/i.test(pathname)
  );
}

function hasAuthCookie(request) {
  const cookie = request.headers.get("cookie") || "";
  return AUTH_COOKIE_PATTERN.test(cookie);
}

async function offlineResponse(cachePromise) {
  const cache = cachePromise ? await cachePromise : await caches.open(STATIC_CACHE);
  const offline = await cache.match(OFFLINE_URL);
  if (offline) return offline;
  return new Response(
    '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>tchess</title><body><h1>آفلاین هستید</h1><p>You are offline. Reconnect and try again.</p></body></html>',
    {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    },
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const fallback = await cache.match(request, { ignoreSearch: true });
    if (fallback) return fallback;
    throw error;
  }
}

function isCacheableHtml(response) {
  if (!response || !response.ok || response.type !== "basic" || response.redirected) return false;
  const contentType = response.headers.get("content-type") || "";
  return contentType.toLowerCase().includes("text/html");
}

async function networkFirstPage(request) {
  const cache = await caches.open(STATIC_CACHE);
  if (hasAuthCookie(request) || request.headers.get("authorization")) {
    try {
      return await fetch(request);
    } catch {
      return offlineResponse(Promise.resolve(cache));
    }
  }
  try {
    const response = await fetch(request);
    if (isCacheableHtml(response)) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return offlineResponse(Promise.resolve(cache));
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (matchesAny(NEVER_CACHE_PATTERNS, url.pathname)) return;

  // Next.js client-navigation payloads are not documents; leave them to the network.
  if (request.headers.get("rsc") === "1" || request.headers.get("next-router-prefetch")) return;

  const accept = request.headers.get("accept") || "";
  if (request.mode === "navigate" || accept.includes("text/html")) {
    if (matchesAny(PUBLIC_PAGE_PATTERNS, url.pathname)) {
      event.respondWith(networkFirstPage(request));
    } else {
      event.respondWith(fetch(request).catch(() => offlineResponse()));
    }
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
