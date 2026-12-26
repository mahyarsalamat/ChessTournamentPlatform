import { BedDouble } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Locale } from "@/lib/i18n/routing";
import { formatToman } from "@/lib/money";
import { formatNumber } from "@/lib/numbers";
import type { DormTypeData } from "@/modules/tournaments/service";
import { localizedText } from "@/modules/tournaments/localize";

export function DormList({ dorms, locale }: { dorms: readonly DormTypeData[]; locale: Locale }) {
  const t = useTranslations("tournaments");
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
      <header className="space-y-1">
        <h2 className="text-lg font-bold">{t("detail.dormsTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("detail.dormsHint")}</p>
      </header>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {dorms.map((dorm) => (
          <li key={dorm.id} className="flex min-w-0 flex-col gap-2 rounded-lg border bg-background p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="flex min-w-0 items-center gap-2 font-bold">
                <BedDouble size={17} className="shrink-0 text-primary" aria-hidden />
                <span>{localizedText(locale, dorm.nameFa, dorm.nameEn)}</span>
              </h3>
              <span className="shrink-0 font-bold text-primary">{formatToman(dorm.priceToman, locale)}</span>
            </div>
            {locale === "fa" && dorm.descriptionFa && (
              <p className="text-sm text-muted-foreground">{dorm.descriptionFa}</p>
            )}
            <p className="mt-auto text-xs font-bold text-muted-foreground">
              {dorm.seats.isFull
                ? t("detail.dormFull")
                : t("detail.dormSeats", {
                    left: formatNumber(dorm.seats.left, locale),
                    capacity: formatNumber(dorm.seats.capacity, locale),
                  })}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
