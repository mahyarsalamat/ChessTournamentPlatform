import { Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Locale } from "@/lib/i18n/routing";
import { formatNumber } from "@/lib/numbers";
import { cn } from "@/lib/utils";
import type { TournamentResultData } from "@/modules/tournaments/service";

export function ResultsSection({
  results,
  locale,
}: {
  results: readonly TournamentResultData[];
  locale: Locale;
}) {
  const t = useTranslations("tournaments");
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm">
      <header className="space-y-1 border-b px-4 py-4 sm:px-5">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Trophy size={19} className="text-highlight-foreground dark:text-highlight" aria-hidden />
          {t("detail.resultsTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("detail.resultsHint")}</p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[360px] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-background/60 text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 text-start font-bold">
                {t("detail.rank")}
              </th>
              <th scope="col" className="px-4 py-2.5 text-start font-bold">
                {t("detail.player")}
              </th>
              <th scope="col" className="px-4 py-2.5 text-start font-bold">
                {t("detail.score")}
              </th>
            </tr>
          </thead>
          <tbody>
            {results.map((result) => (
              <tr key={result.rank} className="border-b align-middle last:border-b-0">
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      "inline-flex min-h-7 min-w-8 items-center justify-center rounded-full px-2 text-xs font-bold",
                      result.rank <= 3 ? "bg-highlight/25 text-highlight-foreground dark:text-highlight" : "bg-soft text-primary",
                    )}
                  >
                    {t("detail.rankValue", { rank: formatNumber(result.rank, locale) })}
                  </span>
                </td>
                <td className="px-4 py-3 font-bold">{result.playerName}</td>
                <td className="px-4 py-3 font-bold text-primary">{formatNumber(result.score, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
