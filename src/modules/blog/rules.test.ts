import { describe, expect, it } from "vitest";
import { isBlogPostVisible, localizeBlogPost } from "./rules";

const now = new Date("2026-12-29T12:00:00.000Z");

describe("blog post visibility", () => {
  it("shows published posts whose publish time has arrived", () => {
    expect(isBlogPostVisible({ status: "PUBLISHED", publishedAt: new Date("2026-12-29T11:59:59.000Z") }, now)).toBe(true);
    expect(isBlogPostVisible({ status: "PUBLISHED", publishedAt: now }, now)).toBe(true);
  });

  it("hides drafts and future-scheduled posts", () => {
    expect(isBlogPostVisible({ status: "DRAFT", publishedAt: new Date("2026-12-28T12:00:00.000Z") }, now)).toBe(false);
    expect(isBlogPostVisible({ status: "PUBLISHED", publishedAt: new Date("2026-12-29T12:00:00.001Z") }, now)).toBe(false);
  });
});

describe("blog localization", () => {
  const bilingual = {
    titleFa: "عنوان فارسی",
    titleEn: "English title",
    bodyFa: "متن فارسی",
    bodyEn: "English body",
  };

  it("returns Persian content for fa with no fallback flag", () => {
    expect(localizeBlogPost(bilingual, "fa")).toEqual({
      title: "عنوان فارسی",
      body: "متن فارسی",
      isFallback: false,
    });
  });

  it("returns English content for en when both fields exist", () => {
    expect(localizeBlogPost(bilingual, "en")).toEqual({
      title: "English title",
      body: "English body",
      isFallback: false,
    });
  });

  it("falls back to Persian for en when English content is missing and flags it", () => {
    expect(localizeBlogPost({ ...bilingual, titleEn: null, bodyEn: null }, "en")).toEqual({
      title: "عنوان فارسی",
      body: "متن فارسی",
      isFallback: true,
    });
    expect(localizeBlogPost({ ...bilingual, titleEn: "  ", bodyEn: "" }, "en")).toEqual({
      title: "عنوان فارسی",
      body: "متن فارسی",
      isFallback: true,
    });
  });

  it("falls back per field while flagging partial translations", () => {
    expect(localizeBlogPost({ ...bilingual, titleEn: null }, "en")).toEqual({
      title: "عنوان فارسی",
      body: "English body",
      isFallback: true,
    });
    expect(localizeBlogPost({ ...bilingual, bodyEn: "  " }, "en")).toEqual({
      title: "English title",
      body: "متن فارسی",
      isFallback: true,
    });
  });
});
