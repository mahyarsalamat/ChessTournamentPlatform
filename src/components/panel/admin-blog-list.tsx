"use client";

import { ExternalLink, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/toast";
import type { Calendar } from "@/lib/dates";
import { formatDateTime } from "@/lib/dates";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import type { BlogCategoryValue, BlogStatusValue } from "@/modules/blog/schemas";
import { ConfirmButton } from "./confirm-button";
import { panelFetch } from "./panel-api";

export type AdminBlogRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  category: BlogCategoryValue;
  status: BlogStatusValue;
  publishedAt: string;
  updatedAt: string;
  isLive: boolean;
};

const STATUS_STYLES: Record<BlogStatusValue, string> = {
  PUBLISHED: "border-primary/25 bg-soft text-primary",
  DRAFT: "border-border bg-background text-muted-foreground",
};

export function AdminBlogList({
  rows,
  locale,
  calendar,
}: {
  rows: AdminBlogRow[];
  locale: Locale;
  calendar: Calendar;
}) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();

  async function remove(id: string) {
    const result = await panelFetch(`/api/panel/admin/blog/${id}`, { method: "DELETE" });
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
      return;
    }
    const code = result.issues?.[0]?.code ?? result.error;
    toast({
      tone: "error",
      title: code === "notFound" ? t("errors.notFound") : t("saveFailed"),
    });
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-dashed bg-card px-5 py-10 text-center text-sm text-muted-foreground">
        {t("blogAdmin.empty")}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
      <table className="w-full min-w-[52rem] text-start text-sm">
        <thead>
          <tr className="border-b bg-soft/60 text-muted-foreground">
            <th scope="col" className="px-3 py-3 font-bold">{t("blogAdmin.titleFa")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("blogAdmin.slug")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("blogAdmin.category")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("blogAdmin.status")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("blogAdmin.publishedAt")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("blogAdmin.updatedAt")}</th>
            <th scope="col" className="px-3 py-3 font-bold">
              <span className="sr-only">{t("admin.filter")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const en = row.titleEn?.trim();
            const title = locale === "en" && en ? en : row.titleFa;
            return (
              <tr key={row.id} className="border-b align-top last:border-b-0">
                <td className="max-w-64 px-3 py-3">
                  <span className="block font-bold leading-6">{title}</span>
                  {en && locale !== "en" && (
                    <span className="block text-xs text-muted-foreground" dir="ltr">
                      {en}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 font-mono text-xs" dir="ltr">
                  {row.slug}
                </td>
                <td className="px-3 py-3">
                  {t(`blogAdmin.categories.${row.category}`)}
                </td>
                <td className="px-3 py-3">
                  <span
                    className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[row.status]}`}
                  >
                    {t(`blogAdmin.statuses.${row.status}`)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-xs">
                  {formatDateTime(new Date(row.publishedAt), locale, calendar)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">
                  {formatDateTime(new Date(row.updatedAt), locale, calendar)}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Link
                      href={`/panel/admin/blog/${row.id}`}
                      className="action-outline min-h-11 px-3 text-xs"
                    >
                      <Pencil size={15} aria-hidden />
                      {t("blogAdmin.editTitle")}
                    </Link>
                    {row.isLive && (
                      <Link
                        href={`/blog/${row.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="action-outline min-h-11 px-3 text-xs"
                      >
                        <ExternalLink size={15} aria-hidden />
                        {t("blogAdmin.viewPublic")}
                      </Link>
                    )}
                    <ConfirmButton
                      label={t("blogAdmin.delete")}
                      message={t("blogAdmin.deleteConfirm")}
                      className="min-h-11 px-3 text-xs text-red-700 dark:text-red-400"
                      onConfirm={() => remove(row.id)}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
