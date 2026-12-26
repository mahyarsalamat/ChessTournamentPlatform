import { PlusCircle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { Pagination } from "@/components/panel/pagination";
import { getCalendar } from "@/lib/calendar";
import { requireRole } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates";
import { Link } from "@/lib/i18n/navigation";
import { formatNumber } from "@/lib/numbers";
import { PanelError } from "@/modules/panel/errors";
import { listMyTournaments } from "@/modules/panel/tournaments";
import { PanelDenied } from "@/components/panel/panel-states";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("organizer.title") };
}

export default async function OrganizerTournamentsPage({ searchParams }: PageProps) {
  const locale = await getLocale();
  const user = await requireRole("ORGANIZER", `/${locale}/panel/organizer`);
  const params = await searchParams;
  const pageText = Array.isArray(params.page) ? params.page[0] : params.page;
  const page = pageText && /^\d+$/.test(pageText) ? Number(pageText) : 1;
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);

  let data;
  try {
    data = await listMyTournaments(user, page);
  } catch (error) {
    if (error instanceof PanelError && error.code === "organizerNotFound") return <PanelDenied />;
    throw error;
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("organizer.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("organizer.subtitle")}</p>
        </div>
        <Link href="/panel/organizer/tournaments/new" className="action">
          <PlusCircle size={18} aria-hidden />
          {t("organizer.newTournament")}
        </Link>
      </div>

      {data.items.length === 0 ? (
        <div className="rounded-xl border bg-card px-4 py-12 text-center shadow-sm">
          <h2 className="text-lg font-bold">{t("organizer.emptyTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("organizer.emptyText")}</p>
          <Link href="/panel/organizer/tournaments/new" className="action mt-5">
            <PlusCircle size={18} aria-hidden />
            {t("organizer.newTournament")}
          </Link>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
            <table className="w-full min-w-[42rem] text-start text-sm">
              <thead>
                <tr className="border-b bg-soft/60 text-muted-foreground">
                  <th scope="col" className="px-3 py-3 font-bold">{t("admin.tournament")}</th>
                  <th scope="col" className="px-3 py-3 font-bold">{t("registrations.status")}</th>
                  <th scope="col" className="px-3 py-3 font-bold">{t("organizer.startsAt")}</th>
                  <th scope="col" className="px-3 py-3 font-bold">{t("organizer.registrations")}</th>
                  <th scope="col" className="px-3 py-3 font-bold">{t("organizer.seatsLeft")}</th>
                  <th scope="col" className="px-3 py-3 font-bold">{t("actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id} className="border-b last:border-b-0">
                    <td className="px-3 py-3 font-bold">{locale === "fa" ? item.titleFa : (item.titleEn ?? item.titleFa)}</td>
                    <td className="px-3 py-3">
                      <span className="inline-flex rounded-full bg-soft px-2 py-0.5 text-xs font-bold text-primary">
                        {t(`status.${item.status}` as "status.DRAFT")}
                      </span>
                    </td>
                    <td className="px-3 py-3">{formatDateTime(item.startsAt, locale, calendar)}</td>
                    <td className="px-3 py-3">{formatNumber(item.confirmedCount, locale)}</td>
                    <td className="px-3 py-3">{formatNumber(item.seatsLeft, locale)}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Link href={`/panel/organizer/tournaments/${item.id}/edit`} className="action-outline min-h-11 px-3 text-xs">
                          {t("organizer.edit")}
                        </Link>
                        <Link href={`/panel/organizer/tournaments/${item.id}/registrations`} className="action-outline min-h-11 px-3 text-xs">
                          {t("organizer.registrations")}
                        </Link>
                        {item.status === "PUBLISHED" && (
                          <Link href={`/tournaments/${item.slug}`} className="action-outline min-h-11 px-3 text-xs">
                            {t("organizer.viewPublic")}
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} basePath={`/${locale}/panel/organizer`} params={{}} locale={locale} />
        </>
      )}
    </div>
  );
}
