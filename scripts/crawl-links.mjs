#!/usr/bin/env node
/**
 * Crawls every URL listed in /sitemap.xml and reports non-200 responses.
 * Usage: BASE_URL=http://127.0.0.1:3100 node scripts/crawl-links.mjs [BASE_URL]
 */
const BASE_URL = (process.argv[2] ?? process.env.BASE_URL ?? "").replace(/\/$/, "");

if (!BASE_URL) {
  console.error("Usage: BASE_URL=http://127.0.0.1:3100 node scripts/crawl-links.mjs [BASE_URL]");
  process.exit(2);
}

async function fetchText(url) {
  const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(30000) });
  return { status: response.status, body: response.status === 200 ? await response.text() : "" };
}

let sitemap;
try {
  const { status, body } = await fetchText(`${BASE_URL}/sitemap.xml`);
  if (status !== 200) throw new Error(`sitemap.xml returned ${status}`);
  sitemap = body;
} catch (error) {
  console.error(`FAIL sitemap: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
if (urls.length === 0) {
  console.error("FAIL sitemap: no <loc> URLs found.");
  process.exit(1);
}

let failed = 0;
for (const url of urls) {
  // Rewrite the origin onto BASE_URL so a sitemap generated for another
  // origin (e.g. APP_URL on a different port locally) still crawls this host.
  let target = url;
  if (url.startsWith("http")) {
    try {
      const parsed = new URL(url);
      target = `${BASE_URL}${parsed.pathname}${parsed.search}`;
    } catch {
      target = url;
    }
  } else {
    target = `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
  }
  try {
    const { status } = await fetchText(target);
    if (status !== 200) {
      console.log(`FAIL ${target}: HTTP ${status}`);
      failed += 1;
    } else {
      console.log(`OK ${target}: 200`);
    }
  } catch (error) {
    console.log(`FAIL ${target}: ${error instanceof Error ? error.message : String(error)}`);
    failed += 1;
  }
}

console.log(`Crawled ${urls.length} URLs, ${failed} failures.`);
process.exitCode = failed === 0 ? 0 : 1;
