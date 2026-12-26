import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { TournamentForm } from "@/components/panel/tournament-form";
import { PanelDenied, PanelNotFound } from "@/components/panel/panel-states";
import { tehranDateIso } from "@/lib/age";
import { requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { dateTimeFormFromDate, type TournamentFormValues } from "@/modules/panel/form-values";
import { PanelError } from "@/modules/panel/errors";
import { getTournamentFormData } from "@/modules/panel/tournaments";
import { getProvinceOptions } from "@/modules/profiles/queries";
import type { ProfileFieldKey } from "@/modules/profiles/queries";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("form.editTitle") };
}

const FIELD_KEYS: ProfileFieldKey[] = [
  "firstName", "lastName", "birthDate", "gender", "nationalId", "federationCode", "fideId",
  "ratingClassical", "ratingRapid", "ratingBlitz", "clubs", "provinceId", "cityId",
];

export default async function EditTournamentPage({ params }: PageProps) {
  const locale = await getLocale();
  const user = await requireRole("ORGANIZER", `/${locale}/panel/organizer`);
  const { id } = await params;
  const t = await getTranslations("panel");

  let form;
  try {
    form = await getTournamentFormData(user, id);
  } catch (error) {
    if (error instanceof PanelError) {
      if (error.code === "forbidden") return <PanelDenied />;
      if (error.code === "notFound") return <PanelNotFound />;
    }
    throw error;
  }

  const [provinces, calendar] = await Promise.all([getProvinceOptions(), getCalendar(locale)]);

  const initial: TournamentFormValues = {
    titleFa: form.titleFa,
    titleEn: form.titleEn ?? "",
    descriptionFa: form.descriptionFa ?? "",
    descriptionEn: form.descriptionEn ?? "",
    mode: form.mode,
    timeControl: form.timeControl,
    provinceId: form.city?.provinceId ?? "",
    cityId: form.cityId ?? "",
    venueText: form.venueText ?? "",
    startsAt: dateTimeFormFromDate(form.startsAt),
    endsAt: dateTimeFormFromDate(form.endsAt),
    registrationOpensAt: dateTimeFormFromDate(form.registrationOpensAt),
    registrationClosesAt: dateTimeFormFromDate(form.registrationClosesAt),
    chessResultsUrl: form.chessResultsUrl ?? "",
    requiredFields: form.requiredFields.filter((f): f is ProfileFieldKey => (FIELD_KEYS as string[]).includes(f)),
    womenOnly: form.womenOnly,
    seniorsMinAge: form.seniorsMinAge === null ? "" : String(form.seniorsMinAge),
    maxAge: form.maxAge === null ? "" : String(form.maxAge),
    ratingMin: form.ratingMin === null ? "" : String(form.ratingMin),
    ratingMax: form.ratingMax === null ? "" : String(form.ratingMax),
    sections: form.sections.map((section) => ({
      id: section.id,
      nameFa: section.nameFa,
      nameEn: section.nameEn ?? "",
      capacity: String(section.capacity),
      womenOnly: section.womenOnly,
      seniorsMinAge: section.seniorsMinAge === null ? "" : String(section.seniorsMinAge),
      maxAge: section.maxAge === null ? "" : String(section.maxAge),
      ratingMin: section.ratingMin === null ? "" : String(section.ratingMin),
      ratingMax: section.ratingMax === null ? "" : String(section.ratingMax),
      feeRules: section.feeRules.map((rule) => ({
        id: rule.id,
        labelFa: rule.labelFa,
        labelEn: rule.labelEn ?? "",
        amountToman: String(rule.amountToman),
        hostCityOnly: rule.hostCityOnly,
        gender: rule.gender ?? "",
        minAge: rule.minAge === null ? "" : String(rule.minAge),
        maxAge: rule.maxAge === null ? "" : String(rule.maxAge),
        isDefault: rule.isDefault,
      })),
    })),
    dorms: form.dormTypes.map((dorm) => ({
      id: dorm.id,
      nameFa: dorm.nameFa,
      nameEn: dorm.nameEn ?? "",
      priceToman: String(dorm.priceToman),
      capacity: String(dorm.capacity),
      descriptionFa: dorm.descriptionFa ?? "",
    })),
    results: form.results.map((result) => ({
      rank: String(result.rank),
      playerName: result.playerName,
      score: String(result.score),
    })),
  };

  return (
    <div className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold">{t("form.editTitle")}</h1>
      <TournamentForm
        tournamentId={form.id}
        status={form.status}
        initial={initial}
        provinces={provinces}
        calendar={calendar}
        locale={locale}
        today={tehranDateIso()}
        initialFiles={form.files.map((link) => ({
          id: link.file.id,
          role: link.role,
          originalName: link.file.originalName,
          mime: link.file.mime,
          size: link.file.size,
        }))}
      />
    </div>
  );
}
