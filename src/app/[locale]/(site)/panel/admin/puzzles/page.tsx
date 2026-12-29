import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AdminPuzzlesManager } from "@/components/panel/admin-puzzles-manager";
import { PanelDenied } from "@/components/panel/panel-states";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { listAdminPuzzles } from "@/modules/puzzles/service";
import { PanelError } from "@/modules/panel/errors";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("puzzles.title") };
}

export default async function AdminPuzzlesPage() {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/puzzles`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);
  const now = new Date();

  let data;
  try {
    data = await listAdminPuzzles(user, now);
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("puzzles.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("puzzles.subtitle")}</p>
      </div>
      <AdminPuzzlesManager
        items={data.items.map((item) => ({
          id: item.id,
          title: item.title,
          moveCount: item.moveCount,
          sortOrder: item.sortOrder,
          activeFrom: item.activeFrom.toISOString(),
          activeUntil: item.activeUntil ? item.activeUntil.toISOString() : null,
          status: item.status,
          solvedCount: item.solvedCount,
        }))}
        currentId={data.currentId}
        upcomingCount={data.upcomingCount}
        upcomingWarning={data.upcomingWarning}
        upcomingThreshold={data.upcomingThreshold}
        defaultDurationValue={data.settings.defaultDurationValue}
        defaultDurationUnit={data.settings.defaultDurationUnit}
        locale={locale}
        calendar={calendar}
      />
    </div>
  );
}
