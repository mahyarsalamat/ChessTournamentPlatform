import type { Locale } from "@/lib/i18n/routing";

export type BlogLocalized = {
  title: string;
  body: string;
  isFallback: boolean;
};

/** A post is publicly visible only when published and its publish time has arrived. */
export function isBlogPostVisible(
  post: { status: "DRAFT" | "PUBLISHED"; publishedAt: Date },
  now: Date,
): boolean {
  return post.status === "PUBLISHED" && post.publishedAt.getTime() <= now.getTime();
}

/**
 * Picks the content for the active locale. English falls back to Persian when
 * the English title or body is missing and flags that fallback so the page can
 * show a small notice.
 */
export function localizeBlogPost(
  post: { titleFa: string; titleEn: string | null; bodyFa: string; bodyEn: string | null },
  locale: Locale,
): BlogLocalized {
  if (locale === "en") {
    const titleEn = post.titleEn?.trim() ?? "";
    const bodyEn = post.bodyEn?.trim() ?? "";
    return {
      title: titleEn.length > 0 ? titleEn : post.titleFa,
      body: bodyEn.length > 0 ? bodyEn : post.bodyFa,
      isFallback: titleEn.length === 0 || bodyEn.length === 0,
    };
  }
  return { title: post.titleFa, body: post.bodyFa, isFallback: false };
}
