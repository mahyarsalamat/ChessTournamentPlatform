import { Banknote, CalendarDays, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Calendar } from "@/lib/dates";
import { formatDate } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import { Link } from "@/lib/i18n/navigation";
import { formatToman } from "@/lib/money";
import { formatNumber } from "@/lib/numbers";
import type { TournamentCardData } from "@/modules/tournaments/service";
import type { FeaturedKindValue } from "@/modules/featured/rules";
import { FeaturedKindBadge } from "@/components/featured/featured-kind-badge";
import { localizedText } from "@/modules/tournaments/localize";
import { cn } from "@/lib/utils";
import { AudienceChips, ModeBadge, TimeControlBadge } from "./badges";

type TournamentCardProps = {
  tournament: TournamentCardData;
  locale: Locale;
  calendar: Calendar;
  /** Active featured label for this tournament, when it is in the featured strip. */
  featuredKind?: FeaturedKindValue;
};

export function TournamentCard({ tournament, locale, calendar, featuredKind }: TournamentCardProps) {
  const t = useTranslations("tournaments");
  const title = localizedText(locale, tournament.titleFa, tournament.titleEn);
  const start = formatDate(tournament.startsAt, locale, calendar);
  const end = formatDate(tournament.endsAt, locale, calendar);
  const dateText = start === end ? start : t("card.dateRange", { start, end });

  const cityName = tournament.city
    ? localizedText(locale, tournament.city.nameFa, tournament.city.nameEn)
    : null;
  const provinceName = tournament.city
    ? localizedText(locale, tournament.city.provinceNameFa, tournament.city.provinceNameEn)
    : null;
  const locationText = tournament.mode === "online" ? t("card.online") : (cityName ?? t("mode.in_person"));

  const feeText =
    tournament.lowestFeeToman === null
      ? t("card.feeUnknown")
      : t("card.from", { amount: formatToman(tournament.lowestFeeToman, locale) });

  const capacityLabel = t("card.capacityLabel", {
    capacity: formatNumber(tournament.seats.capacity, locale),
    taken: formatNumber(tournament.seats.taken, locale),
  });
  const seatsText = tournament.seats.isFull
    ? t("card.fullSeats")
    : t("card.seatsLeft", {
        left: formatNumber(tournament.seats.left, locale),
        capacity: formatNumber(tournament.seats.capacity, locale),
      });

  const showFull = tournament.seats.isFull && !tournament.isPast;
  const href = `/tournaments/${tournament.slug}`;

  return (
    <article className="flex h-full min-w-0 flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        {featuredKind && <FeaturedKindBadge kind={featuredKind} />}
        <TimeControlBadge timeControl={tournament.timeControl} />
        <ModeBadge mode={tournament.mode} />
        {tournament.isPast && (
          <span className="inline-flex min-h-7 items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-bold text-muted-foreground">
            {t("card.past")}
          </span>
        )}
      </div>

      <div className="min-w-0 space-y-2">
        <h3 className="text-lg font-bold leading-7">
          <Link href={href} className="inline-block rounded-md py-2 hover:text-primary">
            {title}
          </Link>
        </h3>
        <AudienceChips labels={tournament.audience} locale={locale} />
      </div>

      <div className="space-y-2 text-sm">
        <p className="flex items-start gap-2">
          <MapPin size={17} className="mt-0.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0">
            <span className="font-bold">{locationText}</span>
            {tournament.mode === "in_person" && provinceName && cityName !== provinceName && (
              <span className="text-muted-foreground"> · {provinceName}</span>
            )}
          </span>
        </p>
        <p className="flex items-start gap-2">
          <CalendarDays size={17} className="mt-0.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0">{dateText}</span>
        </p>
        <p className="flex items-start gap-2">
          <Banknote size={17} className="mt-0.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 font-bold">{feeText}</span>
        </p>
      </div>

      <div className="mt-auto space-y-3">
        <div className="space-y-1.5">
          <div
            role="progressbar"
            aria-label={capacityLabel}
            aria-valuemin={0}
            aria-valuemax={tournament.seats.capacity}
            aria-valuenow={tournament.seats.taken}
            aria-valuetext={seatsText}
            className="h-2 w-full overflow-hidden rounded-full bg-soft"
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width]",
                tournament.seats.isFull ? "bg-highlight" : "bg-primary",
              )}
              style={{ width: `${tournament.seats.fillPercent}%` }}
            />
          </div>
          <p className={cn("text-xs", tournament.seats.isFull ? "font-bold text-foreground" : "text-muted-foreground")}>
            {seatsText}
          </p>
        </div>

        <Link
          href={href}
          className={cn(
            "inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 text-sm font-bold",
            showFull
              ? "border bg-card text-foreground hover:bg-soft hover:text-primary"
              : "bg-primary text-primary-foreground hover:brightness-95",
          )}
        >
          {showFull ? t("card.full") : t("card.details")}
        </Link>
      </div>
    </article>
  );
}
