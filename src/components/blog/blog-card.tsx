import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Calendar } from "@/lib/dates";
import { formatDate } from "@/lib/dates";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import type { BlogSummary } from "@/modules/blog/service";
import { localizedText } from "@/modules/tournaments/localize";

export type BlogCardPost = Pick<
  BlogSummary,
  "slug" | "titleFa" | "titleEn" | "excerpt" | "category" | "publishedAt" | "coverFileId"
>;

export function BlogCard({
  post,
  locale,
  calendar,
}: {
  post: BlogCardPost;
  locale: Locale;
  calendar: Calendar;
}) {
  const t = useTranslations("blog");
  const title = localizedText(locale, post.titleFa, post.titleEn);
  const href = `/blog/${post.slug}`;

  return (
    <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
      {post.coverFileId && (
        <Link href={href} tabIndex={-1} aria-hidden="true" className="block overflow-hidden border-b bg-soft">
          <Image
            src={`/api/files/${post.coverFileId}`}
            alt=""
            width={800}
            height={450}
            unoptimized
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 380px"
            className="h-44 w-full object-cover"
          />
        </Link>
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex min-h-7 items-center rounded-full border border-primary/25 bg-soft px-2.5 py-0.5 font-bold text-primary">
            {t(`category.${post.category}`)}
          </span>
          <time dateTime={post.publishedAt.toISOString()} className="text-muted-foreground">
            {formatDate(post.publishedAt, locale, calendar)}
          </time>
        </div>
        <h3 className="text-lg font-bold leading-7">
          <Link href={href} className="inline-block rounded-md py-1 hover:text-primary">
            {title}
          </Link>
        </h3>
        <p className="text-sm leading-7 text-muted-foreground">{post.excerpt}</p>
        <div className="mt-auto pt-1">
          <Link
            href={href}
            className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
          >
            {t("list.readMore")}
            <ArrowLeft size={16} className="rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}
