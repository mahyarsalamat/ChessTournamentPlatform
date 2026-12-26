import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { AdminTournamentsTable } from "@/components/panel/admin-tables";
import { Pagination } from "@/components/panel/pagination";
import { PanelDenied } from "@/components/panel/panel-states";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { PanelError } from "@/modules/panel/errors";
import { listAdminTournaments } from "@/modules/panel/admin";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("admin.tournamentsTitle") };
}

export default async function AdminTournamentsPage({ searchParams }: PageProps) {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/tournaments`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const raw = await searchParams;
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);
  const qText = (Array.isArray(raw.q) ? raw.q[0] : raw.q) ?? "";
  const pageText = (Array.isArray(raw.page) ? raw.page[0] : raw.page) ?? "";
  const page = /^\d+$/.test(pageText) ? Number(pageText) : 1;

  let data;
  try {
    data = await listAdminTournaments(user, page, qText.trim());
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }

  return (
    <div className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold">{t("admin.tournamentsTitle")}</h1>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <div className="min-w-52 flex-1">
          <label htmlFor="admin-tournament-q" className="field-label">{t("search")}</label>
          <input id="admin-tournament-q" name="q" defaultValue={qText} placeholder={t("searchPlaceholder")} className="field" />
        </div>
        <button type="submit" className="action-outline">{t("search")}</button>
      </form>
      <AdminTournamentsTable
        tournaments={data.items.map((item) => ({
          ...item,
          startsAt: item.startsAt.toISOString(),
          confirmedCount: item._count.registrations,
        }))}
        locale={locale}
        calendar={calendar}
      />
      <Pagination
        page={data.page}
        totalPages={data.totalPages}
        basePath={`/${locale}/panel/admin/tournaments`}
        params={qText ? { q: qText } : {}}
        locale={locale}
      />
    </div>
  );
}
