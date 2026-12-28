import type { MetadataRoute } from "next";

const PRIVATE_PATHS = [
  "/panel",
  "/api",
  "/pay",
  "/wallet",
  "/profile",
  "/registrations",
] as const;

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const disallow = PRIVATE_PATHS.flatMap((path) => [path, `/fa${path}`, `/en${path}`]);
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow,
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
