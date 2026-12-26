import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { AdminRegistrationsTable } from "@/components/panel/admin-tables";
import { Pagination } from "@/components/panel/pagination";
import { PanelDenied } from "@/components/panel/panel-states";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { PanelError } from "@/modules/panel/errors";
import { listAdminRegistrations, parseAdminRegistrationFilters } from "@/modules/panel/admin";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("admin.registrationsTitle") };
}

const STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "CANCELED", "EXPIRED"] as const;

export default async function AdminRegistrationsPage({ searchParams }: PageProps) {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/registrations`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const raw = await searchParams;
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);
  const filters = parseAdminRegistrationFilters(raw);

  let data;
  try {
    data = await listAdminRegistrations(user, filters);
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }

  const preserved: Record<string, string> = {};
  if (filters.q) preserved.q = filters.q;
  if (filters.status) preserved.status = filters.status;
  if (filters.organizerId) preserved.organizer = filters.organizerId;

  return (
    <div className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold">{t("admin.registrationsTitle")}</h1>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <div className="min-w-44 flex-1">
          <label htmlFor="admin-reg-q" className="field-label">{t("search")}</label>
          <input id="admin-reg-q" name="q" defaultValue={filters.q} placeholder={t("searchPlaceholder")} className="field" />
        </div>
        <div>
          <label htmlFor="admin-reg-status" className="field-label">{t("registrations.status")}</label>
          <select id="admin-reg-status" name="status" defaultValue={filters.status ?? ""} className="field">
            <option value="">{t("registrations.allStatuses")}</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>{t(`status.${status}` as "status.CONFIRMED")}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="admin-reg-organizer" className="field-label">{t("admin.organizer")}</label>
          <select id="admin-reg-organizer" name="organizer" defaultValue={filters.organizerId ?? ""} className="field">
            <option value="">{t("admin.allOrganizers")}</option>
            {data.organizers.map((organizer) => (
              <option key={organizer.id} value={organizer.id}>{organizer.nameFa}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="action-outline">{t("admin.filter")}</button>
      </form>
      <AdminRegistrationsTable
        registrations={data.items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() }))}
        locale={locale}
        calendar={calendar}
      />
      <Pagination
        page={data.page}
        totalPages={data.totalPages}
        basePath={`/${locale}/panel/admin/registrations`}
        params={preserved}
        locale={locale}
      />
    </div>
  );
}
