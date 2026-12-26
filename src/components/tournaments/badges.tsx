import { Clock, Globe2, MapPin, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatNumber } from "@/lib/numbers";
import { cn } from "@/lib/utils";
import type { AudienceLabel } from "@/modules/tournaments/audience";
import type { ModeValue, TimeControlValue } from "@/modules/tournaments/schemas";
import type { Locale } from "@/lib/i18n/routing";

const chipClass = "inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold";

export function ModeBadge({ mode }: { mode: ModeValue }) {
  const t = useTranslations("tournaments");
  const Icon = mode === "online" ? Globe2 : MapPin;
  return (
    <span className={cn(chipClass, "border-transparent bg-soft text-primary")}>
      <Icon size={14} aria-hidden />
      {t(`mode.${mode}`)}
    </span>
  );
}

export function TimeControlBadge({ timeControl }: { timeControl: TimeControlValue }) {
  const t = useTranslations("tournaments");
  return (
    <span className={cn(chipClass, "border-primary/25 bg-card text-primary")}>
      <Clock size={14} aria-hidden />
      {t(`timeControl.${timeControl}`)}
    </span>
  );
}

export function AudienceChips({
  labels,
  locale,
  className,
}: {
  labels: readonly AudienceLabel[];
  locale: Locale;
  className?: string;
}) {
  const t = useTranslations("tournaments");
  if (labels.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label={t("filters.audience")}>
      {labels.map((label) => {
        let text: string;
        switch (label.kind) {
          case "women":
            text = t("audience.women");
            break;
          case "seniors":
            text = t("audience.seniors", { minAge: formatNumber(label.minAge, locale) });
            break;
          case "ageGroup":
            text = t("audience.ageGroup", { maxAge: formatNumber(label.maxAge, locale) });
            break;
          case "rating":
            if (label.min !== null && label.max !== null) {
              text = t("audience.ratingBoth", {
                min: formatNumber(label.min, locale),
                max: formatNumber(label.max, locale),
              });
            } else if (label.min !== null) {
              text = t("audience.ratingMinOnly", { min: formatNumber(label.min, locale) });
            } else {
              text = t("audience.ratingMaxOnly", { max: formatNumber(label.max ?? 0, locale) });
            }
            break;
        }
        return (
          <li key={label.kind} className={cn(chipClass, "border-border bg-background font-normal text-muted-foreground")}>
            <Users size={13} aria-hidden />
            <span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
