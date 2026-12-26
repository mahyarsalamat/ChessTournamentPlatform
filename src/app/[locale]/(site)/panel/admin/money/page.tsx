import { Download } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { WalletAdjustmentForm } from "@/components/panel/admin-tables";
import { Pagination } from "@/components/panel/pagination";
import { PanelDenied } from "@/components/panel/panel-states";
import { prisma } from "@/lib/db";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { formatDateTime } from "@/lib/dates";
import { formatToman } from "@/lib/money";
import { formatNumber } from "@/lib/numbers";
import { PanelError } from "@/modules/panel/errors";
import { getMoneyReport, parseMoneyFilters } from "@/modules/panel/admin";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("admin.moneyTitle") };
}

export default async function AdminMoneyPage({ searchParams }: PageProps) {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/money`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const raw = await searchParams;
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);
  const filters = parseMoneyFilters(raw);
  const fromText = (Array.isArray(raw.from) ? raw.from[0] : raw.from) ?? "";
  const toText = (Array.isArray(raw.to) ? raw.to[0] : raw.to) ?? "";

  let data;
  try {
    data = await getMoneyReport(user, filters);
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }
  const users = await prisma.user.findMany({
    orderBy: { username: "asc" },
    take: 200,
    select: { id: true, username: true },
  });

  const preserved: Record<string, string> = {};
  if (fromText) preserved.from = fromText;
  if (toText) preserved.to = toText;
  if (filters.organizerId) preserved.organizer = filters.organizerId;
  const exportParams = new URLSearchParams(preserved);
  exportParams.set("locale", locale);

  const totals = [
    { label: t("admin.grossTotal"), value: formatToman(data.totals.grossToman, locale) },
    { label: t("admin.commissionTotal"), value: formatToman(data.totals.commissionToman, locale) },
    { label: t("admin.payoutTotal"), value: formatToman(data.totals.organizerShareToman, locale) },
    { label: t("admin.entriesCount"), value: formatNumber(data.totals.count, locale) },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("admin.moneyTitle")}</h1>
        <a href={`/api/panel/admin/money/export?${exportParams.toString()}`} className="action-outline">
          <Download size={17} aria-hidden />
          {t("admin.exportCsv")}
        </a>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals.map((total) => (
          <div key={total.label} className="rounded-xl border bg-card p-4 shadow-sm">
            <dt className="text-xs font-bold text-muted-foreground">{total.label}</dt>
            <dd className="mt-1 text-lg font-bold">{total.value}</dd>
          </div>
        ))}
      </dl>

      <form method="get" className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-4 shadow-sm">
        <div>
          <label htmlFor="money-from" className="field-label">{t("admin.from")}</label>
          <input id="money-from" type="date" name="from" dir="ltr" defaultValue={fromText} className="field" />
        </div>
        <div>
          <label htmlFor="money-to" className="field-label">{t("admin.to")}</label>
          <input id="money-to" type="date" name="to" dir="ltr" defaultValue={toText} className="field" />
        </div>
        <div className="min-w-44 flex-1">
          <label htmlFor="money-organizer" className="field-label">{t("admin.organizer")}</label>
          <select id="money-organizer" name="organizer" defaultValue={filters.organizerId ?? ""} className="field">
            <option value="">{t("admin.allOrganizers")}</option>
            {data.organizers.map((organizer) => (
              <option key={organizer.id} value={organizer.id}>{organizer.nameFa}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="action-outline">{t("admin.filter")}</button>
      </form>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
        <table className="w-full min-w-[52rem] text-start text-sm">
          <thead>
            <tr className="border-b bg-soft/60 text-muted-foreground">
              <th scope="col" className="px-3 py-3 font-bold">{t("registrations.date")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("admin.organizer")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("admin.tournament")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("admin.username")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("admin.grossTotal")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("admin.commissionPercent")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("admin.commissionTotal")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("admin.payoutTotal")}</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((entry) => (
              <tr key={entry.id} className="border-b last:border-b-0">
                <td className="px-3 py-3">{formatDateTime(entry.createdAt, locale, calendar)}</td>
                <td className="px-3 py-3">{entry.registration.tournament.organizer.nameFa}</td>
                <td className="px-3 py-3 font-bold">{entry.registration.tournament.titleFa}</td>
                <td className="px-3 py-3" dir="ltr">{entry.registration.user.username}</td>
                <td className="px-3 py-3">{formatToman(entry.grossToman, locale)}</td>
                <td className="px-3 py-3">{formatNumber(entry.commissionPercent, locale)}%</td>
                <td className="px-3 py-3">{formatToman(entry.commissionToman, locale)}</td>
                <td className="px-3 py-3">{formatToman(entry.organizerShareToman, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.items.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}
      </div>
      <Pagination page={data.page} totalPages={data.totalPages} basePath={`/${locale}/panel/admin/money`} params={preserved} locale={locale} />

      <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-5" aria-labelledby="wallet-adjustment-title">
        <h2 id="wallet-adjustment-title" className="text-lg font-bold">{t("admin.adjustmentTitle")}</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">{t("admin.adjustmentHint")}</p>
        <WalletAdjustmentForm users={users} />
      </section>

      <section aria-labelledby="audit-title" className="space-y-3">
        <h2 id="audit-title" className="text-lg font-bold">{t("admin.auditTitle")}</h2>
        <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
          <table className="w-full min-w-[44rem] text-start text-sm">
            <thead>
              <tr className="border-b bg-soft/60 text-muted-foreground">
                <th scope="col" className="px-3 py-3 font-bold">{t("admin.auditDate")}</th>
                <th scope="col" className="px-3 py-3 font-bold">{t("admin.auditAction")}</th>
                <th scope="col" className="px-3 py-3 font-bold">{t("admin.auditActor")}</th>
                <th scope="col" className="px-3 py-3 font-bold">{t("admin.auditEntity")}</th>
              </tr>
            </thead>
            <tbody>
              {data.auditLogs.map((log) => (
                <tr key={log.id} className="border-b last:border-b-0">
                  <td className="px-3 py-3">{formatDateTime(log.createdAt, locale, calendar)}</td>
                  <td className="px-3 py-3 font-bold" dir="ltr">{log.action}</td>
                  <td className="px-3 py-3" dir="ltr">{log.actor?.username ?? "—"}</td>
                  <td className="px-3 py-3">
                    <span dir="ltr">{log.entity}</span>{" "}
                    <span className="text-xs text-muted-foreground" dir="ltr">{log.entityId.slice(0, 12)}…</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.auditLogs.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t("empty")}</p>}
        </div>
      </section>
    </div>
  );
}
