import { describe, expect, it } from "vitest";
import { blogPostInputSchema, parseBlogListQuery } from "./schemas";

describe("parseBlogListQuery", () => {
  it("defaults to all categories on page 1", () => {
    expect(parseBlogListQuery({})).toEqual({ category: null, page: 1 });
  });

  it("parses categories case-insensitively and ignores unknown values", () => {
    expect(parseBlogListQuery({ category: "news" })).toEqual({ category: "NEWS", page: 1 });
    expect(parseBlogListQuery({ category: "Announcements", page: "3" })).toEqual({
      category: "ANNOUNCEMENTS",
      page: 3,
    });
    expect(parseBlogListQuery({ category: "other" })).toEqual({ category: null, page: 1 });
  });

  it("uses the first value of repeated params and normalizes bad pages", () => {
    expect(parseBlogListQuery({ category: ["news", "announcements"], page: ["2", "5"] })).toEqual({
      category: "NEWS",
      page: 2,
    });
    expect(parseBlogListQuery({ page: "0" })).toEqual({ category: null, page: 1 });
    expect(parseBlogListQuery({ page: "-4" })).toEqual({ category: null, page: 1 });
    expect(parseBlogListQuery({ page: "abc" })).toEqual({ category: null, page: 1 });
  });
});

describe("blog post input schema", () => {
  const valid = {
    slug: "spring-announcement",
    titleFa: "اطلاعیه",
    titleEn: "",
    excerpt: "خلاصه",
    bodyFa: "## متن",
    bodyEn: "",
    coverFileId: undefined,
    category: "ANNOUNCEMENTS",
    status: "PUBLISHED",
    publishedAt: "2026-12-29T10:00:00.000Z",
  };

  it("accepts valid input and normalizes blank optional fields to null", () => {
    const parsed = blogPostInputSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.titleEn).toBeNull();
      expect(parsed.data.bodyEn).toBeNull();
      expect(parsed.data.coverFileId).toBeNull();
    }
  });

  it("rejects non-latin or malformed slugs", () => {
    for (const slug of ["", "Spring", "two words", "trailing-", "a--b", "سلام"]) {
      expect(blogPostInputSchema.safeParse({ ...valid, slug }).success).toBe(false);
    }
  });

  it("requires Persian content and valid category, status and date", () => {
    expect(blogPostInputSchema.safeParse({ ...valid, titleFa: " " }).success).toBe(false);
    expect(blogPostInputSchema.safeParse({ ...valid, excerpt: "" }).success).toBe(false);
    expect(blogPostInputSchema.safeParse({ ...valid, bodyFa: "" }).success).toBe(false);
    expect(blogPostInputSchema.safeParse({ ...valid, category: "GUIDES" }).success).toBe(false);
    expect(blogPostInputSchema.safeParse({ ...valid, status: "ARCHIVED" }).success).toBe(false);
    expect(blogPostInputSchema.safeParse({ ...valid, publishedAt: "tomorrow" }).success).toBe(false);
  });
});
