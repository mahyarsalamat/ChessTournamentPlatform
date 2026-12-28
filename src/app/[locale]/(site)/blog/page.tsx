import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Newspaper } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { BlogCard } from "@/components/blog/blog-card";
import { getCalendar } from "@/lib/calendar";
import { Link } from "@/lib/i18n/navigation";
import { formatNumber } from "@/lib/numbers";
import { SITE_NAME } from "@/lib/site";
import {
  BLOG_CATEGORIES,
  parseBlogListQuery,
  type BlogCategoryValue,
} from "@/modules/blog/schemas";
import { listPublicBlogPosts } from "@/modules/blog/service";

type BlogPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("blog");
  const title = t("meta.listTitle");
  const description = t("meta.listDescription");
  return {
    title,
    description,
    alternates: {
      languages: {
        fa: "/fa/blog",
        en: "/en/blog",
      },
    },
    openGraph: { title, description, type: "website", siteName: SITE_NAME },
  };
}

function blogHref(category: BlogCategoryValue | null, page: number): string {
  const params = new URLSearchParams();
  if (category) params.set("category", category.toLowerCase());
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/blog?${query}` : "/blog";
}

function pageNumbers(current: number, total: number): Array<number | "gap"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result: Array<number | "gap"> = [];
  let previous = 0;
  for (const page of sorted) {
    if (previous && page - previous > 1) result.push("gap");
    result.push(page);
    previous = page;
  }
  return result;
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const raw = await searchParams;
  const query = parseBlogListQuery(raw);
  const locale = await getLocale();
  const [t, calendar, result] = await Promise.all([
    getTranslations("blog"),
    getCalendar(locale),
    listPublicBlogPosts({ category: query.category, page: query.page, now: new Date() }),
  ]);
  const paginationPages = pageNumbers(result.page, result.totalPages);
  const filters: Array<BlogCategoryValue | null> = [null, ...BLOG_CATEGORIES];

  return (
    <div className="w-full min-w-0 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold sm:text-3xl">{t("list.title")}</h1>
          <p className="max-w-2xl text-muted-foreground">{t("list.subtitle")}</p>
        </div>
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {t("list.resultsCount", { count: result.total })}
        </p>
      </header>

      <nav aria-label={t("list.title")} className="flex flex-wrap items-center gap-2">
        {filters.map((category) => {
          const active = category === query.category;
          return (
            <Link
              key={category ?? "all"}
              href={blogHref(category, 1)}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "inline-flex min-h-11 items-center rounded-full border border-primary bg-primary px-4 text-sm font-bold text-primary-foreground"
                  : "inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-bold text-foreground hover:bg-soft hover:text-primary"
              }
            >
              {category ? t(`category.${category}`) : t("list.all")}
            </Link>
          );
        })}
      </nav>

      {result.items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border bg-card px-6 py-12 text-center shadow-sm">
          <span className="grid size-14 place-items-center rounded-xl bg-soft text-primary">
            <Newspaper size={28} aria-hidden />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold">{t("list.emptyTitle")}</h2>
            <p className="max-w-md text-sm text-muted-foreground">{t("list.emptyText")}</p>
          </div>
        </div>
      ) : (
        <ul className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {result.items.map((post) => (
            <li key={post.id} className="min-w-0">
              <BlogCard post={post} locale={locale} calendar={calendar} />
            </li>
          ))}
        </ul>
      )}

      {result.totalPages > 1 && (
        <nav
          aria-label={t("list.paginationLabel")}
          className="flex flex-wrap items-center justify-center gap-2 pt-2"
        >
          {result.page > 1 ? (
            <Link
              href={blogHref(query.category, result.page - 1)}
              className="action-outline min-h-11 px-3"
              rel="prev"
            >
              <ChevronLeft size={17} className="rtl:-scale-x-100" aria-hidden />
              {t("list.previousPage")}
            </Link>
          ) : (
            <span className="action-outline min-h-11 px-3 opacity-50" aria-disabled="true">
              <ChevronLeft size={17} className="rtl:-scale-x-100" aria-hidden />
              {t("list.previousPage")}
            </span>
          )}

          <ul className="flex flex-wrap items-center justify-center gap-1.5">
            {paginationPages.map((page, index) =>
              page === "gap" ? (
                <li key={`gap-${index}`} className="px-1 text-muted-foreground" aria-hidden>
                  …
                </li>
              ) : (
                <li key={page}>
                  <Link
                    href={blogHref(query.category, page)}
                    aria-label={t("list.pageNumber", { page: formatNumber(page, locale) })}
                    aria-current={page === result.page ? "page" : undefined}
                    className={
                      page === result.page
                        ? "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground"
                        : "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border bg-card px-3 text-sm font-bold hover:bg-soft hover:text-primary"
                    }
                  >
                    {formatNumber(page, locale)}
                  </Link>
                </li>
              ),
            )}
          </ul>

          {result.page < result.totalPages ? (
            <Link
              href={blogHref(query.category, result.page + 1)}
              className="action-outline min-h-11 px-3"
              rel="next"
            >
              {t("list.nextPage")}
              <ChevronRight size={17} className="rtl:-scale-x-100" aria-hidden />
            </Link>
          ) : (
            <span className="action-outline min-h-11 px-3 opacity-50" aria-disabled="true">
              {t("list.nextPage")}
              <ChevronRight size={17} className="rtl:-scale-x-100" aria-hidden />
            </span>
          )}
        </nav>
      )}
    </div>
  );
}
