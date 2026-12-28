import { z } from "zod";

export const BLOG_CATEGORIES = ["NEWS", "ANNOUNCEMENTS"] as const;
export type BlogCategoryValue = (typeof BLOG_CATEGORIES)[number];

export const BLOG_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export type BlogStatusValue = (typeof BLOG_STATUSES)[number];

export const BLOG_PAGE_SIZE = 9;
export const HOME_BLOG_COUNT = 3;

export const blogCategorySchema = z.enum(BLOG_CATEGORIES);
export const blogStatusSchema = z.enum(BLOG_STATUSES);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length > 0 ? value : null))
    .nullable()
    .optional();

const dateTimeString = z
  .string()
  .trim()
  .min(1, "required")
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "invalidDateTime" });

export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const blogPostInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, "required")
    .max(80)
    .regex(BLOG_SLUG_PATTERN, { message: "invalidSlug" }),
  titleFa: z.string().trim().min(1, "required").max(200),
  titleEn: optionalText(200),
  excerpt: z.string().trim().min(1, "required").max(600),
  bodyFa: z.string().trim().min(1, "required").max(50_000),
  bodyEn: optionalText(50_000),
  coverFileId: z.string().trim().max(64).nullable().optional().transform((value) => value ?? null),
  category: blogCategorySchema,
  status: blogStatusSchema,
  publishedAt: dateTimeString,
});

export type BlogPostInput = z.infer<typeof blogPostInputSchema>;

export type BlogListQuery = { category: BlogCategoryValue | null; page: number };

/** Parses `/blog?category=news&page=2` style search params safely. */
export function parseBlogListQuery(raw: Record<string, string | string[] | undefined>): BlogListQuery {
  const first = (key: string) => {
    const value = raw[key];
    return ((Array.isArray(value) ? value[0] : value) ?? "").trim();
  };
  const categoryText = first("category").toUpperCase();
  const category = (BLOG_CATEGORIES as readonly string[]).includes(categoryText)
    ? (categoryText as BlogCategoryValue)
    : null;
  const pageText = first("page");
  const page = /^\d+$/.test(pageText) ? Math.max(1, Number(pageText)) : 1;
  return { category, page };
}
