import type { Metadata } from "next";
import { PlusCircle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { AdminBlogList } from "@/components/panel/admin-blog-list";
import { Pagination } from "@/components/panel/pagination";
import { PanelDenied } from "@/components/panel/panel-states";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { Link } from "@/lib/i18n/navigation";
import { listAdminBlogPosts } from "@/modules/blog/admin";
import { PanelError } from "@/modules/panel/errors";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("blogAdmin.title") };
}

export default async function AdminBlogPage({ searchParams }: PageProps) {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/blog`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const raw = await searchParams;
  const pageText = (Array.isArray(raw.page) ? raw.page[0] : raw.page) ?? "";
  const page = /^\d+$/.test(pageText) ? Number(pageText) : 1;
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);

  let data;
  try {
    data = await listAdminBlogPosts(user, page);
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }
  const now = new Date();

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("blogAdmin.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("blogAdmin.subtitle")}</p>
        </div>
        <Link href="/panel/admin/blog/new" className="action">
          <PlusCircle size={18} aria-hidden />
          {t("blogAdmin.newPost")}
        </Link>
      </div>
      <AdminBlogList
        rows={data.items.map((post) => ({
          id: post.id,
          slug: post.slug,
          titleFa: post.titleFa,
          titleEn: post.titleEn,
          category: post.category,
          status: post.status,
          publishedAt: post.publishedAt.toISOString(),
          updatedAt: post.updatedAt.toISOString(),
          isLive: post.status === "PUBLISHED" && post.publishedAt.getTime() <= now.getTime(),
        }))}
        locale={locale}
        calendar={calendar}
      />
      <Pagination
        page={data.page}
        totalPages={data.totalPages}
        basePath={`/${locale}/panel/admin/blog`}
        params={{}}
        locale={locale}
      />
    </div>
  );
}
