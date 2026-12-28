import type { Metadata } from "next";
import { CalendarDays, Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { TournamentCard } from "@/components/tournaments/tournament-card";
import { getCalendar } from "@/lib/calendar";
import { formatDate } from "@/lib/dates";
import { Link } from "@/lib/i18n/navigation";
import { formatNumber } from "@/lib/numbers";
import { SITE_NAME } from "@/lib/site";
import { getUpcomingTournamentCards } from "@/modules/tournaments/service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  const title = t("metaTitle");
  const description = t("metaDescription");
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, type: "website", siteName: SITE_NAME },
  };
}

export default async function Home() {
  const t = await getTranslations("home");
  const locale = await getLocale();
  const calendar = await getCalendar(locale);
  const now = new Date();
  const upcoming = await getUpcomingTournamentCards(6, now);

  const steps = [
    { title: t("how.step1Title"), text: t("how.step1Text") },
    { title: t("how.step2Title"), text: t("how.step2Text") },
    { title: t("how.step3Title"), text: t("how.step3Text") },
  ];

  return (
    <div className="w-full min-w-0 space-y-10">
      <section className="checkerboard relative overflow-hidden rounded-2xl border bg-card p-6 shadow-sm sm:p-10">
        <div className="max-w-3xl space-y-4">
          <p className="text-sm font-bold text-primary">{t("hero.eyebrow")}</p>
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{t("hero.title")}</h1>
          <p className="max-w-2xl text-base leading-8 text-muted-foreground sm:text-lg">{t("hero.subtitle")}</p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/tournaments" className="action min-h-12 px-5 text-base">
              <Search size={19} aria-hidden />
              {t("hero.search")}
            </Link>
            <Link href="#upcoming" className="action-outline min-h-12 px-5 text-base">
              {t("hero.browse")}
            </Link>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border bg-background px-4 py-3">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays size={18} className="text-primary" aria-hidden />
            {t("today")}
          </span>
          <time dateTime={now.toISOString()} className="font-bold text-primary" aria-live="polite">
            {formatDate(now, locale, calendar)}
          </time>
        </div>
      </section>

      {/* Reserved slots for later steps: featured tournaments strip and latest blog posts. */}
      <div id="featured-slot" hidden data-slot="featured" />
      <div id="blog-slot" hidden data-slot="blog" />

      <section id="upcoming" className="min-w-0 scroll-mt-4 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold">{t("upcoming.title")}</h2>
            <p className="text-sm text-muted-foreground">{t("upcoming.subtitle")}</p>
          </div>
          <Link
            href="/tournaments"
            className="inline-flex min-h-11 items-center rounded-md text-sm font-bold text-primary hover:underline"
          >
            {t("upcoming.viewAll")}
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card px-5 py-10 text-center text-sm text-muted-foreground">
            {t("upcoming.empty")}
          </p>
        ) : (
          <ul className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {upcoming.map((tournament) => (
              <li key={tournament.id} className="min-w-0">
                <TournamentCard tournament={tournament} locale={locale} calendar={calendar} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="min-w-0 space-y-5" aria-labelledby="how-it-works-title">
        <div className="space-y-1">
          <h2 id="how-it-works-title" className="text-2xl font-bold">
            {t("how.title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("how.subtitle")}</p>
        </div>
        <ol className="grid min-w-0 gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="min-w-0 rounded-xl border bg-card p-5 shadow-sm">
              <span className="grid size-10 place-items-center rounded-lg bg-soft text-base font-bold text-primary">
                {formatNumber(index + 1, locale)}
              </span>
              <h3 className="mt-3 text-base font-bold">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Puzzle widget slot: must stay the last element above the layout footer. */}
      <div id="puzzle-slot" />
    </div>
  );
}
