import type { CSSProperties } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Calendar } from "@/lib/dates";
import { formatDate } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import type { FeaturedStripItem } from "@/modules/featured/service";
import { localizedText } from "@/modules/tournaments/localize";
import { TimeControlBadge } from "@/components/tournaments/badges";
import { FeaturedClickLink } from "./featured-click-link";
import { FeaturedKindBadge } from "./featured-kind-badge";

type FeaturedStripProps = {
  items: FeaturedStripItem[];
  locale: Locale;
  calendar: Calendar;
};

const kindCardStyles: Record<FeaturedStripItem["kind"], string> = {
  FEATURED: "hover:border-primary/50",
  PROMOTED: "border-highlight/70 hover:border-highlight",
  TOP_LEVEL: "border-primary/50 hover:border-primary",
};

function FeaturedCard({
  item,
  locale,
  calendar,
  clone,
}: {
  item: FeaturedStripItem;
  locale: Locale;
  calendar: Calendar;
  clone: boolean;
}) {
  const t = useTranslations("tournaments");
  const tournament = item.tournament;
  const title = localizedText(locale, tournament.titleFa, tournament.titleEn);
  const dateText = formatDate(tournament.startsAt, locale, calendar);
  const cityName = tournament.city
    ? localizedText(locale, tournament.city.nameFa, tournament.city.nameEn)
    : null;
  const locationText = tournament.mode === "online" ? t("card.online") : (cityName ?? t("mode.in_person"));

  return (
    <FeaturedClickLink
      itemId={item.id}
      href={`/tournaments/${tournament.slug}`}
      tabIndex={clone ? -1 : undefined}
      className={cn(
        "flex h-full min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm transition-colors",
        kindCardStyles[item.kind],
      )}
    >
      <span className="flex flex-wrap items-center gap-2">
        <FeaturedKindBadge kind={item.kind} />
        <TimeControlBadge timeControl={tournament.timeControl} />
      </span>
      <span className="block min-w-0 space-y-2">
        <span className="block text-base font-bold leading-7">{title}</span>
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays size={16} className="shrink-0 text-primary" aria-hidden />
          <span>{dateText}</span>
        </span>
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <MapPin size={16} className="shrink-0 text-primary" aria-hidden />
          <span>{locationText}</span>
        </span>
      </span>
    </FeaturedClickLink>
  );
}

/**
 * Public featured strip from PROJECT_BRIEF §10. On fine-pointer devices with
 * motion allowed it scrolls as a CSS-only marquee (duplicated group, paused on
 * hover/focus); on touch or with reduced motion it becomes a scroll-snap row.
 * The centered alternate `.featured-group-clone` is hidden in scroll mode.
 */
export function FeaturedStrip({ items, locale, calendar }: FeaturedStripProps) {
  const t = useTranslations("tournaments");
  if (items.length === 0) return null;

  const durationSeconds = Math.min(80, Math.max(32, items.length * 9));
  const trackStyle = { "--featured-duration": `${durationSeconds}s` } as CSSProperties;

  return (
    <section className="min-w-0 space-y-3" aria-labelledby="featured-strip-title">
      <h2 id="featured-strip-title" className="text-2xl font-bold">
        {t("featured.heading")}
      </h2>
      <div
        className="featured-viewport"
        role="region"
        aria-label={t("featured.ariaLabel")}
        tabIndex={0}
      >
        <div className="featured-track" style={trackStyle}>
          <ul className="featured-group">
            {items.map((item) => (
              <li key={item.id} className="featured-item">
                <FeaturedCard item={item} locale={locale} calendar={calendar} clone={false} />
              </li>
            ))}
          </ul>
          <ul className="featured-group featured-group-clone" aria-hidden="true">
            {items.map((item) => (
              <li key={`${item.id}-clone`} className="featured-item">
                <FeaturedCard item={item} locale={locale} calendar={calendar} clone />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
