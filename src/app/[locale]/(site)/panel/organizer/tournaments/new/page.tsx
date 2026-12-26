import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { TournamentForm } from "@/components/panel/tournament-form";
import { PanelDenied } from "@/components/panel/panel-states";
import { tehranDateIso } from "@/lib/age";
import { requireRole } from "@/lib/auth/guards";
import { getCalendar } from "@/lib/calendar";
import { addIsoDays } from "@/lib/tehran-time";
import type { TournamentFormValues } from "@/modules/panel/form-values";
import { PanelError } from "@/modules/panel/errors";
import { getMyOrganizerProfile } from "@/modules/panel/organizer-profile";
import { getProvinceOptions } from "@/modules/profiles/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("form.createTitle") };
}

export default async function NewTournamentPage() {
  const locale = await getLocale();
  const user = await requireRole("ORGANIZER", `/${locale}/panel/organizer/tournaments/new`);
  const t = await getTranslations("panel");
  const today = tehranDateIso();

  try {
    await getMyOrganizerProfile(user);
  } catch (error) {
    if (error instanceof PanelError && error.code === "organizerNotFound") return <PanelDenied />;
    throw error;
  }
  const [provinces, calendar] = await Promise.all([getProvinceOptions(), getCalendar(locale)]);

  const initial: TournamentFormValues = {
    titleFa: "",
    titleEn: "",
    descriptionFa: "",
    descriptionEn: "",
    mode: "IN_PERSON",
    timeControl: "CLASSICAL",
    provinceId: "",
    cityId: "",
    venueText: "",
    startsAt: { date: addIsoDays(today, 7), time: "09:00" },
    endsAt: { date: addIsoDays(today, 8), time: "18:00" },
    registrationOpensAt: { date: today, time: "00:00" },
    registrationClosesAt: { date: addIsoDays(today, 6), time: "23:59" },
    chessResultsUrl: "",
    requiredFields: ["firstName", "lastName"],
    womenOnly: false,
    seniorsMinAge: "",
    maxAge: "",
    ratingMin: "",
    ratingMax: "",
    sections: [
      {
        nameFa: "",
        nameEn: "",
        capacity: "50",
        womenOnly: false,
        seniorsMinAge: "",
        maxAge: "",
        ratingMin: "",
        ratingMax: "",
        feeRules: [
          { labelFa: "", labelEn: "", amountToman: "", hostCityOnly: false, gender: "", minAge: "", maxAge: "", isDefault: true },
        ],
      },
    ],
    dorms: [],
    results: [],
  };

  return (
    <div className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold">{t("form.createTitle")}</h1>
      <TournamentForm
        tournamentId={null}
        status={null}
        initial={initial}
        provinces={provinces}
        calendar={calendar}
        locale={locale}
        today={today}
        initialFiles={[]}
      />
    </div>
  );
}
