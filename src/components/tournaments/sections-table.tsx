import { useTranslations } from "next-intl";
import type { Locale } from "@/lib/i18n/routing";
import { formatToman } from "@/lib/money";
import { formatNumber } from "@/lib/numbers";
import { cn } from "@/lib/utils";
import type { TournamentSectionData } from "@/modules/tournaments/service";
import { localizedText } from "@/modules/tournaments/localize";
import { AudienceChips } from "./badges";

export function SectionsTable({
  sections,
  locale,
}: {
  sections: readonly TournamentSectionData[];
  locale: Locale;
}) {
  const t = useTranslations("tournaments");
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm">
      <header className="space-y-1 border-b px-4 py-4 sm:px-5">
        <h2 className="text-lg font-bold">{t("detail.sectionsTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("detail.sectionsHint")}</p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-background/60 text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 text-start font-bold">
                {t("detail.sectionColumn")}
              </th>
              <th scope="col" className="px-4 py-2.5 text-start font-bold">
                {t("detail.capacityColumn")}
              </th>
              <th scope="col" className="px-4 py-2.5 text-start font-bold">
                {t("detail.eligibilityColumn")}
              </th>
              <th scope="col" className="px-4 py-2.5 text-start font-bold">
                {t("detail.feesColumn")}
              </th>
            </tr>
          </thead>
          <tbody>
            {sections.map((section) => {
              const seatsLabel = section.seats.isFull
                ? t("card.fullSeats")
                : t("detail.seatsOf", {
                    left: formatNumber(section.seats.left, locale),
                    capacity: formatNumber(section.seats.capacity, locale),
                  });
              return (
                <tr key={section.id} className="border-b align-top last:border-b-0">
                  <th scope="row" className="px-4 py-3.5 text-start font-bold">
                    {localizedText(locale, section.nameFa, section.nameEn)}
                  </th>
                  <td className="px-4 py-3.5">
                    <p className="font-bold">{seatsLabel}</p>
                    <div
                      role="progressbar"
                      aria-label={seatsLabel}
                      aria-valuemin={0}
                      aria-valuemax={section.seats.capacity}
                      aria-valuenow={section.seats.taken}
                      className="mt-2 h-1.5 w-28 max-w-full overflow-hidden rounded-full bg-soft"
                    >
                      <div
                        className={cn(
                          "h-full rounded-full",
                          section.seats.isFull ? "bg-highlight" : "bg-primary",
                        )}
                        style={{ width: `${section.seats.fillPercent}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    {section.eligibility.length > 0 ? (
                      <AudienceChips labels={section.eligibility} locale={locale} />
                    ) : (
                      <span className="text-muted-foreground">{t("detail.eligibilityOpen")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <ul className="space-y-2">
                      {section.feeRules.map((rule) => (
                        <li key={rule.id}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{localizedText(locale, rule.labelFa, rule.labelEn)}</span>
                            {rule.isDefault && (
                              <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-bold text-primary">
                                {t("detail.defaultFee")}
                              </span>
                            )}
                            {rule.hostCityOnly && (
                              <span className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">
                                {t("detail.hostCityFee")}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-bold text-primary">
                            {formatToman(rule.amountToman, locale)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
