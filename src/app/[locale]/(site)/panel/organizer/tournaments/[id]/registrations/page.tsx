import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { Pagination } from "@/components/panel/pagination";
import { RegistrationsTable } from "@/components/panel/registrations-table";
import { PanelDenied, PanelNotFound } from "@/components/panel/panel-states";
import { requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { formatToman } from "@/lib/money";
import { Link } from "@/lib/i18n/navigation";
import { formatNumber } from "@/lib/numbers";
import { PanelError } from "@/modules/panel/errors";
import { listPanelRegistrations, parseRegistrationFilters } from "@/modules/panel/registrations";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("registrations.title") };
}

export default async function OrganizerRegistrationsPage({ params, searchParams }: PageProps) {
  const locale = await getLocale();
  const user = await requireRole("ORGANIZER", `/${locale}/panel/organizer`);
  const { id } = await params;
  const raw = await searchParams;
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);
  const filters = parseRegistrationFilters(raw);

  let data;
  try {
    data = await listPanelRegistrations(user, id, filters);
  } catch (error) {
    if (error instanceof PanelError) {
      if (error.code === "forbidden") return <PanelDenied />;
      if (error.code === "notFound") return <PanelNotFound />;
    }
    throw error;
  }

  const preserved: Record<string, string> = {};
  if (filters.sectionId) preserved.section = filters.sectionId;
  if (filters.status) preserved.status = filters.status;
  if (filters.q) preserved.q = filters.q;

  const totals = [
    { label: t("registrations.confirmedCount"), value: formatNumber(data.totals.confirmedCount, locale) },
    { label: t("registrations.seatsLeft"), value: formatNumber(data.totals.seatsLeft, locale) },
    { label: t("registrations.grossEntryFees"), value: formatToman(data.totals.grossEntryFees, locale) },
    { label: t("registrations.organizerShare"), value: formatToman(data.totals.organizerShare, locale) },
  ];

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <Link href="/panel/organizer" className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline">
          <ArrowRight size={17} className="rtl:-scale-x-100" aria-hidden />
          {t("registrations.back")}
        </Link>
        <h1 className="mt-1 text-2xl font-bold">{t("registrations.title")}</h1>
        <p className="mt-1 text-sm font-bold text-muted-foreground">{data.tournament.titleFa}</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals.map((total) => (
          <div key={total.label} className="rounded-xl border bg-card p-4 shadow-sm">
            <dt className="text-xs font-bold text-muted-foreground">{total.label}</dt>
            <dd className="mt-1 text-lg font-bold">{total.value}</dd>
          </div>
        ))}
      </dl>

      <RegistrationsTable
        tournamentId={id}
        rows={data.items.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))}
        sections={data.tournament.sections}
        filters={{ sectionId: filters.sectionId, status: filters.status, q: filters.q }}
        locale={locale}
        calendar={calendar}
        basePath={`/${locale}/panel/organizer/tournaments/${id}/registrations`}
      />

      <Pagination
        page={data.page}
        totalPages={data.totalPages}
        basePath={`/${locale}/panel/organizer/tournaments/${id}/registrations`}
        params={preserved}
        locale={locale}
      />
    </div>
  );
}
