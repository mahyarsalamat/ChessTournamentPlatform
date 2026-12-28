import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarDays, Phone, Send, Trophy } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { OrganizerAvatar } from "@/components/tournaments/organizer-card";
import { OrganizerSkeleton } from "@/components/tournaments/organizer-skeleton";
import { TournamentCard } from "@/components/tournaments/tournament-card";
import { getCalendar } from "@/lib/calendar";
import { safeHttpUrl } from "@/lib/files";
import { Link } from "@/lib/i18n/navigation";
import { SITE_NAME } from "@/lib/site";
import { formatNumber } from "@/lib/numbers";
import { localizedText, localizedTextOrNull } from "@/modules/tournaments/localize";
import { getOrganizerBySlug, getOrganizerSeo, organizerExists } from "@/modules/tournaments/service";

type OrganizerPageProps = {
  params: Promise<{ slug: string }>;
};

type OrganizerMetadataProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: OrganizerMetadataProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getTranslations("organizers");
  const seo = await getOrganizerSeo(slug);
  if (!seo) notFound();

  const name = localizedText(locale, seo.nameFa, seo.nameEn);
  const bio = localizedTextOrNull(locale, seo.bio, seo.bio);
  const description = bio && bio.length <= 300 ? bio : t("metaFallbackDescription");
  const appUrl = safeHttpUrl(process.env.APP_URL);
  const logoUrl = seo.logoFileId
    ? appUrl
      ? new URL(`/api/files/${seo.logoFileId}`, appUrl).toString()
      : `/api/files/${seo.logoFileId}`
    : null;

  return {
    title: name,
    description,
    alternates: {
      languages: {
        fa: `/fa/organizers/${slug}`,
        en: `/en/organizers/${slug}`,
      },
    },
    openGraph: {
      title: name,
      description,
      type: "profile",
      siteName: SITE_NAME,
      locale: locale === "fa" ? "fa_IR" : "en_US",
      images: logoUrl ? [{ url: logoUrl, alt: name }] : undefined,
    },
  };
}

/**
 * The existence check runs before Suspense so unknown organizer slugs return a
 * real 404 status, while the profile query streams into a skeleton fallback.
 */
export default async function OrganizerPage({ params }: OrganizerPageProps) {
  const { slug } = await params;
  const exists = await organizerExists(slug);
  if (!exists) notFound();
  const t = await getTranslations("organizers");
  return (
    <Suspense fallback={<OrganizerSkeleton label={t("loading")} />}>
      <OrganizerProfile slug={slug} />
    </Suspense>
  );
}

async function OrganizerProfile({ slug }: { slug: string }) {
  const locale = await getLocale();
  const [t, calendar, organizer] = await Promise.all([
    getTranslations("organizers"),
    getCalendar(locale),
    getOrganizerBySlug(slug),
  ]);
  if (!organizer) notFound();

  const name = localizedText(locale, organizer.nameFa, organizer.nameEn);
  const bio = localizedTextOrNull(locale, organizer.bio, organizer.bio);
  const hasContact = Boolean(organizer.contactPhone || organizer.contactTelegram);

  return (
    <div className="w-full min-w-0 space-y-8">
      <Link
        href="/tournaments"
        className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
      >
        <ArrowLeft size={17} className="rtl:-scale-x-100" aria-hidden />
        {t("backToTournaments")}
      </Link>

      <header className="min-w-0 space-y-4 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <OrganizerAvatar organizer={organizer} locale={locale} size={88} />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-bold text-muted-foreground">{t("label")}</p>
            <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{name}</h1>
            <p className="max-w-3xl whitespace-pre-line leading-7 text-muted-foreground">
              {bio ?? t("noBio")}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-soft px-3 py-1 text-xs font-bold text-primary">
                <CalendarDays size={15} aria-hidden />
                {t("upcomingCount", { count: formatNumber(organizer.upcoming.length, locale) })}
              </span>
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-bold text-muted-foreground">
                <Trophy size={15} aria-hidden />
                {t("pastCount", { count: formatNumber(organizer.past.length, locale) })}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t pt-4">
          <h2 className="text-xs font-bold text-muted-foreground">{t("contactTitle")}</h2>
          {hasContact ? (
            <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {organizer.contactPhone && (
                <li className="flex items-center gap-2">
                  <Phone size={16} className="shrink-0 text-primary" aria-hidden />
                  <span className="sr-only">{t("phone")}:</span>
                  <a href={`tel:${organizer.contactPhone}`} dir="ltr" className="rounded-md font-bold hover:text-primary">
                    {organizer.contactPhone}
                  </a>
                </li>
              )}
              {organizer.contactTelegram && (
                <li className="flex items-center gap-2">
                  <Send size={16} className="shrink-0 text-primary" aria-hidden />
                  <span className="sr-only">{t("telegram")}:</span>
                  {organizer.telegramUrl ? (
                    <a
                      href={organizer.telegramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="rounded-md font-bold hover:text-primary"
                    >
                      {organizer.contactTelegram}
                    </a>
                  ) : (
                    <span dir="ltr" className="font-bold">
                      {organizer.contactTelegram}
                    </span>
                  )}
                </li>
              )}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{t("noContact")}</p>
          )}
        </div>
      </header>

      <section className="min-w-0 space-y-4" aria-labelledby="organizer-upcoming-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="organizer-upcoming-title" className="text-xl font-bold">
            {t("upcomingTitle")}
          </h2>
          <span className="text-sm text-muted-foreground">
            {t("upcomingCount", { count: formatNumber(organizer.upcoming.length, locale) })}
          </span>
        </div>
        {organizer.upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card px-5 py-8 text-center text-sm text-muted-foreground">
            {t("emptyUpcoming")}
          </p>
        ) : (
          <ul className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {organizer.upcoming.map((tournament) => (
              <li key={tournament.id} className="min-w-0">
                <TournamentCard tournament={tournament} locale={locale} calendar={calendar} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="min-w-0 space-y-4" aria-labelledby="organizer-past-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="organizer-past-title" className="text-xl font-bold">
            {t("pastTitle")}
          </h2>
          <span className="text-sm text-muted-foreground">
            {t("pastCount", { count: formatNumber(organizer.past.length, locale) })}
          </span>
        </div>
        {organizer.past.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card px-5 py-8 text-center text-sm text-muted-foreground">
            {t("emptyPast")}
          </p>
        ) : (
          <ul className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {organizer.past.map((tournament) => (
              <li key={tournament.id} className="min-w-0">
                <TournamentCard tournament={tournament} locale={locale} calendar={calendar} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
