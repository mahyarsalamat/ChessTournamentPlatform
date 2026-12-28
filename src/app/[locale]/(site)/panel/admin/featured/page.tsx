import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AdminFeaturedManager } from "@/components/panel/admin-featured-manager";
import { PanelDenied } from "@/components/panel/panel-states";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { isoToTehranDateTimeInput } from "@/lib/tehran-time";
import { listAdminFeaturedItems } from "@/modules/featured/service";
import { PanelError } from "@/modules/panel/errors";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("featured.title") };
}

const SEVEN_DAYS_MS = 7 * 86_400_000;

export default async function AdminFeaturedPage() {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/featured`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const t = await getTranslations("panel");
  const calendar = await getCalendar(locale);
  const now = new Date();

  let data;
  try {
    data = await listAdminFeaturedItems(user, now);
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("featured.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("featured.subtitle")}</p>
      </div>
      <AdminFeaturedManager
        items={data.items.map((item) => ({
          id: item.id,
          kind: item.kind,
          startsAt: item.startsAt.toISOString(),
          endsAt: item.endsAt.toISOString(),
          sortOrder: item.sortOrder,
          clicks: item.clicks,
          status: item.status,
          tournament: {
            ...item.tournament,
            startsAt: item.tournament.startsAt.toISOString(),
            endsAt: item.tournament.endsAt.toISOString(),
          },
        }))}
        tournaments={data.tournaments.map((tournament) => ({
          id: tournament.id,
          titleFa: tournament.titleFa,
          titleEn: tournament.titleEn,
          startsAt: tournament.startsAt.toISOString(),
        }))}
        defaultStartsAt={isoToTehranDateTimeInput(now)}
        defaultEndsAt={isoToTehranDateTimeInput(new Date(now.getTime() + SEVEN_DAYS_MS))}
        locale={locale}
        calendar={calendar}
      />
    </div>
  );
}
