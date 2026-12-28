import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { AdminBlogForm, type AdminBlogFormValues } from "@/components/panel/admin-blog-form";
import { PanelDenied } from "@/components/panel/panel-states";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { Link } from "@/lib/i18n/navigation";
import { isoToTehranDateTimeInput } from "@/lib/tehran-time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("blogAdmin.createTitle") };
}

export default async function NewBlogPostPage() {
  const locale = await getLocale();
  try {
    await requireRole("ADMIN", `/${locale}/panel/admin/blog/new`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const t = await getTranslations("panel");
  const initial: AdminBlogFormValues = {
    slug: "",
    titleFa: "",
    titleEn: "",
    excerpt: "",
    bodyFa: "",
    bodyEn: "",
    category: "NEWS",
    status: "DRAFT",
    publishedAt: isoToTehranDateTimeInput(new Date()),
  };

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <Link
          href="/panel/admin/blog"
          className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
        >
          <ArrowLeft size={17} className="rtl:-scale-x-100" aria-hidden />
          {t("blogAdmin.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t("blogAdmin.createTitle")}</h1>
      </div>
      <AdminBlogForm mode="create" postId={null} initial={initial} initialCover={null} locale={locale} />
    </div>
  );
}
