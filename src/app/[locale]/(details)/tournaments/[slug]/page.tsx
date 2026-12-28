import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  ExternalLink,
  Globe2,
  MapPin,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { CopyAddressButton } from "@/components/tournaments/copy-address-button";
import { DormList } from "@/components/tournaments/dorm-list";
import { DocumentCard } from "@/components/tournaments/document-card";
import { OrganizerCard } from "@/components/tournaments/organizer-card";
import { RegistrationFlow } from "@/components/registration/registration-flow";
import { prisma } from "@/lib/db";
import { activeRegistrationWhere } from "@/modules/tournaments/capacity";
import { ResultsSection } from "@/components/tournaments/results-section";
import { SectionsTable } from "@/components/tournaments/sections-table";
import { TournamentDetailSkeleton } from "@/components/tournaments/tournament-detail-skeleton";
import { AudienceChips, ModeBadge, TimeControlBadge } from "@/components/tournaments/badges";
import { getCurrentUser } from "@/lib/auth/session";
import { getCalendar } from "@/lib/calendar";
import { tehranDateIso } from "@/lib/age";
import { formatDateTime } from "@/lib/dates";
import { safeHttpUrl } from "@/lib/files";
import { Link } from "@/lib/i18n/navigation";
import { formatNumber } from "@/lib/numbers";
import { SITE_NAME } from "@/lib/site";
import { localizedText, localizedTextOrNull } from "@/modules/tournaments/localize";
import {
  getTournamentBySlug,
  getTournamentSeo,
  publishedTournamentExists,
} from "@/modules/tournaments/service";
import { getProfileForRegistration } from "@/modules/profiles/queries";
import { getProvinceOptions } from "@/modules/profiles/queries";

type TournamentPageProps = {
  params: Promise<{ slug: string }>;
};

type TournamentMetadataProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: TournamentMetadataProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getTranslations("tournaments");
  const seo = await getTournamentSeo(slug);
  if (!seo) notFound();

  const title = localizedText(locale, seo.titleFa, seo.titleEn);
  const description =
    localizedTextOrNull(locale, seo.descriptionFa, seo.descriptionEn) ?? t("meta.listDescription");
  const appUrl = safeHttpUrl(process.env.APP_URL);
  const imageUrl = seo.posterFileId
    ? appUrl
      ? new URL(`/api/files/${seo.posterFileId}`, appUrl).toString()
      : `/api/files/${seo.posterFileId}`
    : null;

  return {
    title,
    description,
    alternates: {
      languages: {
        fa: `/fa/tournaments/${slug}`,
        en: `/en/tournaments/${slug}`,
      },
    },
    openGraph: {
      title,
      description,
      type: "article",
      siteName: SITE_NAME,
      locale: locale === "fa" ? "fa_IR" : "en_US",
      images: imageUrl ? [{ url: imageUrl, alt: title }] : undefined,
    },
  };
}

/**
 * Existence is checked before the Suspense boundary so missing or unpublished
 * slugs return a real 404 status; the detail query then streams into a
 * localized skeleton fallback.
 */
export default async function TournamentPage({ params }: TournamentPageProps) {
  const { slug } = await params;
  const exists = await publishedTournamentExists(slug);
  if (!exists) notFound();
  const t = await getTranslations("tournaments");
  return (
    <Suspense fallback={<TournamentDetailSkeleton label={t("list.loading")} />}>
      <TournamentDetail slug={slug} />
    </Suspense>
  );
}

async function TournamentDetail({ slug }: { slug: string }) {
  const locale = await getLocale();
  const [t, calendar, tournament, user, provinces] = await Promise.all([
    getTranslations("tournaments"),
    getCalendar(locale),
    getTournamentBySlug(slug),
    getCurrentUser(),
    getProvinceOptions(),
  ]);
  if (!tournament) notFound();

  const [profile, account, active] = user ? await Promise.all([
    getProfileForRegistration(user.id),
    prisma.user.findUnique({ where: { id: user.id }, select: { phone: true } }),
    prisma.registration.findFirst({
      where: { userId: user.id, tournamentId: tournament.id, ...activeRegistrationWhere(new Date()) },
      select: { id: true, status: true },
    }),
  ]) : [null, null, null];
  const prefill = profile
    ? {
        firstName: profile.firstName,
        lastName: profile.lastName,
        birthDate: profile.birthDate,
        gender: profile.gender,
        nationalId: tournament.requiredFields.includes("nationalId") ? profile.nationalId : null,
        federationCode: profile.federationCode,
        fideId: profile.fideId,
        ratingClassical: profile.ratingClassical,
        ratingRapid: profile.ratingRapid,
        ratingBlitz: profile.ratingBlitz,
        clubs: profile.clubs,
        provinceId: profile.provinceId,
        cityId: profile.cityId,
        phone: account?.phone ?? null,
      }
    : null;

  const title = localizedText(locale, tournament.titleFa, tournament.titleEn);
  const description = localizedTextOrNull(locale, tournament.descriptionFa, tournament.descriptionEn);
  const startLabel = formatDateTime(tournament.startsAt, locale, calendar);
  const endLabel = formatDateTime(tournament.endsAt, locale, calendar);
  const registrationOpensLabel = formatDateTime(tournament.registrationOpensAt, locale, calendar);
  const registrationClosesLabel = formatDateTime(tournament.registrationClosesAt, locale, calendar);

  const cityName = tournament.city
    ? localizedText(locale, tournament.city.nameFa, tournament.city.nameEn)
    : null;
  const provinceName = tournament.city
    ? localizedText(locale, tournament.city.provinceNameFa, tournament.city.provinceNameEn)
    : null;
  const placeLabel = cityName
    ? provinceName && provinceName !== cityName
      ? `${cityName} · ${provinceName}`
      : cityName
    : null;
  const copyAddressText = [
    tournament.venueText,
    cityName,
    provinceName && provinceName !== cityName ? provinceName : null,
  ]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(", ");

  const opensOnLabel = registrationOpensLabel;

  return (
    <div className="w-full min-w-0 space-y-6 pb-24 lg:pb-0">
      <Link
        href="/tournaments"
        className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
      >
        <ArrowLeft size={17} className="rtl:-scale-x-100" aria-hidden />
        {t("detail.backToList")}
      </Link>

      <header className="min-w-0 space-y-4 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <TimeControlBadge timeControl={tournament.timeControl} />
            <ModeBadge mode={tournament.mode} />
            {tournament.isPast && (
              <span className="inline-flex min-h-7 items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-bold text-muted-foreground">
                {t("card.past")}
              </span>
            )}
            <AudienceChips labels={tournament.audience} locale={locale} className="w-full" />
          </div>
          {tournament.chessResultsUrl && (
            <a
              href={tournament.chessResultsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="action-outline shrink-0 px-3 text-xs"
              title={t("detail.chessResultsOpensNewTab")}
            >
              <ExternalLink size={15} aria-hidden />
              <span>{t("detail.chessResults")}</span>
              <span className="sr-only"> — {t("detail.chessResultsOpensNewTab")}</span>
            </a>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
          {description && (
            <p className="max-w-3xl whitespace-pre-line leading-7 text-muted-foreground">{description}</p>
          )}
        </div>

        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <CalendarDays size={19} className="mt-0.5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs font-bold text-muted-foreground">{t("detail.dates")}</p>
              <dl className="mt-1 space-y-1 text-sm leading-6">
                <div className="flex flex-wrap gap-x-2">
                  <dt className="text-muted-foreground">{t("detail.startsAt")}:</dt>
                  <dd className="font-bold">
                    <time dateTime={tournament.startsAt.toISOString()}>{startLabel}</time>
                  </dd>
                </div>
                <div className="flex flex-wrap gap-x-2">
                  <dt className="text-muted-foreground">{t("detail.endsAt")}:</dt>
                  <dd className="font-bold">
                    <time dateTime={tournament.endsAt.toISOString()}>{endLabel}</time>
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="flex min-w-0 items-start gap-2.5">
            {tournament.mode === "online" ? (
              <Globe2 size={19} className="mt-0.5 shrink-0 text-primary" aria-hidden />
            ) : (
              <MapPin size={19} className="mt-0.5 shrink-0 text-primary" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-muted-foreground">{t("detail.venue")}</p>
              {tournament.mode === "online" ? (
                <p className="mt-1 text-sm font-bold">{t("mode.online")}</p>
              ) : (
                <div className="mt-1 space-y-2">
                  {placeLabel && <p className="text-sm font-bold">{placeLabel}</p>}
                  {tournament.venueText && (
                    <p className="text-sm leading-6 text-muted-foreground">{tournament.venueText}</p>
                  )}
                  {copyAddressText && <CopyAddressButton address={copyAddressText} />}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <CalendarClock size={19} className="mt-0.5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold text-muted-foreground">{t("detail.registrationWindow")}</p>
                {tournament.registration === "open" && !tournament.isPast && !tournament.seats.isFull && (
                  <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-bold text-primary">
                    {t("registration.open")}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm leading-6">
                {t("detail.registrationFrom", { open: registrationOpensLabel, close: registrationClosesLabel })}
              </p>
            </div>
          </div>
          <div className="hidden shrink-0 lg:block">
            <RegistrationFlow
              tournament={tournament}
              prefill={prefill}
              provinces={provinces}
              calendar={calendar}
              locale={locale}
              today={tehranDateIso()}
              active={active}
              opensOnLabel={opensOnLabel}
              variant="header"
            />
          </div>
        </div>
      </header>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <SectionsTable sections={tournament.sections} locale={locale} />

          {tournament.dorms.length > 0 && <DormList dorms={tournament.dorms} locale={locale} />}

          {tournament.results.length > 0 && (
            <ResultsSection results={tournament.results} locale={locale} />
          )}

          {tournament.files.length > 0 && (
            <section className="min-w-0 space-y-4" aria-labelledby="tournament-documents-title">
              <header className="space-y-1">
                <h2 id="tournament-documents-title" className="text-lg font-bold">
                  {t("detail.documentsTitle")}
                </h2>
                <p className="text-sm text-muted-foreground">{t("detail.documentsHint")}</p>
              </header>
              <div className="min-w-0 space-y-4">
                {tournament.files.map((file) => (
                  <DocumentCard key={file.id} file={file} locale={locale} />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          <OrganizerCard organizer={tournament.organizer} locale={locale} />
          <section className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">{t("detail.capacityColumn")}</dt>
                <dd className="font-bold">
                  {t("detail.seatsOf", {
                    left: formatNumber(tournament.seats.left, locale),
                    capacity: formatNumber(tournament.seats.capacity, locale),
                  })}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">{t("detail.sectionsCount")}</dt>
                <dd className="font-bold">{formatNumber(tournament.sections.length, locale)}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 border-t bg-card/95 px-4 py-2.5 shadow-[0_-8px_24px_#10251a1f] backdrop-blur lg:hidden">
        <div className="mx-auto w-full max-w-[1200px]">
          <RegistrationFlow
            tournament={tournament}
            prefill={prefill}
            provinces={provinces}
            calendar={calendar}
            locale={locale}
            today={tehranDateIso()}
            active={active}
            opensOnLabel={opensOnLabel}
            variant="bar"
          />
        </div>
      </div>
    </div>
  );
}
