import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, Info } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { getCalendar } from "@/lib/calendar";
import { formatDate } from "@/lib/dates";
import { safeHttpUrl } from "@/lib/files";
import { Link } from "@/lib/i18n/navigation";
import { SITE_NAME } from "@/lib/site";
import { renderMarkdown } from "@/modules/blog/markdown";
import { localizeBlogPost } from "@/modules/blog/rules";
import { getPublicBlogPost } from "@/modules/blog/service";

type BlogDetailPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: BlogDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const post = await getPublicBlogPost(slug);
  if (!post) notFound();

  const localized = localizeBlogPost(post, locale);
  const appUrl = safeHttpUrl(process.env.APP_URL);
  const imageUrl = post.coverFileId
    ? appUrl
      ? new URL(`/api/files/${post.coverFileId}`, appUrl).toString()
      : `/api/files/${post.coverFileId}`
    : null;

  return {
    title: localized.title,
    description: post.excerpt,
    alternates: {
      languages: {
        fa: `/fa/blog/${slug}`,
        en: `/en/blog/${slug}`,
      },
    },
    openGraph: {
      title: localized.title,
      description: post.excerpt,
      type: "article",
      siteName: SITE_NAME,
      locale: locale === "fa" ? "fa_IR" : "en_US",
      publishedTime: post.publishedAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      images: imageUrl ? [{ url: imageUrl, alt: localized.title }] : undefined,
    },
  };
}

export default async function BlogDetailPage({ params }: BlogDetailPageProps) {
  const { slug } = await params;
  const locale = await getLocale();
  const [t, calendar, post] = await Promise.all([
    getTranslations("blog"),
    getCalendar(locale),
    getPublicBlogPost(slug),
  ]);
  if (!post) notFound();

  const localized = localizeBlogPost(post, locale);
  const html = renderMarkdown(localized.body);
  const contentDir = locale === "fa" ? "rtl" : "ltr";

  return (
    <article className="w-full min-w-0 space-y-6">
      <Link
        href="/blog"
        className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
      >
        <ArrowLeft size={17} className="rtl:-scale-x-100" aria-hidden />
        {t("detail.backToList")}
      </Link>

      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex min-h-7 items-center rounded-full border border-primary/25 bg-soft px-2.5 py-0.5 text-xs font-bold text-primary">
            {t(`category.${post.category}`)}
          </span>
          <time dateTime={post.publishedAt.toISOString()} className="text-muted-foreground">
            {t("detail.publishedOn", { date: formatDate(post.publishedAt, locale, calendar) })}
          </time>
        </div>
        <h1 className="text-2xl font-bold leading-tight sm:text-4xl" dir={contentDir} lang={locale}>
          {localized.title}
        </h1>
        <p className="max-w-3xl text-base leading-8 text-muted-foreground sm:text-lg">{post.excerpt}</p>
      </header>

      {post.coverFileId && (
        <div className="overflow-hidden rounded-xl border bg-soft">
          <Image
            src={`/api/files/${post.coverFileId}`}
            alt={localized.title}
            width={1200}
            height={675}
            unoptimized
            sizes="(max-width: 1024px) 100vw, 960px"
            className="max-h-[30rem] w-full object-cover"
          />
        </div>
      )}

      {localized.isFallback && (
        <p
          role="note"
          className="flex items-start gap-2 rounded-lg border border-highlight/60 bg-highlight/15 px-4 py-3 text-sm leading-7"
        >
          <Info size={18} className="mt-1 shrink-0 text-primary" aria-hidden />
          <span>{t("detail.fallbackNotice")}</span>
        </p>
      )}

      <div
        className="blog-prose max-w-3xl text-base"
        dir={contentDir}
        lang={locale}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </article>
  );
}
