import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { routing } from "@/lib/i18n/routing";

const STATIC_PATHS = ["", "/tournaments", "/blog", "/login", "/signup"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [];

  for (const locale of routing.locales) {
    for (const path of STATIC_PATHS) {
      entries.push({ url: `${base}/${locale}${path}` });
    }
  }

  try {
    const now = new Date();
    const [tournaments, organizers, blogPosts] = await Promise.all([
      prisma.tournament.findMany({
        where: { status: "PUBLISHED" },
        select: { slug: true, updatedAt: true },
        orderBy: { startsAt: "asc" },
      }),
      prisma.organizer.findMany({
        select: { slug: true, updatedAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.blogPost.findMany({
        where: { status: "PUBLISHED", publishedAt: { lte: now } },
        select: { slug: true, updatedAt: true },
        orderBy: { publishedAt: "desc" },
      }),
    ]);
    for (const locale of routing.locales) {
      for (const tournament of tournaments) {
        entries.push({ url: `${base}/${locale}/tournaments/${tournament.slug}`, lastModified: tournament.updatedAt });
      }
      for (const organizer of organizers) {
        entries.push({ url: `${base}/${locale}/organizers/${organizer.slug}`, lastModified: organizer.updatedAt });
      }
      for (const post of blogPosts) {
        entries.push({ url: `${base}/${locale}/blog/${post.slug}`, lastModified: post.updatedAt });
      }
    }
  } catch {
    // Without a database the static routes above are still crawlable.
  }

  return entries;
}
