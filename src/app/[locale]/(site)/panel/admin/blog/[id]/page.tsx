import type { Metadata } from "next";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { AdminBlogForm, type AdminBlogFormValues } from "@/components/panel/admin-blog-form";
import { PanelDenied, PanelNotFound } from "@/components/panel/panel-states";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { Link } from "@/lib/i18n/navigation";
import { isoToTehranDateTimeInput } from "@/lib/tehran-time";
import { getAdminBlogPost } from "@/modules/blog/admin";
import { PanelError } from "@/modules/panel/errors";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("blogAdmin.editTitle") };
}

export default async function EditBlogPostPage({ params }: PageProps) {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/blog`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const { id } = await params;
  let post;
  try {
    post = await getAdminBlogPost(user, id);
  } catch (error) {
    if (error instanceof PanelError) {
      if (error.code === "notFound") return <PanelNotFound />;
      return <PanelDenied />;
    }
    throw error;
  }
  const t = await getTranslations("panel");
  const now = new Date();
  const isLive = post.status === "PUBLISHED" && post.publishedAt.getTime() <= now.getTime();
  const initial: AdminBlogFormValues = {
    slug: post.slug,
    titleFa: post.titleFa,
    titleEn: post.titleEn ?? "",
    excerpt: post.excerpt,
    bodyFa: post.bodyFa,
    bodyEn: post.bodyEn ?? "",
    category: post.category,
    status: post.status,
    publishedAt: isoToTehranDateTimeInput(post.publishedAt),
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/panel/admin/blog"
            className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
          >
            <ArrowLeft size={17} className="rtl:-scale-x-100" aria-hidden />
            {t("blogAdmin.back")}
          </Link>
          <h1 className="mt-2 text-2xl font-bold">{t("blogAdmin.editTitle")}</h1>
        </div>
        {isLive && (
          <Link
            href={`/blog/${post.slug}`}
            target="_blank"
            rel="noreferrer"
            className="action-outline min-h-11 px-3 text-sm"
          >
            <ExternalLink size={16} aria-hidden />
            {t("blogAdmin.viewPublic")}
          </Link>
        )}
      </div>
      <AdminBlogForm
        key={`${post.id}-${post.updatedAt.toISOString()}`}
        mode="edit"
        postId={post.id}
        initial={initial}
        initialCover={post.coverFileId ? { id: post.coverFileId, originalName: null } : null}
        locale={locale}
      />
    </div>
  );
}
