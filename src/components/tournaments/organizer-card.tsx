import { ChessKnight, Phone, Send, UserRound } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { Locale } from "@/lib/i18n/routing";
import { Link } from "@/lib/i18n/navigation";
import type { OrganizerSummary } from "@/modules/tournaments/service";
import { localizedText } from "@/modules/tournaments/localize";

export function OrganizerAvatar({
  organizer,
  locale,
  size = 64,
}: {
  organizer: Pick<OrganizerSummary, "logo" | "nameFa" | "nameEn">;
  locale: Locale;
  size?: number;
}) {
  const name = localizedText(locale, organizer.nameFa, organizer.nameEn);
  if (organizer.logo) {
    return (
      <Image
        src={`/api/files/${organizer.logo.id}`}
        alt={name}
        width={size}
        height={size}
        sizes={`${size}px`}
        unoptimized
        className="shrink-0 rounded-xl border bg-background object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-xl border bg-soft text-primary"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <ChessKnight size={Math.round(size * 0.55)} />
    </span>
  );
}

/** Organizer summary card shown on the tournament page sidebar. */
export function OrganizerCard({ organizer, locale }: { organizer: OrganizerSummary; locale: Locale }) {
  const t = useTranslations("tournaments");
  const name = localizedText(locale, organizer.nameFa, organizer.nameEn);
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
      <h2 className="text-sm font-bold text-muted-foreground">{t("detail.organizerSection")}</h2>
      <div className="mt-3 flex items-center gap-3">
        <OrganizerAvatar organizer={organizer} locale={locale} size={56} />
        <p className="min-w-0 text-base font-bold leading-6">{name}</p>
      </div>
      {organizer.bio && (
        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted-foreground">{organizer.bio}</p>
      )}
      {(organizer.contactPhone || organizer.telegramUrl) && (
        <ul className="mt-4 space-y-2 text-sm">
          {organizer.contactPhone && (
            <li className="flex items-center gap-2">
              <Phone size={16} className="shrink-0 text-primary" aria-hidden />
              <span className="sr-only">{t("detail.contactPhone")}:</span>
              <a href={`tel:${organizer.contactPhone}`} dir="ltr" className="inline-flex min-h-11 items-center rounded-md hover:text-primary">
                {organizer.contactPhone}
              </a>
            </li>
          )}
          {organizer.telegramUrl && (
            <li className="flex items-center gap-2">
              <Send size={16} className="shrink-0 text-primary" aria-hidden />
              <span className="sr-only">{t("detail.contactTelegram")}:</span>
              <a
                href={organizer.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="inline-flex min-h-11 items-center rounded-md hover:text-primary"
              >
                {organizer.contactTelegram}
              </a>
            </li>
          )}
        </ul>
      )}
      <Link
        href={`/organizers/${organizer.slug}`}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
      >
        <UserRound size={16} aria-hidden />
        {t("detail.organizerProfile")}
      </Link>
    </section>
  );
}
