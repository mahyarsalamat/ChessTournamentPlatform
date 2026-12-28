import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { FeaturedStrip } from "@/components/featured/featured-strip";
import { MobileFilters } from "@/components/tournaments/mobile-filters";
import { SortControl } from "@/components/tournaments/sort-control";
import { TournamentCard } from "@/components/tournaments/tournament-card";
import { TournamentsFilterPanel } from "@/components/tournaments/tournaments-filter-panel";
import { tehranDateIso } from "@/lib/age";
import { getCalendar } from "@/lib/calendar";
import { formatNumber } from "@/lib/numbers";
import { SITE_NAME } from "@/lib/site";
import { getFeaturedStrip } from "@/modules/featured/service";
import { localizedTournamentListHref } from "@/modules/tournaments/links";
import { getProvinceOptions } from "@/modules/profiles/queries";
import { parseTournamentListQuery } from "@/modules/tournaments/schemas";
import { listTournaments } from "@/modules/tournaments/service";

type TournamentsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tournaments");
  const title = t("meta.listTitle");
  const description = t("meta.listDescription");
  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: SITE_NAME },
  };
}

function pageNumbers(current: number, total: number): Array<number | "gap"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result: Array<number | "gap"> = [];
  let previous = 0;
  for (const page of sorted) {
    if (previous && page - previous > 1) result.push("gap");
    result.push(page);
    previous = page;
  }
  return result;
}

export default async function TournamentsPage({ searchParams }: TournamentsPageProps) {
  const params = await searchParams;
  const query = parseTournamentListQuery(params);
  const locale = await getLocale();
  const now = new Date();
  const [t, calendar, result, provinces, featured] = await Promise.all([
    getTranslations("tournaments"),
    getCalendar(locale),
    listTournaments(query),
    getProvinceOptions(),
    getFeaturedStrip(now),
  ]);
  const featuredKindByTournament = new Map(featured.map((item) => [item.tournament.id, item.kind]));
  const today = tehranDateIso();
  const paginationPages = pageNumbers(result.page, result.totalPages);
  const resetHref = localizedTournamentListHref(locale, {
    ...query,
    mode: null,
    timeControls: [],
    provinceId: null,
    cityId: null,
    from: null,
    to: null,
    audience: null,
    ratingMin: null,
    ratingMax: null,
    onlyWithFreeSeats: false,
    q: "",
    includePast: false,
    page: 1,
  });

  return (
    <div className="w-full min-w-0 space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("list.title")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("list.subtitle")}</p>
      </header>

      <FeaturedStrip items={featured} locale={locale} calendar={calendar} />

      <div className="grid min-w-0 gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
        <TournamentsFilterPanel provinces={provinces} calendar={calendar} locale={locale} today={today} />

        <section className="min-w-0 space-y-4" aria-labelledby="tournament-results-title">
          <h2 id="tournament-results-title" className="sr-only">
            {t("list.resultsCount", { count: result.total })}
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <MobileFilters provinces={provinces} calendar={calendar} locale={locale} today={today} />
              <SortControl />
            </div>
            <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
              {t("list.resultsCount", { count: result.total })}
            </p>
          </div>

          {result.items.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-xl border bg-card px-6 py-12 text-center shadow-sm">
              <span className="grid size-14 place-items-center rounded-xl bg-soft text-primary">
                <SearchX size={28} aria-hidden />
              </span>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold">{t("list.emptyTitle")}</h2>
                <p className="max-w-md text-sm text-muted-foreground">{t("list.emptyText")}</p>
              </div>
              <Link href={resetHref} className="action">
                {t("list.emptyReset")}
              </Link>
            </div>
          ) : (
            <ul className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {result.items.map((tournament) => (
                <li key={tournament.id} className="min-w-0">
                  <TournamentCard
                    tournament={tournament}
                    locale={locale}
                    calendar={calendar}
                    featuredKind={featuredKindByTournament.get(tournament.id)}
                  />
                </li>
              ))}
            </ul>
          )}

          {result.totalPages > 1 && (
            <nav aria-label={t("list.paginationLabel")} className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {result.page > 1 ? (
                <Link
                  href={localizedTournamentListHref(locale, query, { page: result.page - 1 })}
                  className="action-outline min-h-11 px-3"
                  rel="prev"
                >
                  <ChevronLeft size={17} className="rtl:-scale-x-100" aria-hidden />
                  {t("list.previousPage")}
                </Link>
              ) : (
                <span className="action-outline min-h-11 px-3 opacity-50" aria-disabled="true">
                  <ChevronLeft size={17} className="rtl:-scale-x-100" aria-hidden />
                  {t("list.previousPage")}
                </span>
              )}

              <ul className="flex flex-wrap items-center justify-center gap-1.5">
                {paginationPages.map((page, index) =>
                  page === "gap" ? (
                    <li key={`gap-${index}`} className="px-1 text-muted-foreground" aria-hidden>
                      …
                    </li>
                  ) : (
                    <li key={page}>
                      <Link
                        href={localizedTournamentListHref(locale, query, { page })}
                        aria-label={t("list.pageNumber", { page: formatNumber(page, locale) })}
                        aria-current={page === result.page ? "page" : undefined}
                        className={
                          page === result.page
                            ? "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground"
                            : "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border bg-card px-3 text-sm font-bold hover:bg-soft hover:text-primary"
                        }
                      >
                        {formatNumber(page, locale)}
                      </Link>
                    </li>
                  ),
                )}
              </ul>

              {result.page < result.totalPages ? (
                <Link
                  href={localizedTournamentListHref(locale, query, { page: result.page + 1 })}
                  className="action-outline min-h-11 px-3"
                  rel="next"
                >
                  {t("list.nextPage")}
                  <ChevronRight size={17} className="rtl:-scale-x-100" aria-hidden />
                </Link>
              ) : (
                <span className="action-outline min-h-11 px-3 opacity-50" aria-disabled="true">
                  {t("list.nextPage")}
                  <ChevronRight size={17} className="rtl:-scale-x-100" aria-hidden />
                </span>
              )}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
