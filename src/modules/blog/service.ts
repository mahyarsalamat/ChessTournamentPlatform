import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BLOG_PAGE_SIZE, HOME_BLOG_COUNT, type BlogCategoryValue } from "./schemas";

export { isBlogPostVisible, localizeBlogPost } from "./rules";
export type { BlogLocalized } from "./rules";

export type BlogSummary = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  excerpt: string;
  category: BlogCategoryValue;
  publishedAt: Date;
  coverFileId: string | null;
};

export type BlogDetail = BlogSummary & {
  bodyFa: string;
  bodyEn: string | null;
  updatedAt: Date;
};

function publicPostWhere(now: Date): Prisma.BlogPostWhereInput {
  return { status: "PUBLISHED", publishedAt: { lte: now } };
}

const summarySelect = {
  id: true,
  slug: true,
  titleFa: true,
  titleEn: true,
  excerpt: true,
  category: true,
  publishedAt: true,
  coverFileId: true,
} satisfies Prisma.BlogPostSelect;

export type BlogListResult = {
  items: BlogSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export async function listPublicBlogPosts(options: {
  category?: BlogCategoryValue | null;
  page?: number;
  now?: Date;
} = {}): Promise<BlogListResult> {
  const now = options.now ?? new Date();
  const where: Prisma.BlogPostWhereInput = publicPostWhere(now);
  if (options.category) where.category = options.category;
  const total = await prisma.blogPost.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / BLOG_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(options.page ?? 1)), totalPages);
  const items =
    total === 0
      ? []
      : await prisma.blogPost.findMany({
          where,
          orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * BLOG_PAGE_SIZE,
          take: BLOG_PAGE_SIZE,
          select: summarySelect,
        });
  return { items, total, page, pageSize: BLOG_PAGE_SIZE, totalPages };
}

export async function getLatestBlogPosts(
  limit: number = HOME_BLOG_COUNT,
  now: Date = new Date(),
): Promise<BlogSummary[]> {
  const safeLimit = Math.min(Math.max(0, Math.trunc(limit)), 12);
  if (safeLimit === 0) return [];
  return prisma.blogPost.findMany({
    where: publicPostWhere(now),
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: safeLimit,
    select: summarySelect,
  });
}

export async function getPublicBlogPost(slug: string, now: Date = new Date()): Promise<BlogDetail | null> {
  return prisma.blogPost.findFirst({
    where: { slug, ...publicPostWhere(now) },
    select: {
      ...summarySelect,
      bodyFa: true,
      bodyEn: true,
      updatedAt: true,
    },
  });
}
