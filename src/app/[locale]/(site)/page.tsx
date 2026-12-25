import { CalendarDays, ChessRook } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Placeholder } from "@/components/placeholder";
import { getCalendar } from "@/lib/calendar";
import { formatDate } from "@/lib/dates";

export default async function Home() {
  const t = await getTranslations("home");
  const locale = await getLocale();
  const calendar = await getCalendar(locale);
  const today = new Date();

  return (
    <Placeholder title={t("title")} icon={ChessRook}>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-md bg-background px-4 py-4 sm:justify-between">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays size={18} className="text-primary" aria-hidden />{t("today")}
        </span>
        <time dateTime={today.toISOString()} className="font-bold text-primary" aria-live="polite">
          {formatDate(today, locale, calendar)}
        </time>
      </div>
    </Placeholder>
  );
}
