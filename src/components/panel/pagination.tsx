import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { formatNumber } from "@/lib/numbers";
import type { Locale } from "@/lib/i18n/routing";

type PaginationProps = {
  page: number;
  totalPages: number;
  basePath: string;
  params: Record<string, string>;
  locale: Locale;
};

export async function Pagination({ page, totalPages, basePath, params, locale }: PaginationProps) {
  const t = await getTranslations("panel");
  if (totalPages <= 1) return null;
  const hrefFor = (target: number) => {
    const query = new URLSearchParams(params);
    if (target > 1) query.set("page", String(target));
    else query.delete("page");
    const text = query.toString();
    return text ? `${basePath}?${text}` : basePath;
  };
  return (
    <nav aria-label={t("pageOf", { page: formatNumber(page, locale), total: formatNumber(totalPages, locale) })} className="flex items-center justify-between gap-3">
      <Link
        href={hrefFor(page - 1)}
        aria-disabled={page <= 1}
        className={
          page <= 1
            ? "action-outline pointer-events-none opacity-50"
            : "action-outline"
        }
      >
        {t("previous")}
      </Link>
      <span className="text-sm text-muted-foreground">
        {t("pageOf", { page: formatNumber(page, locale), total: formatNumber(totalPages, locale) })}
      </span>
      <Link
        href={hrefFor(page + 1)}
        aria-disabled={page >= totalPages}
        className={
          page >= totalPages ? "action-outline pointer-events-none opacity-50" : "action-outline"
        }
      >
        {t("next")}
      </Link>
    </nav>
  );
}
