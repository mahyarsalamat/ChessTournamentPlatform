import { Coins, LayoutDashboard, ListOrdered, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { PanelDenied } from "@/components/panel/panel-states";
import { ResetDemoButton } from "@/components/panel/reset-demo-button";
import { isDemoResetEnabled } from "@/modules/admin/demo-reset-guard";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { Link } from "@/lib/i18n/navigation";
import { PanelError } from "@/modules/panel/errors";
import { getMoneyReport } from "@/modules/panel/admin";
import { formatToman } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("nav.adminMoney") };
}

export default async function AdminOverviewPage() {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const t = await getTranslations("panel");

  let report;
  try {
    report = await getMoneyReport(user, { from: null, to: null, organizerId: null, page: 1 });
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }

  const cards = [
    { href: "/panel/admin/users", label: t("nav.adminUsers"), icon: Users, hint: "" },
    { href: "/panel/admin/tournaments", label: t("nav.adminTournaments"), icon: ListOrdered, hint: "" },
    { href: "/panel/admin/registrations", label: t("nav.adminRegistrations"), icon: LayoutDashboard, hint: "" },
    { href: "/panel/admin/money", label: t("nav.adminMoney"), icon: Coins, hint: formatToman(report.totals.grossToman, locale) },
  ];

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("admin.overviewText")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.href} href={card.href} className="flex min-h-11 items-center gap-3 rounded-xl border bg-card p-4 shadow-sm hover:bg-soft">
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-soft text-primary">
                <Icon size={21} aria-hidden />
              </span>
              <span>
                <span className="block font-bold">{card.label}</span>
                {card.hint && <span className="block text-sm text-muted-foreground">{card.hint}</span>}
              </span>
            </Link>
          );
        })}
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <dt className="text-xs font-bold text-muted-foreground">{t("admin.grossTotal")}</dt>
          <dd className="mt-1 text-lg font-bold">{formatToman(report.totals.grossToman, locale)}</dd>
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <dt className="text-xs font-bold text-muted-foreground">{t("admin.commissionTotal")}</dt>
          <dd className="mt-1 text-lg font-bold">{formatToman(report.totals.commissionToman, locale)}</dd>
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <dt className="text-xs font-bold text-muted-foreground">{t("admin.payoutTotal")}</dt>
          <dd className="mt-1 text-lg font-bold">{formatToman(report.totals.organizerShareToman, locale)}</dd>
        </div>
      </dl>
      {isDemoResetEnabled() && (
        <section className="rounded-xl border border-red-200 bg-card p-4 shadow-sm dark:border-red-900" aria-labelledby="demo-reset-title">
          <h2 id="demo-reset-title" className="font-bold text-red-700 dark:text-red-400">
            {t("admin.resetDemo")}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("admin.resetWarning")}</p>
          <div className="mt-3">
            <ResetDemoButton />
          </div>
        </section>
      )}
    </div>
  );
}
